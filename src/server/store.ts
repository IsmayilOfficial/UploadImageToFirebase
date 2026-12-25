import fs from 'node:fs';
import path from 'node:path';
import type { DashboardStats, ImageAsset } from '../types/image';
import {
  isValidResourceId,
  removeTagFromList,
  renameTagInList,
  sanitizeAlbumName,
  sanitizeTags,
} from './validation';

const STORE_ROOT = path.resolve('/tmp', 'lumadrop-studio-store');
const FILES_DIR = path.join(STORE_ROOT, 'files');
const INDEX_FILE = path.join(STORE_ROOT, 'index.json');
const LOCAL_QUOTA_BYTES = 500 * 1024 * 1024; // 500 MB

interface PersistedIndex {
  successfulUploadsCount: number;
  images: ImageAsset[];
}

class LocalStudioStore {
  private images = new Map<string, ImageAsset>();
  private successfulUploadsCount = 0;

  constructor() {
    this.ensureDirs();
    this.loadIndex();
  }

  private ensureDirs() {
    fs.mkdirSync(FILES_DIR, { recursive: true });
  }

  private resolveSafeFilePath(storageKey: string): string {
    const resolved = path.resolve(FILES_DIR, storageKey);
    if (!resolved.startsWith(FILES_DIR + path.sep)) {
      throw new Error('Invalid storage path traversal');
    }
    return resolved;
  }

  private loadIndex() {
    try {
      if (!fs.existsSync(INDEX_FILE)) return;
      const raw = fs.readFileSync(INDEX_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedIndex;
      if (typeof parsed.successfulUploadsCount === 'number') {
        this.successfulUploadsCount = parsed.successfulUploadsCount;
      }
      if (Array.isArray(parsed.images)) {
        for (const item of parsed.images) {
          if (item && isValidResourceId(item.id)) {
            const filePath = this.resolveSafeFilePath(item.storagePath);
            if (fs.existsSync(filePath)) {
              this.images.set(item.id, {
                ...item,
                album: sanitizeAlbumName(item.album),
                tags: sanitizeTags(item.tags),
              });
            }
          }
        }
      }
    } catch {
      this.images.clear();
    }
  }

  private persistIndex() {
    const payload: PersistedIndex = {
      successfulUploadsCount: this.successfulUploadsCount,
      images: Array.from(this.images.values()),
    };
    fs.writeFileSync(INDEX_FILE, JSON.stringify(payload, null, 2), 'utf-8');
  }

  public addImage(asset: ImageAsset, buffer: Buffer): ImageAsset {
    const filePath = this.resolveSafeFilePath(asset.storagePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, buffer);
    this.images.set(asset.id, asset);
    this.successfulUploadsCount += 1;
    this.persistIndex();
    return asset;
  }

  public getImage(id: string): ImageAsset | undefined {
    if (!isValidResourceId(id)) return undefined;
    return this.images.get(id);
  }

  public getImageBuffer(asset: ImageAsset): Buffer | null {
    try {
      const filePath = this.resolveSafeFilePath(asset.storagePath);
      if (!fs.existsSync(filePath)) return null;
      return fs.readFileSync(filePath);
    } catch {
      return null;
    }
  }

  public updateImage(
    id: string,
    patch: { isFavorite?: boolean; filename?: string; album?: string; tags?: string[] }
  ): ImageAsset | null {
    const existing = this.getImage(id);
    if (!existing) return null;

    const updated: ImageAsset = {
      ...existing,
      isFavorite: typeof patch.isFavorite === 'boolean' ? patch.isFavorite : existing.isFavorite,
      filename: typeof patch.filename === 'string' && patch.filename ? patch.filename : existing.filename,
      album: typeof patch.album === 'string' ? sanitizeAlbumName(patch.album) : existing.album,
      tags: Array.isArray(patch.tags) ? sanitizeTags(patch.tags) : existing.tags,
      updatedAt: new Date().toISOString(),
    };
    this.images.set(id, updated);
    this.persistIndex();
    return updated;
  }

  public batchUpdateImages(
    ids: string[],
    patch: { album?: string; addTags?: string[]; isFavorite?: boolean }
  ): ImageAsset[] {
    const updatedItems: ImageAsset[] = [];
    const now = new Date().toISOString();
    const nextAlbum = typeof patch.album === 'string' ? sanitizeAlbumName(patch.album) : undefined;
    const tagsToAdd = Array.isArray(patch.addTags) ? sanitizeTags(patch.addTags) : undefined;

    for (const id of ids) {
      const existing = this.getImage(id);
      if (!existing) continue;
      const mergedTags = tagsToAdd
        ? sanitizeTags([...existing.tags, ...tagsToAdd])
        : existing.tags;
      const updated: ImageAsset = {
        ...existing,
        album: nextAlbum ?? existing.album,
        tags: mergedTags,
        isFavorite: typeof patch.isFavorite === 'boolean' ? patch.isFavorite : existing.isFavorite,
        updatedAt: now,
      };
      this.images.set(id, updated);
      updatedItems.push(updated);
    }

    if (updatedItems.length > 0) {
      this.persistIndex();
    }
    return updatedItems;
  }

  public manageTag(
    action: 'rename' | 'delete',
    rawSourceTag: string,
    rawTargetTag?: string
  ): { affectedCount: number; images: ImageAsset[] } {
    const sourceTags = sanitizeTags([rawSourceTag]);
    if (sourceTags.length === 0) {
      return { affectedCount: 0, images: this.listImages() };
    }
    const sourceTag = sourceTags[0];

    let targetTag = '';
    if (action === 'rename') {
      const targetTags = sanitizeTags([rawTargetTag ?? '']);
      if (targetTags.length === 0) {
        throw new Error('Target tag name cannot be empty.');
      }
      targetTag = targetTags[0];
      if (targetTag === sourceTag) {
        return { affectedCount: 0, images: this.listImages() };
      }
    }

    let affectedCount = 0;
    const now = new Date().toISOString();

    for (const [id, existing] of this.images.entries()) {
      const result =
        action === 'rename'
          ? renameTagInList(existing.tags, sourceTag, targetTag)
          : removeTagFromList(existing.tags, sourceTag);
      if (!result.changed) continue;

      this.images.set(id, {
        ...existing,
        tags: result.nextTags,
        updatedAt: now,
      });
      affectedCount += 1;
    }

    if (affectedCount > 0) {
      this.persistIndex();
    }

    return {
      affectedCount,
      images: this.listImages(),
    };
  }

  public deleteImage(id: string): boolean {
    const existing = this.getImage(id);
    if (!existing) return false;

    try {
      const filePath = this.resolveSafeFilePath(existing.storagePath);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch {
      // Ignore missing file on disk
    }

    this.images.delete(id);
    this.persistIndex();
    return true;
  }

  public batchDeleteImages(ids: string[]): number {
    let deletedCount = 0;
    for (const id of ids) {
      const existing = this.getImage(id);
      if (!existing) continue;
      try {
        const filePath = this.resolveSafeFilePath(existing.storagePath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      } catch {
        // Ignore missing file on disk
      }
      this.images.delete(id);
      deletedCount += 1;
    }
    if (deletedCount > 0) {
      this.persistIndex();
    }
    return deletedCount;
  }

  public listImages(): ImageAsset[] {
    return Array.from(this.images.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public getStats(): DashboardStats {
    const items = this.listImages();
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;

    let totalStorageBytes = 0;
    let recentUploadsCount = 0;

    for (const item of items) {
      totalStorageBytes += item.sizeBytes;
      if (now - new Date(item.createdAt).getTime() <= oneDayMs) {
        recentUploadsCount += 1;
      }
    }

    return {
      totalImages: items.length,
      totalStorageBytes,
      recentUploadsCount,
      successfulUploadsCount: Math.max(this.successfulUploadsCount, items.length),
      storageQuotaBytes: LOCAL_QUOTA_BYTES,
    };
  }
}

export const localStudioStore = new LocalStudioStore();
