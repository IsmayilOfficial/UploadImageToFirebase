import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from '../lib/firebase';
import { createZipBlob, type ZipEntryInput } from '../lib/zip';
import type { AllowedMimeType, DashboardStats, ImageAsset } from '../types/image';

export const ALLOWED_UPLOAD_MIMES: readonly AllowedMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024;
export const FIREBASE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB display quota

export function normalizeClientAlbum(album?: string): string {
  const cleaned = (album ?? '')
    .replace(/[\x00-\x1f\x7f<>:"|?*\\/]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? cleaned.slice(0, 60) : 'Unsorted';
}

export function normalizeClientTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const t of tags) {
    const cleaned = t
      .replace(/[\x00-\x1f\x7f<>:"|?*\\/]/g, '')
      .trim()
      .replace(/^#+/, '')
      .trim()
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 32);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
      if (result.length >= 10) break;
    }
  }
  return result;
}

async function readHeaderBase64(file: File, byteCount = 64): Promise<string> {
  const slice = file.slice(0, byteCount);
  const buffer = await slice.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function validateImageOnServer(
  file: File,
  width: number,
  height: number
): Promise<{ mimeType: AllowedMimeType; extension: string; filename: string }> {
  const headerBase64 = await readHeaderBase64(file, 64);
  const response = await fetch('/api/images/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mimeType: file.type,
      filename: file.name,
      sizeBytes: file.size,
      headerBase64,
      width,
      height,
    }),
  });

  const payload = (await response.json()) as {
    valid?: boolean;
    error?: string;
    mimeType?: AllowedMimeType;
    extension?: string;
    filename?: string;
  };

  if (
    !response.ok ||
    !payload.valid ||
    !payload.mimeType ||
    !payload.extension ||
    !payload.filename
  ) {
    throw new Error(payload.error || 'Server validation failed.');
  }

  return {
    mimeType: payload.mimeType,
    extension: payload.extension,
    filename: payload.filename,
  };
}

export function uploadToLocalStudio(
  file: File,
  width: number,
  height: number,
  album: string,
  tags: string[],
  onProgress: (percent: number) => void
): Promise<{ image: ImageAsset; stats: DashboardStats }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/images/upload', true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-File-Mime', file.type || 'application/octet-stream');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('X-Image-Width', String(width));
    xhr.setRequestHeader('X-Image-Height', String(height));
    xhr.setRequestHeader('X-Image-Album', encodeURIComponent(normalizeClientAlbum(album)));
    xhr.setRequestHeader(
      'X-Image-Tags',
      encodeURIComponent(normalizeClientTags(tags).join(','))
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText) as {
          image?: ImageAsset;
          stats?: DashboardStats;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300 && data.image && data.stats) {
          onProgress(100);
          resolve({ image: data.image, stats: data.stats });
        } else {
          reject(new Error(data.error || `Upload failed with status ${xhr.status}`));
        }
      } catch {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading to Local Studio server.'));
    };

    xhr.send(file);
  });
}

export async function uploadToFirebaseCloud(
  file: File,
  width: number,
  height: number,
  album: string,
  tags: string[],
  user: User,
  onProgress: (percent: number) => void
): Promise<ImageAsset> {
  if (!db || !storage) {
    throw new Error('Firebase SDK is not initialized.');
  }

  const validated = await validateImageOnServer(file, width, height);
  const imageId = `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const objectPath = `Images/${user.uid}/${imageId}.${validated.extension}`;
  const fileRef = storageRef(storage, objectPath);
  const cleanAlbum = normalizeClientAlbum(album);
  const cleanTags = normalizeClientTags(tags);

  await new Promise<void>((resolve, reject) => {
    const task = uploadBytesResumable(fileRef, file, {
      contentType: validated.mimeType,
    });
    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (err) => {
        reject(err);
      },
      () => resolve()
    );
  });

  const downloadUrl = await getDownloadURL(fileRef);
  const nowIso = new Date().toISOString();
  const docPath = `images/${imageId}`;

  try {
    await setDoc(doc(collection(db, 'images'), imageId), {
      id: imageId,
      ownerId: user.uid,
      filename: validated.filename,
      mimeType: validated.mimeType,
      extension: validated.extension,
      sizeBytes: file.size,
      width,
      height,
      storagePath: objectPath,
      downloadUrl,
      isFavorite: false,
      album: cleanAlbum,
      tags: cleanTags,
      storageProvider: 'firebase',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  return {
    id: imageId,
    ownerId: user.uid,
    filename: validated.filename,
    mimeType: validated.mimeType,
    extension: validated.extension,
    sizeBytes: file.size,
    width,
    height,
    storagePath: objectPath,
    downloadUrl,
    isFavorite: false,
    album: cleanAlbum,
    tags: cleanTags,
    storageProvider: 'firebase',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function fetchLocalLibrary(): Promise<{
  images: ImageAsset[];
  stats: DashboardStats;
}> {
  const response = await fetch('/api/images');
  if (!response.ok) {
    throw new Error('Failed to load images from server.');
  }
  return (await response.json()) as { images: ImageAsset[]; stats: DashboardStats };
}

export async function toggleFavoriteAsset(
  asset: ImageAsset,
  nextFavorite: boolean
): Promise<ImageAsset> {
  if (asset.storageProvider === 'firebase') {
    if (!db) throw new Error('Firestore not initialized.');
    const docPath = `images/${asset.id}`;
    try {
      await updateDoc(doc(db, 'images', asset.id), {
        isFavorite: nextFavorite,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
    return { ...asset, isFavorite: nextFavorite, updatedAt: new Date().toISOString() };
  }

  const response = await fetch(`/api/images/${encodeURIComponent(asset.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isFavorite: nextFavorite }),
  });
  if (!response.ok) throw new Error('Failed to update favorite status.');
  const payload = (await response.json()) as { image: ImageAsset };
  return payload.image;
}

export async function renameAsset(asset: ImageAsset, filename: string): Promise<ImageAsset> {
  const trimmed = filename.trim().slice(0, 255);
  if (!trimmed) throw new Error('Filename cannot be empty.');

  if (asset.storageProvider === 'firebase') {
    if (!db) throw new Error('Firestore not initialized.');
    const docPath = `images/${asset.id}`;
    try {
      await updateDoc(doc(db, 'images', asset.id), {
        filename: trimmed,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
    return { ...asset, filename: trimmed, updatedAt: new Date().toISOString() };
  }

  const response = await fetch(`/api/images/${encodeURIComponent(asset.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: trimmed }),
  });
  if (!response.ok) throw new Error('Failed to rename image.');
  const payload = (await response.json()) as { image: ImageAsset };
  return payload.image;
}

export async function updateAssetOrganization(
  asset: ImageAsset,
  patch: { album?: string; tags?: string[] }
): Promise<ImageAsset> {
  const nextAlbum = patch.album !== undefined ? normalizeClientAlbum(patch.album) : asset.album;
  const nextTags = patch.tags !== undefined ? normalizeClientTags(patch.tags) : asset.tags;

  if (asset.storageProvider === 'firebase') {
    if (!db) throw new Error('Firestore not initialized.');
    const docPath = `images/${asset.id}`;
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.album !== undefined) updatePayload.album = nextAlbum;
    if (patch.tags !== undefined) updatePayload.tags = nextTags;

    try {
      await updateDoc(doc(db, 'images', asset.id), updatePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
    return {
      ...asset,
      album: nextAlbum,
      tags: nextTags,
      updatedAt: new Date().toISOString(),
    };
  }

  const response = await fetch(`/api/images/${encodeURIComponent(asset.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...(patch.album !== undefined ? { album: nextAlbum } : {}),
      ...(patch.tags !== undefined ? { tags: nextTags } : {}),
    }),
  });
  if (!response.ok) throw new Error('Failed to update organization metadata.');
  const payload = (await response.json()) as { image: ImageAsset };
  return payload.image;
}

export async function batchSetAlbum(
  assets: ImageAsset[],
  album: string
): Promise<{ updated?: ImageAsset[]; stats?: DashboardStats }> {
  const cleanAlbum = normalizeClientAlbum(album);
  const localIds = assets.filter((a) => a.storageProvider === 'local').map((a) => a.id);
  const firebaseAssets = assets.filter((a) => a.storageProvider === 'firebase');

  if (firebaseAssets.length > 0 && db) {
    const batch = writeBatch(db);
    for (const asset of firebaseAssets) {
      batch.update(doc(db, 'images', asset.id), {
        album: cleanAlbum,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'images');
    }
  }

  if (localIds.length > 0) {
    const response = await fetch('/api/images/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set-album', ids: localIds, album: cleanAlbum }),
    });
    if (!response.ok) throw new Error('Batch album update failed.');
    const payload = (await response.json()) as { images: ImageAsset[]; stats: DashboardStats };
    return { updated: payload.images, stats: payload.stats };
  }

  return {};
}

export async function batchAddTags(
  assets: ImageAsset[],
  rawTags: string[]
): Promise<{ updated?: ImageAsset[]; stats?: DashboardStats }> {
  const tags = normalizeClientTags(rawTags);
  if (tags.length === 0) throw new Error('Enter at least one valid tag.');

  const localIds = assets.filter((a) => a.storageProvider === 'local').map((a) => a.id);
  const firebaseAssets = assets.filter((a) => a.storageProvider === 'firebase');

  if (firebaseAssets.length > 0 && db) {
    const batch = writeBatch(db);
    for (const asset of firebaseAssets) {
      const merged = normalizeClientTags([...asset.tags, ...tags]);
      batch.update(doc(db, 'images', asset.id), {
        tags: merged,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'images');
    }
  }

  if (localIds.length > 0) {
    const response = await fetch('/api/images/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'add-tags', ids: localIds, tags }),
    });
    if (!response.ok) throw new Error('Batch tag update failed.');
    const payload = (await response.json()) as { images: ImageAsset[]; stats: DashboardStats };
    return { updated: payload.images, stats: payload.stats };
  }

  return {};
}

export async function batchDeleteAssets(assets: ImageAsset[]): Promise<void> {
  const localIds = assets.filter((a) => a.storageProvider === 'local').map((a) => a.id);
  const firebaseAssets = assets.filter((a) => a.storageProvider === 'firebase');

  if (firebaseAssets.length > 0 && db && storage) {
    for (const asset of firebaseAssets) {
      try {
        await deleteObject(storageRef(storage, asset.storagePath));
      } catch (err) {
        console.warn('Storage object delete warning:', err);
      }
    }
    const batch = writeBatch(db);
    for (const asset of firebaseAssets) {
      batch.delete(doc(db, 'images', asset.id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'images');
    }
  }

  if (localIds.length > 0) {
    const response = await fetch('/api/images/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', ids: localIds }),
    });
    if (!response.ok) throw new Error('Batch delete failed.');
  }
}

export async function renameOrMergeTagGlobally(
  assets: ImageAsset[],
  rawSourceTag: string,
  rawTargetTag: string
): Promise<{
  affectedCount: number;
  sourceTag: string;
  targetTag: string;
  images?: ImageAsset[];
  stats?: DashboardStats;
}> {
  const [sourceTag] = normalizeClientTags([rawSourceTag]);
  const [targetTag] = normalizeClientTags([rawTargetTag]);
  if (!sourceTag) throw new Error('Select a valid source tag.');
  if (!targetTag) throw new Error('Enter a valid target tag name.');
  if (sourceTag === targetTag) {
    throw new Error('Target tag must be different from the source tag.');
  }

  const affectedFirebase = assets.filter(
    (a) => a.storageProvider === 'firebase' && a.tags.includes(sourceTag)
  );
  const hasLocal = assets.some(
    (a) => a.storageProvider === 'local' && a.tags.includes(sourceTag)
  );

  let affectedCount = 0;

  if (affectedFirebase.length > 0 && db) {
    for (let i = 0; i < affectedFirebase.length; i += 450) {
      const chunk = affectedFirebase.slice(i, i + 450);
      const batch = writeBatch(db);
      for (const asset of chunk) {
        const nextTags = normalizeClientTags(
          asset.tags.map((t) => (t === sourceTag ? targetTag : t))
        );
        batch.update(doc(db, 'images', asset.id), {
          tags: nextTags,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'images');
      }
    }
    affectedCount += affectedFirebase.length;
  }

  if (hasLocal) {
    const response = await fetch('/api/tags/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'rename', sourceTag, targetTag }),
    });
    const payload = (await response.json()) as {
      affectedCount?: number;
      images?: ImageAsset[];
      stats?: DashboardStats;
      error?: string;
    };
    if (!response.ok) {
      throw new Error(payload.error || 'Failed to rename tag.');
    }
    affectedCount += payload.affectedCount ?? 0;
    return {
      affectedCount,
      sourceTag,
      targetTag,
      images: payload.images,
      stats: payload.stats,
    };
  }

  return { affectedCount, sourceTag, targetTag };
}

export async function deleteTagGlobally(
  assets: ImageAsset[],
  rawSourceTag: string
): Promise<{
  affectedCount: number;
  sourceTag: string;
  images?: ImageAsset[];
  stats?: DashboardStats;
}> {
  const [sourceTag] = normalizeClientTags([rawSourceTag]);
  if (!sourceTag) throw new Error('Select a valid tag to delete.');

  const affectedFirebase = assets.filter(
    (a) => a.storageProvider === 'firebase' && a.tags.includes(sourceTag)
  );
  const hasLocal = assets.some(
    (a) => a.storageProvider === 'local' && a.tags.includes(sourceTag)
  );

  let affectedCount = 0;

  if (affectedFirebase.length > 0 && db) {
    for (let i = 0; i < affectedFirebase.length; i += 450) {
      const chunk = affectedFirebase.slice(i, i + 450);
      const batch = writeBatch(db);
      for (const asset of chunk) {
        const nextTags = normalizeClientTags(asset.tags.filter((t) => t !== sourceTag));
        batch.update(doc(db, 'images', asset.id), {
          tags: nextTags,
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, 'images');
      }
    }
    affectedCount += affectedFirebase.length;
  }

  if (hasLocal) {
    const response = await fetch('/api/tags/manage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', sourceTag }),
    });
    const payload = (await response.json()) as {
      affectedCount?: number;
      images?: ImageAsset[];
      stats?: DashboardStats;
      error?: string;
    };
    if (!response.ok) {
      throw new Error(payload.error || 'Failed to delete tag.');
    }
    affectedCount += payload.affectedCount ?? 0;
    return {
      affectedCount,
      sourceTag,
      images: payload.images,
      stats: payload.stats,
    };
  }

  return { affectedCount, sourceTag };
}

export async function deleteAsset(asset: ImageAsset): Promise<void> {
  if (asset.storageProvider === 'firebase') {
    if (!db || !storage) throw new Error('Firebase SDK not initialized.');
    try {
      await deleteObject(storageRef(storage, asset.storagePath));
    } catch (err) {
      console.warn('Storage object delete warning:', err);
    }
    const docPath = `images/${asset.id}`;
    try {
      await deleteDoc(doc(db, 'images', asset.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
    }
    return;
  }

  const response = await fetch(`/api/images/${encodeURIComponent(asset.id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) throw new Error('Failed to delete image.');
}

export async function exportAssetsAsZip(assets: ImageAsset[]): Promise<string> {
  if (assets.length === 0) throw new Error('Select at least one image to export.');

  const entries: ZipEntryInput[] = [];
  for (const asset of assets) {
    const response = await fetch(asset.downloadUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${asset.filename} for ZIP export.`);
    }
    const arrayBuf = await response.arrayBuffer();
    entries.push({
      name: asset.filename,
      data: new Uint8Array(arrayBuf),
      modifiedAt: new Date(asset.createdAt),
    });
  }

  const zipBlob = createZipBlob(entries);
  const archiveName = `lumadrop-export-${new Date().toISOString().slice(0, 10)}.zip`;
  const url = URL.createObjectURL(zipBlob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = archiveName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return archiveName;
}

export function computeStatsFromAssets(
  images: ImageAsset[],
  successfulCountOverride?: number
): DashboardStats {
  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;
  let totalStorageBytes = 0;
  let recentUploadsCount = 0;

  for (const img of images) {
    totalStorageBytes += img.sizeBytes;
    if (now - new Date(img.createdAt).getTime() <= oneDayMs) {
      recentUploadsCount += 1;
    }
  }

  return {
    totalImages: images.length,
    totalStorageBytes,
    recentUploadsCount,
    successfulUploadsCount: Math.max(successfulCountOverride ?? 0, images.length),
    storageQuotaBytes: FIREBASE_QUOTA_BYTES,
  };
}
