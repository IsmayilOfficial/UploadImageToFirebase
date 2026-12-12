export type AllowedMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif'
  | 'image/avif';

export type StorageProvider = 'firebase' | 'local';

export interface ImageAsset {
  id: string;
  ownerId: string;
  filename: string;
  mimeType: AllowedMimeType;
  extension: string;
  sizeBytes: number;
  width: number;
  height: number;
  storagePath: string;
  downloadUrl: string;
  isFavorite: boolean;
  storageProvider: StorageProvider;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardStats {
  totalImages: number;
  totalStorageBytes: number;
  recentUploadsCount: number;
  successfulUploadsCount: number;
  storageQuotaBytes: number;
}

export type UploadItemStatus =
  | 'queued'
  | 'validating'
  | 'uploading'
  | 'success'
  | 'error';

export interface UploadQueueItem {
  localId: string;
  file: File;
  previewUrl: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  progress: number;
  status: UploadItemStatus;
  error?: string;
  uploadedAsset?: ImageAsset;
}

export type ViewSection =
  | 'overview'
  | 'upload'
  | 'library'
  | 'recent'
  | 'favorites'
  | 'settings';

export type LayoutMode = 'grid' | 'list';

export type SortOption =
  | 'date-desc'
  | 'date-asc'
  | 'name-asc'
  | 'name-desc'
  | 'size-desc';

export type FormatFilter = 'all' | 'jpeg' | 'png' | 'webp' | 'gif' | 'avif';

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  type: 'success' | 'error' | 'info';
  timestamp: string;
  read: boolean;
}
