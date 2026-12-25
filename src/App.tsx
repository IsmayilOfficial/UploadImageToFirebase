import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Sidebar, type AlbumSummary } from './components/Sidebar';
import { ToastContainer, type ToastMessage } from './components/ToastContainer';
import { StatsGrid } from './features/dashboard/StatsGrid';
import { ImageGallery } from './features/gallery/ImageGallery';
import { ImagePreviewModal } from './features/gallery/ImagePreviewModal';
import { SettingsView } from './features/settings/SettingsView';
import { TagsView } from './features/tags/TagsView';
import { UploadWorkspace } from './features/upload/UploadWorkspace';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './lib/firebase';
import { prepareImageForUpload } from './lib/imageOptimizer';
import {
  batchAddTags,
  batchDeleteAssets,
  batchSetAlbum,
  computeStatsFromAssets,
  deleteAsset,
  deleteTagGlobally,
  exportAssetsAsZip,
  fetchLocalLibrary,
  normalizeClientAlbum,
  normalizeClientTags,
  renameAsset,
  renameOrMergeTagGlobally,
  toggleFavoriteAsset,
  updateAssetOrganization,
  uploadToFirebaseCloud,
  uploadToLocalStudio,
} from './services/imageService';
import type {
  AllowedMimeType,
  AppNotification,
  DashboardStats,
  FormatFilter,
  ImageAsset,
  LayoutMode,
  SortOption,
  StorageProvider,
  UploadOptimizationOptions,
  UploadQueueItem,
  ViewSection,
} from './types/image';

const EMPTY_STATS: DashboardStats = {
  totalImages: 0,
  totalStorageBytes: 0,
  recentUploadsCount: 0,
  successfulUploadsCount: 0,
  storageQuotaBytes: 500 * 1024 * 1024,
};

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function StudioApp() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activeView, setActiveView] = useState<ViewSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [firestoreStatus, setFirestoreStatus] = useState<
    'connected' | 'offline' | 'unconfigured'
  >('unconfigured');

  const [storageMode, setStorageMode] = useState<StorageProvider>('local');

  const [localImages, setLocalImages] = useState<ImageAsset[]>([]);
  const [localStats, setLocalStats] = useState<DashboardStats>(EMPTY_STATS);
  const [localLoading, setLocalLoading] = useState(true);

  const [firebaseImages, setFirebaseImages] = useState<ImageAsset[]>([]);
  const [firebaseLoading, setFirebaseLoading] = useState(false);
  const [firebaseSuccessfulCount, setFirebaseSuccessfulCount] = useState(0);

  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [autoUpload, setAutoUpload] = useState(true);
  const [optimization, setOptimization] = useState<UploadOptimizationOptions>({
    enabled: false,
    quality: 0.88,
    maxDimension: 0,
  });
  const [targetAlbum, setTargetAlbum] = useState('Unsorted');
  const [targetTagsInput, setTargetTagsInput] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [layout, setLayout] = useState<LayoutMode>('grid');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [albumFilter, setAlbumFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [zipExporting, setZipExporting] = useState(false);
  const [pendingBatchDelete, setPendingBatchDelete] = useState(false);

  const [selectedImage, setSelectedImage] = useState<ImageAsset | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ImageAsset | null>(null);
  const [pendingDeleteTag, setPendingDeleteTag] = useState<{
    tag: string;
    count: number;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-1), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    },
    []
  );

  const pushNotification = useCallback(
    (type: AppNotification['type'], title: string, detail: string) => {
      setNotifications((prev) => [
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          title,
          detail,
          type,
          timestamp: new Date().toISOString(),
          read: false,
        },
        ...prev.slice(0, 24),
      ]);
    },
    []
  );

  // Theme sync on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Firebase Auth & Firestore connectivity boot check
  useEffect(() => {
    testFirestoreConnection().then(setFirestoreStatus);

    if (!auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setStorageMode('firebase');
      }
    });
    return unsubscribe;
  }, []);

  // Load Local Studio library from Express API
  const refreshLocalLibrary = useCallback(async () => {
    setLocalLoading(true);
    try {
      const data = await fetchLocalLibrary();
      setLocalImages(
        data.images.map((img) => ({
          ...img,
          album: img.album || 'Unsorted',
          tags: Array.isArray(img.tags) ? img.tags : [],
        }))
      );
      setLocalStats(data.stats);
    } catch (error) {
      pushToast(
        'error',
        'Failed to load studio library',
        error instanceof Error ? error.message : 'Server unreachable'
      );
    } finally {
      setLocalLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    refreshLocalLibrary();
  }, [refreshLocalLibrary]);

  // Real-time Firestore listener when Firebase Cloud mode & authenticated
  useEffect(() => {
    if (!authReady || !user || !db || storageMode !== 'firebase') {
      return;
    }

    setFirebaseLoading(true);
    const collectionPath = 'images';
    const q = query(
      collection(db, collectionPath),
      where('ownerId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs: ImageAsset[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id ?? d.id),
            ownerId: String(data.ownerId ?? user.uid),
            filename: String(data.filename ?? 'untitled'),
            mimeType: (data.mimeType ?? 'image/png') as AllowedMimeType,
            extension: String(data.extension ?? 'png'),
            sizeBytes: Number(data.sizeBytes ?? 0),
            width: Number(data.width ?? 0),
            height: Number(data.height ?? 0),
            storagePath: String(data.storagePath ?? ''),
            downloadUrl: String(data.downloadUrl ?? ''),
            isFavorite: Boolean(data.isFavorite),
            album: typeof data.album === 'string' && data.album ? data.album : 'Unsorted',
            tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
            storageProvider: 'firebase',
            createdAt: timestampToIso(data.createdAt),
            updatedAt: timestampToIso(data.updatedAt),
          };
        });
        setFirebaseImages(docs);
        setFirebaseLoading(false);
      },
      (error) => {
        setFirebaseLoading(false);
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );

    return unsubscribe;
  }, [authReady, user, storageMode]);

  useEffect(() => {
    return () => {
      queue.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeImages = storageMode === 'firebase' && user ? firebaseImages : localImages;
  const activeLoading = storageMode === 'firebase' && user ? firebaseLoading : localLoading;
  const activeStats = useMemo(() => {
    if (storageMode === 'firebase' && user) {
      return computeStatsFromAssets(firebaseImages, firebaseSuccessfulCount);
    }
    return localStats;
  }, [storageMode, user, firebaseImages, firebaseSuccessfulCount, localStats]);

  // Albums summary derived from active library
  const albumSummaries: AlbumSummary[] = useMemo(() => {
    const map = new Map<string, number>();
    for (const img of activeImages) {
      const name = img.album || 'Unsorted';
      map.set(name, (map.get(name) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (a.name === 'Unsorted') return 1;
        if (b.name === 'Unsorted') return -1;
        return a.name.localeCompare(b.name);
      });
  }, [activeImages]);

  const availableAlbumNames = useMemo(
    () => albumSummaries.map((a) => a.name),
    [albumSummaries]
  );

  // Keep selectedImage synced with updates
  useEffect(() => {
    if (!selectedImage) return;
    const fresh = activeImages.find((img) => img.id === selectedImage.id);
    if (fresh) {
      setSelectedImage(fresh);
    }
  }, [activeImages, selectedImage]);

  // Prune selection IDs that no longer exist
  useEffect(() => {
    if (selectedIds.size === 0) return;
    const activeIdSet = new Set(activeImages.map((i) => i.id));
    let changed = false;
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (activeIdSet.has(id)) {
        next.add(id);
      } else {
        changed = true;
      }
    }
    if (changed) setSelectedIds(next);
  }, [activeImages, selectedIds]);

  const handleSignIn = useCallback(async () => {
    if (!isFirebaseConfigured) {
      pushToast('error', 'Firebase is not configured', 'Check firebase-applet-config.json or .env.');
      return;
    }
    setAuthLoading(true);
    try {
      const signedUser = await signInWithGoogle();
      setStorageMode('firebase');
      pushToast('success', 'Signed in to Firebase Cloud', signedUser.email || undefined);
      pushNotification('info', 'Firebase Cloud connected', `Signed in as ${signedUser.email || 'user'}`);
    } catch (error) {
      pushToast(
        'error',
        'Google Sign-In failed',
        error instanceof Error ? error.message : 'Unable to authenticate'
      );
    } finally {
      setAuthLoading(false);
    }
  }, [pushToast, pushNotification]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setStorageMode('local');
    setFirebaseImages([]);
    setSelectedIds(new Set());
    pushToast('info', 'Signed out', 'Switched to Local Studio Server mode.');
  }, [pushToast]);

  const runUploadForItem = useCallback(
    async (item: UploadQueueItem) => {
      if (storageMode === 'firebase' && !user) {
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? {
                  ...q,
                  status: 'error',
                  error: 'Sign in with Google to upload to Firebase Cloud.',
                }
              : q
          )
        );
        return;
      }

      setQueue((prev) =>
        prev.map((q) =>
          q.localId === item.localId
            ? { ...q, status: 'validating', progress: 5, error: undefined }
            : q
        )
      );

      try {
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId ? { ...q, status: 'uploading', progress: 12 } : q
          )
        );

        let uploaded: ImageAsset;
        if (storageMode === 'firebase' && user) {
          uploaded = await uploadToFirebaseCloud(
            item.file,
            item.width,
            item.height,
            item.album,
            item.tags,
            user,
            (pct) => {
              setQueue((prev) =>
                prev.map((q) =>
                  q.localId === item.localId ? { ...q, progress: pct } : q
                )
              );
            }
          );
          setFirebaseSuccessfulCount((c) => c + 1);
        } else {
          const result = await uploadToLocalStudio(
            item.file,
            item.width,
            item.height,
            item.album,
            item.tags,
            (pct) => {
              setQueue((prev) =>
                prev.map((q) =>
                  q.localId === item.localId ? { ...q, progress: pct } : q
                )
              );
            }
          );
          uploaded = result.image;
          setLocalImages((prev) => [uploaded, ...prev.filter((i) => i.id !== uploaded.id)]);
          setLocalStats(result.stats);
        }

        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? { ...q, status: 'success', progress: 100, uploadedAsset: uploaded }
              : q
          )
        );

        pushToast('success', 'Image uploaded', uploaded.filename);
        pushNotification(
          'success',
          `Uploaded ${uploaded.filename}`,
          `Album: ${uploaded.album} · ${uploaded.storageProvider === 'firebase' ? 'Firebase Cloud' : 'Local Studio Server'}`
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Upload failed';
        setQueue((prev) =>
          prev.map((q) =>
            q.localId === item.localId
              ? { ...q, status: 'error', error: message }
              : q
          )
        );
        pushToast('error', `Upload failed: ${item.filename}`, message);
        pushNotification('error', `Failed ${item.filename}`, message);
      }
    },
    [storageMode, user, pushToast, pushNotification]
  );

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const resolvedAlbum = normalizeClientAlbum(targetAlbum);
      const resolvedTags = normalizeClientTags(targetTagsInput.split(','));

      const prepared: UploadQueueItem[] = await Promise.all(
        files.map(async (rawFile) => {
          const opt = await prepareImageForUpload(rawFile, optimization);
          const previewUrl = URL.createObjectURL(opt.file);
          return {
            localId: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
            file: opt.file,
            previewUrl,
            filename: opt.file.name,
            mimeType: opt.file.type || 'application/octet-stream',
            sizeBytes: opt.file.size,
            originalSizeBytes: opt.originalSizeBytes,
            width: opt.width,
            height: opt.height,
            optimizedToWebP: opt.optimizedToWebP,
            album: resolvedAlbum,
            tags: resolvedTags,
            progress: 0,
            status: 'queued' as const,
          };
        })
      );

      setQueue((prev) => [...prepared, ...prev]);

      if (autoUpload) {
        for (const item of prepared) {
          void runUploadForItem(item);
        }
      }
    },
    [autoUpload, optimization, targetAlbum, targetTagsInput, runUploadForItem]
  );

  const handleUploadSingle = useCallback(
    (localId: string) => {
      const target = queue.find((item) => item.localId === localId);
      if (target) void runUploadForItem(target);
    },
    [queue, runUploadForItem]
  );

  const handleUploadAllQueued = useCallback(() => {
    const queued = queue.filter((item) => item.status === 'queued');
    for (const item of queued) {
      void runUploadForItem(item);
    }
  }, [queue, runUploadForItem]);

  const handleRetryItem = useCallback(
    (localId: string) => {
      const target = queue.find((item) => item.localId === localId);
      if (target) void runUploadForItem(target);
    },
    [queue, runUploadForItem]
  );

  const handleRemoveQueueItem = useCallback((localId: string) => {
    setQueue((prev) => {
      const item = prev.find((q) => q.localId === localId);
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((q) => q.localId !== localId);
    });
  }, []);

  const handleClearFinished = useCallback(() => {
    setQueue((prev) => {
      prev.forEach((q) => {
        if (q.status === 'success' || q.status === 'error') {
          URL.revokeObjectURL(q.previewUrl);
        }
      });
      return prev.filter((q) => q.status !== 'success' && q.status !== 'error');
    });
  }, []);

  const handleToggleFavorite = useCallback(
    async (asset: ImageAsset) => {
      try {
        const updated = await toggleFavoriteAsset(asset, !asset.isFavorite);
        if (asset.storageProvider === 'local') {
          setLocalImages((prev) => prev.map((img) => (img.id === asset.id ? updated : img)));
        }
        pushToast(
          'info',
          updated.isFavorite ? 'Added to favorites' : 'Removed from favorites',
          updated.filename
        );
      } catch (error) {
        pushToast(
          'error',
          'Could not update favorite',
          error instanceof Error ? error.message : 'Request failed'
        );
      }
    },
    [pushToast]
  );

  const handleRename = useCallback(
    async (asset: ImageAsset, newName: string) => {
      try {
        const updated = await renameAsset(asset, newName);
        if (asset.storageProvider === 'local') {
          setLocalImages((prev) => prev.map((img) => (img.id === asset.id ? updated : img)));
        }
        pushToast('success', 'Image renamed', updated.filename);
      } catch (error) {
        pushToast(
          'error',
          'Rename failed',
          error instanceof Error ? error.message : 'Request failed'
        );
      }
    },
    [pushToast]
  );

  const handleUpdateOrganization = useCallback(
    async (asset: ImageAsset, patch: { album?: string; tags?: string[] }) => {
      try {
        const updated = await updateAssetOrganization(asset, patch);
        if (asset.storageProvider === 'local') {
          setLocalImages((prev) => prev.map((img) => (img.id === asset.id ? updated : img)));
        }
        pushToast('success', 'Updated asset details', updated.filename);
      } catch (error) {
        pushToast(
          'error',
          'Update failed',
          error instanceof Error ? error.message : 'Request failed'
        );
      }
    },
    [pushToast]
  );

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        pushToast('success', `${label} copied`);
      } catch {
        pushToast('info', label, text);
      }
    },
    [pushToast]
  );

  const handleCopyUrl = useCallback(
    async (asset: ImageAsset) => {
      const url = asset.downloadUrl.startsWith('http')
        ? asset.downloadUrl
        : `${window.location.origin}${asset.downloadUrl}`;
      await handleCopyText(url, `URL for ${asset.filename}`);
    },
    [handleCopyText]
  );

  const handleDownload = useCallback((asset: ImageAsset) => {
    const url =
      asset.storageProvider === 'local'
        ? `${asset.downloadUrl}?download=1`
        : asset.downloadUrl;
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = asset.filename;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }, []);

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectedAssets = useMemo(
    () => activeImages.filter((img) => selectedIds.has(img.id)),
    [activeImages, selectedIds]
  );

  const handleBatchSetAlbum = useCallback(
    async (album: string) => {
      if (selectedAssets.length === 0) return;
      try {
        const res = await batchSetAlbum(selectedAssets, album);
        if (res.updated) {
          const map = new Map(res.updated.map((u) => [u.id, u]));
          setLocalImages((prev) => prev.map((img) => map.get(img.id) ?? img));
        }
        if (res.stats) setLocalStats(res.stats);
        pushToast(
          'success',
          `Moved ${selectedAssets.length} item(s) to "${normalizeClientAlbum(album)}"`
        );
      } catch (error) {
        pushToast(
          'error',
          'Batch album update failed',
          error instanceof Error ? error.message : 'Request failed'
        );
      }
    },
    [selectedAssets, pushToast]
  );

  const handleBatchAddTags = useCallback(
    async (tagsInput: string) => {
      if (selectedAssets.length === 0) return;
      const tags = tagsInput.split(',');
      try {
        const res = await batchAddTags(selectedAssets, tags);
        if (res.updated) {
          const map = new Map(res.updated.map((u) => [u.id, u]));
          setLocalImages((prev) => prev.map((img) => map.get(img.id) ?? img));
        }
        if (res.stats) setLocalStats(res.stats);
        pushToast('success', `Tagged ${selectedAssets.length} item(s)`);
      } catch (error) {
        pushToast(
          'error',
          'Batch tag update failed',
          error instanceof Error ? error.message : 'Request failed'
        );
      }
    },
    [selectedAssets, pushToast]
  );

  const handleBatchExportZip = useCallback(async () => {
    if (selectedAssets.length === 0) return;
    setZipExporting(true);
    try {
      const archiveName = await exportAssetsAsZip(selectedAssets);
      pushToast(
        'success',
        `Exported ${selectedAssets.length} image(s)`,
        archiveName
      );
    } catch (error) {
      pushToast(
        'error',
        'ZIP export failed',
        error instanceof Error ? error.message : 'Unable to create archive'
      );
    } finally {
      setZipExporting(false);
    }
  }, [selectedAssets, pushToast]);

  const handleRenameOrMergeTag = useCallback(
    async (sourceTag: string, targetTag: string) => {
      try {
        const res = await renameOrMergeTagGlobally(activeImages, sourceTag, targetTag);
        if (res.images) setLocalImages(res.images);
        if (res.stats) setLocalStats(res.stats);
        if (tagFilter === res.sourceTag) {
          setTagFilter(res.targetTag);
        }
        const existedBefore = activeImages.some((img) => img.tags.includes(res.targetTag));
        const verb = existedBefore ? 'Merged' : 'Renamed';
        pushToast(
          'success',
          `${verb} #${res.sourceTag} → #${res.targetTag}`,
          `Updated ${res.affectedCount} image(s)`
        );
        pushNotification(
          'info',
          `${verb} tag #${res.sourceTag}`,
          `Updated ${res.affectedCount} image(s) to #${res.targetTag}`
        );
      } catch (error) {
        pushToast(
          'error',
          'Tag update failed',
          error instanceof Error ? error.message : 'Unable to update tag'
        );
      }
    },
    [activeImages, tagFilter, pushToast, pushNotification]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (pendingDeleteTag) {
      setDeleting(true);
      try {
        const res = await deleteTagGlobally(activeImages, pendingDeleteTag.tag);
        if (res.images) setLocalImages(res.images);
        if (res.stats) setLocalStats(res.stats);
        if (tagFilter === res.sourceTag) {
          setTagFilter(null);
        }
        pushToast(
          'success',
          `Deleted tag #${res.sourceTag}`,
          `Removed from ${res.affectedCount} image(s)`
        );
        pushNotification(
          'info',
          `Deleted tag #${res.sourceTag}`,
          `Removed from ${res.affectedCount} image(s)`
        );
        setPendingDeleteTag(null);
      } catch (error) {
        pushToast(
          'error',
          'Failed to delete tag',
          error instanceof Error ? error.message : 'Unable to remove tag'
        );
      } finally {
        setDeleting(false);
      }
      return;
    }

    if (pendingBatchDelete) {
      setDeleting(true);
      try {
        const idsToRemove = new Set(selectedAssets.map((a) => a.id));
        await batchDeleteAssets(selectedAssets);
        if (selectedAssets.some((a) => a.storageProvider === 'local')) {
          await refreshLocalLibrary();
        }
        setQueue((prev) => {
          prev.forEach((q) => {
            if (q.uploadedAsset && idsToRemove.has(q.uploadedAsset.id)) {
              URL.revokeObjectURL(q.previewUrl);
            }
          });
          return prev.filter(
            (q) => !q.uploadedAsset || !idsToRemove.has(q.uploadedAsset.id)
          );
        });
        if (selectedImage && idsToRemove.has(selectedImage.id)) {
          setSelectedImage(null);
        }
        setSelectedIds(new Set());
        setPendingBatchDelete(false);
        pushToast('success', `Deleted ${idsToRemove.size} image(s)`);
        pushNotification('info', `Deleted ${idsToRemove.size} image(s)`, 'Removed from storage');
      } catch (error) {
        pushToast(
          'error',
          'Batch delete failed',
          error instanceof Error ? error.message : 'Unable to delete selected images'
        );
      } finally {
        setDeleting(false);
      }
      return;
    }

    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteAsset(pendingDelete);
      if (pendingDelete.storageProvider === 'local') {
        await refreshLocalLibrary();
      }
      setQueue((prev) => {
        prev.forEach((q) => {
          if (q.uploadedAsset?.id === pendingDelete.id) {
            URL.revokeObjectURL(q.previewUrl);
          }
        });
        return prev.filter((q) => q.uploadedAsset?.id !== pendingDelete.id);
      });
      if (selectedImage?.id === pendingDelete.id) {
        setSelectedImage(null);
      }
      pushToast('success', 'Image deleted', pendingDelete.filename);
      pushNotification('info', `Deleted ${pendingDelete.filename}`, 'Removed from storage');
      setPendingDelete(null);
    } catch (error) {
      pushToast(
        'error',
        'Delete failed',
        error instanceof Error ? error.message : 'Unable to delete image'
      );
    } finally {
      setDeleting(false);
    }
  }, [
    pendingDeleteTag,
    activeImages,
    tagFilter,
    pendingBatchDelete,
    selectedAssets,
    pendingDelete,
    selectedImage,
    refreshLocalLibrary,
    pushToast,
    pushNotification,
  ]);

  const recentThreshold = Date.now() - 24 * 60 * 60 * 1000;
  const uniqueTagsCount = useMemo(() => {
    const tagSet = new Set<string>();
    for (const img of activeImages) {
      for (const t of img.tags) tagSet.add(t);
    }
    return tagSet.size;
  }, [activeImages]);

  const counts = useMemo(
    () => ({
      library: activeImages.length,
      recent: activeImages.filter(
        (img) => new Date(img.createdAt).getTime() >= recentThreshold
      ).length,
      favorites: activeImages.filter((img) => img.isFavorite).length,
      tags: uniqueTagsCount,
    }),
    [activeImages, recentThreshold, uniqueTagsCount]
  );

  const filteredImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    const list = activeImages.filter((img) => {
      if (activeView === 'favorites' && !img.isFavorite) return false;
      if (
        activeView === 'recent' &&
        new Date(img.createdAt).getTime() < recentThreshold
      ) {
        return false;
      }
      if (albumFilter !== 'all' && (img.album || 'Unsorted') !== albumFilter) {
        return false;
      }
      if (tagFilter && !img.tags.includes(tagFilter)) {
        return false;
      }
      if (q) {
        const matchesName = img.filename.toLowerCase().includes(q);
        const matchesTag = img.tags.some((t) => t.includes(q));
        const matchesAlbum = (img.album || '').toLowerCase().includes(q);
        if (!matchesName && !matchesTag && !matchesAlbum) return false;
      }
      if (formatFilter !== 'all') {
        const mimeMatch =
          formatFilter === 'jpeg'
            ? img.mimeType === 'image/jpeg'
            : img.mimeType === `image/${formatFilter}`;
        if (!mimeMatch) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'date-asc':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'name-asc':
          return a.filename.localeCompare(b.filename);
        case 'name-desc':
          return b.filename.localeCompare(a.filename);
        case 'size-desc':
          return b.sizeBytes - a.sizeBytes;
        case 'date-desc':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
  }, [
    activeImages,
    activeView,
    albumFilter,
    tagFilter,
    searchQuery,
    formatFilter,
    sortBy,
    recentThreshold,
  ]);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090A0F] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        albums={albumSummaries}
        activeAlbum={albumFilter}
        onSelectAlbum={setAlbumFilter}
        stats={activeStats}
        storageMode={storageMode}
        user={user}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={counts}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeView={activeView}
          searchQuery={searchQuery}
          onSearchChange={(value) => {
            setSearchQuery(value);
            if (value && (activeView === 'settings' || activeView === 'upload')) {
              setActiveView('library');
            }
          }}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onUploadClick={() => setActiveView('upload')}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          notifications={notifications}
          onMarkAllRead={() =>
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
          }
          onClearNotifications={() => setNotifications([])}
          storageMode={storageMode}
          userEmail={user?.email}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {activeView === 'overview' && (
            <>
              <StatsGrid stats={activeStats} loading={activeLoading} />

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Quick Upload
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView('upload')}
                    className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    Open full workspace
                  </button>
                </div>
                <UploadWorkspace
                  queue={queue}
                  autoUpload={autoUpload}
                  onToggleAutoUpload={() => setAutoUpload((p) => !p)}
                  optimization={optimization}
                  onChangeOptimization={setOptimization}
                  targetAlbum={targetAlbum}
                  onChangeTargetAlbum={setTargetAlbum}
                  targetTagsInput={targetTagsInput}
                  onChangeTargetTagsInput={setTargetTagsInput}
                  availableAlbums={availableAlbumNames}
                  onFilesSelected={handleFilesSelected}
                  onUploadSingle={handleUploadSingle}
                  onUploadAllQueued={handleUploadAllQueued}
                  onRetryItem={handleRetryItem}
                  onRemoveItem={handleRemoveQueueItem}
                  onClearFinished={handleClearFinished}
                  storageMode={storageMode}
                  canUploadToFirebase={Boolean(user)}
                  onSignIn={handleSignIn}
                  compact
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Recent Library Assets
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView('library')}
                    className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
                  >
                    View all ({activeImages.length})
                  </button>
                </div>
                <ImageGallery
                  images={filteredImages.slice(0, 8)}
                  loading={activeLoading}
                  layout={layout}
                  onLayoutChange={setLayout}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  formatFilter={formatFilter}
                  onFormatFilterChange={setFormatFilter}
                  albumFilter={albumFilter}
                  onAlbumFilterChange={setAlbumFilter}
                  availableAlbums={availableAlbumNames}
                  tagFilter={tagFilter}
                  onTagFilterChange={setTagFilter}
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedIds={selectedIds}
                  onToggleSelect={handleToggleSelect}
                  onSelectAll={(ids) => setSelectedIds(new Set(ids))}
                  onClearSelection={() => setSelectedIds(new Set())}
                  onBatchSetAlbum={handleBatchSetAlbum}
                  onBatchAddTags={handleBatchAddTags}
                  onBatchExportZip={handleBatchExportZip}
                  onBatchDeleteRequest={() => setPendingBatchDelete(true)}
                  zipExporting={zipExporting}
                  onSelectImage={setSelectedImage}
                  onToggleFavorite={handleToggleFavorite}
                  onCopyUrl={handleCopyUrl}
                  onDownloadImage={handleDownload}
                  onRequestDelete={setPendingDelete}
                  onGoToUpload={() => setActiveView('upload')}
                  hideToolbar={activeImages.length === 0}
                />
              </div>
            </>
          )}

          {activeView === 'upload' && (
            <UploadWorkspace
              queue={queue}
              autoUpload={autoUpload}
              onToggleAutoUpload={() => setAutoUpload((p) => !p)}
              optimization={optimization}
              onChangeOptimization={setOptimization}
              targetAlbum={targetAlbum}
              onChangeTargetAlbum={setTargetAlbum}
              targetTagsInput={targetTagsInput}
              onChangeTargetTagsInput={setTargetTagsInput}
              availableAlbums={availableAlbumNames}
              onFilesSelected={handleFilesSelected}
              onUploadSingle={handleUploadSingle}
              onUploadAllQueued={handleUploadAllQueued}
              onRetryItem={handleRetryItem}
              onRemoveItem={handleRemoveQueueItem}
              onClearFinished={handleClearFinished}
              storageMode={storageMode}
              canUploadToFirebase={Boolean(user)}
              onSignIn={handleSignIn}
            />
          )}

          {(activeView === 'library' ||
            activeView === 'recent' ||
            activeView === 'favorites') && (
            <ImageGallery
              images={filteredImages}
              loading={activeLoading}
              layout={layout}
              onLayoutChange={setLayout}
              sortBy={sortBy}
              onSortChange={setSortBy}
              formatFilter={formatFilter}
              onFormatFilterChange={setFormatFilter}
              albumFilter={albumFilter}
              onAlbumFilterChange={setAlbumFilter}
              availableAlbums={availableAlbumNames}
              tagFilter={tagFilter}
              onTagFilterChange={setTagFilter}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onSelectAll={(ids) => setSelectedIds(new Set(ids))}
              onClearSelection={() => setSelectedIds(new Set())}
              onBatchSetAlbum={handleBatchSetAlbum}
              onBatchAddTags={handleBatchAddTags}
              onBatchExportZip={handleBatchExportZip}
              onBatchDeleteRequest={() => setPendingBatchDelete(true)}
              zipExporting={zipExporting}
              onSelectImage={setSelectedImage}
              onToggleFavorite={handleToggleFavorite}
              onCopyUrl={handleCopyUrl}
              onDownloadImage={handleDownload}
              onRequestDelete={setPendingDelete}
              onGoToUpload={() => setActiveView('upload')}
              onManageTags={() => setActiveView('tags')}
              emptyTitle={
                activeView === 'favorites'
                  ? 'No favorite images yet'
                  : activeView === 'recent'
                  ? 'No uploads in the last 24 hours'
                  : 'No matching images found'
              }
              emptyDescription={
                activeView === 'favorites'
                  ? 'Mark images with the heart action in your library to pin them here.'
                  : 'Upload new images or clear your active search, album, tag, and format filters.'
              }
            />
          )}

          {activeView === 'tags' && (
            <TagsView
              images={activeImages}
              loading={activeLoading}
              onRenameOrMergeTag={handleRenameOrMergeTag}
              onRequestDeleteTag={(tag, count) => setPendingDeleteTag({ tag, count })}
              onOpenTagInLibrary={(tag) => {
                setTagFilter(tag);
                setAlbumFilter('all');
                setActiveView('library');
              }}
              onGoToLibrary={() => setActiveView('library')}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              storageMode={storageMode}
              onChangeStorageMode={(mode) => {
                setStorageMode(mode);
                setSelectedIds(new Set());
                pushToast(
                  'info',
                  mode === 'firebase'
                    ? 'Switched to Firebase Cloud'
                    : 'Switched to Local Studio Server'
                );
              }}
              firestoreStatus={firestoreStatus}
              user={user}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              theme={theme}
              onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            />
          )}
        </main>
      </div>

      <ImagePreviewModal
        asset={selectedImage}
        availableAlbums={availableAlbumNames}
        onClose={() => setSelectedImage(null)}
        onToggleFavorite={handleToggleFavorite}
        onRename={handleRename}
        onUpdateOrganization={handleUpdateOrganization}
        onCopyText={handleCopyText}
        onDownload={handleDownload}
        onRequestDelete={setPendingDelete}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete) || pendingBatchDelete || Boolean(pendingDeleteTag)}
        title={
          pendingDeleteTag
            ? `Delete tag #${pendingDeleteTag.tag}?`
            : pendingBatchDelete
            ? `Delete ${selectedAssets.length} selected image(s)?`
            : 'Delete image?'
        }
        description={
          pendingDeleteTag
            ? `Remove #${pendingDeleteTag.tag} from ${pendingDeleteTag.count} image(s) in your library? All image files will remain untouched.`
            : pendingBatchDelete
            ? `Permanently delete ${selectedAssets.length} selected image(s)? This action cannot be undone.`
            : pendingDelete
            ? `Permanently delete "${pendingDelete.filename}" from ${
                pendingDelete.storageProvider === 'firebase'
                  ? 'Firebase Storage and Firestore'
                  : 'the Local Studio Server'
              }? This action cannot be undone.`
            : ''
        }
        confirmLabel={
          pendingDeleteTag
            ? 'Delete tag'
            : pendingBatchDelete
            ? `Delete ${selectedAssets.length}`
            : 'Delete image'
        }
        isBusy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setPendingDelete(null);
          setPendingBatchDelete(false);
          setPendingDeleteTag(null);
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
