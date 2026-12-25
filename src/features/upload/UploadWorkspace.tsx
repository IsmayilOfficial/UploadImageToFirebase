import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Folder,
  Loader2,
  RotateCw,
  SlidersHorizontal,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatBytes, getFormatLabel } from '../../lib/format';
import { MAX_UPLOAD_SIZE_BYTES } from '../../services/imageService';
import type {
  StorageProvider,
  UploadOptimizationOptions,
  UploadQueueItem,
} from '../../types/image';

interface UploadWorkspaceProps {
  queue: UploadQueueItem[];
  autoUpload: boolean;
  onToggleAutoUpload: () => void;
  optimization: UploadOptimizationOptions;
  onChangeOptimization: (next: UploadOptimizationOptions) => void;
  targetAlbum: string;
  onChangeTargetAlbum: (album: string) => void;
  targetTagsInput: string;
  onChangeTargetTagsInput: (tags: string) => void;
  availableAlbums: string[];
  onFilesSelected: (files: FileList | File[]) => void;
  onUploadSingle: (localId: string) => void;
  onUploadAllQueued: () => void;
  onRetryItem: (localId: string) => void;
  onRemoveItem: (localId: string) => void;
  onClearFinished: () => void;
  storageMode: StorageProvider;
  canUploadToFirebase: boolean;
  onSignIn: () => void;
  compact?: boolean;
}

export function UploadWorkspace({
  queue,
  autoUpload,
  onToggleAutoUpload,
  optimization,
  onChangeOptimization,
  targetAlbum,
  onChangeTargetAlbum,
  targetTagsInput,
  onChangeTargetTagsInput,
  availableAlbums,
  onFilesSelected,
  onUploadSingle,
  onUploadAllQueued,
  onRetryItem,
  onRemoveItem,
  onClearFinished,
  storageMode,
  canUploadToFirebase,
  onSignIn,
  compact = false,
}: UploadWorkspaceProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const items = event.clipboardData?.items;
      if (!items) return;

      const pastedImages: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            const ext = file.type.split('/')[1] || 'png';
            const namedFile =
              file.name && file.name !== 'image.png'
                ? file
                : new File([file], `pasted-${Date.now()}.${ext}`, { type: file.type });
            pastedImages.push(namedFile);
          }
        }
      }

      if (pastedImages.length > 0) {
        event.preventDefault();
        onFilesSelected(pastedImages);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onFilesSelected]);

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const current = event.currentTarget as HTMLElement;
    const related = event.relatedTarget as Node | null;
    if (!related || !current.contains(related)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragOver(false);
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      onFilesSelected(event.dataTransfer.files);
    }
  };

  const queuedCount = queue.filter((item) => item.status === 'queued').length;
  const finishedCount = queue.filter(
    (item) => item.status === 'success' || item.status === 'error'
  ).length;

  return (
    <section className="space-y-4">
      {storageMode === 'firebase' && !canUploadToFirebase && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-amber-800 dark:text-amber-200">
            Sign in with Google to upload directly to your Firebase Cloud Storage bucket.
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </div>
      )}

      {/* Drag and Drop Zone */}
      <div
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        aria-label="Drop images here or click to browse"
        className={`group relative rounded-2xl border-2 border-dashed transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
          compact ? 'p-6 sm:p-8' : 'p-8 sm:p-11'
        } ${
          isDragOver
            ? 'border-violet-500 bg-violet-500/10 scale-[1.005]'
            : 'border-slate-300 dark:border-[#262B3A] bg-white dark:bg-[#11131A] hover:border-violet-500/60 hover:bg-slate-50/70 dark:hover:bg-[#141722]'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFilesSelected(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="flex flex-col items-center text-center max-w-lg mx-auto">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 transition-transform duration-200 ${
              isDragOver
                ? 'bg-violet-600 text-white scale-105'
                : 'bg-violet-600/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400 group-hover:scale-105'
            }`}
          >
            <UploadCloud className="w-6 h-6" />
          </div>

          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
            {isDragOver ? 'Release to queue images' : 'Drop images here, browse, or paste'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            Supports multiple files in JPEG, PNG, WebP, GIF, and AVIF up to{' '}
            <span className="font-mono-tabular text-slate-700 dark:text-slate-200">
              {formatBytes(MAX_UPLOAD_SIZE_BYTES)}
            </span>{' '}
            per image.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <ClipboardPaste className="w-3.5 h-3.5 text-sky-500" />
              Press Ctrl+V / Cmd+V to paste from clipboard
            </span>
          </div>
        </div>
      </div>

      {/* Pre-Upload Organization & Optimization Controls */}
      <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="upload-album-input"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              <Folder className="w-3.5 h-3.5 text-violet-500" />
              Target Album
            </label>
            <input
              id="upload-album-input"
              type="text"
              list="lumadrop-album-suggestions"
              value={targetAlbum}
              onChange={(e) => onChangeTargetAlbum(e.target.value)}
              placeholder="Unsorted"
              maxLength={60}
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-[#161922] border border-slate-200 dark:border-[#242836] text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
            />
            <datalist id="lumadrop-album-suggestions">
              <option value="Unsorted" />
              {availableAlbums
                .filter((name) => name !== 'Unsorted')
                .map((name) => (
                  <option key={name} value={name} />
                ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="upload-tags-input"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              <Tag className="w-3.5 h-3.5 text-sky-500" />
              Initial Tags (comma-separated)
            </label>
            <input
              id="upload-tags-input"
              type="text"
              value={targetTagsInput}
              onChange={(e) => onChangeTargetTagsInput(e.target.value)}
              placeholder="hero, product, dark"
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-[#161922] border border-slate-200 dark:border-[#242836] text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-[#1E2230] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={optimization.enabled}
                onChange={(e) =>
                  onChangeOptimization({
                    ...optimization,
                    enabled: e.target.checked,
                  })
                }
                className="w-4 h-4 rounded border-slate-300 dark:border-[#2E3448] accent-violet-600 cursor-pointer"
              />
              <SlidersHorizontal className="w-3.5 h-3.5 text-violet-500" />
              <span>Optimize to WebP before upload</span>
            </label>

            {optimization.enabled && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="WebP compression quality"
                  value={String(optimization.quality)}
                  onChange={(e) =>
                    onChangeOptimization({
                      ...optimization,
                      quality: Number(e.target.value),
                    })
                  }
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#242836] bg-slate-50 dark:bg-[#161922] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
                >
                  <option value="0.88">High Quality (88%)</option>
                  <option value="0.78">Balanced (78%)</option>
                  <option value="0.65">Compact (65%)</option>
                </select>

                <select
                  aria-label="Maximum image dimension"
                  value={String(optimization.maxDimension)}
                  onChange={(e) =>
                    onChangeOptimization({
                      ...optimization,
                      maxDimension: Number(e.target.value),
                    })
                  }
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#242836] bg-slate-50 dark:bg-[#161922] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
                >
                  <option value="0">Original dimensions</option>
                  <option value="2560">Max 2560 px</option>
                  <option value="1920">Max 1920 px</option>
                  <option value="1280">Max 1280 px</option>
                </select>
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoUpload}
              onChange={onToggleAutoUpload}
              className="w-4 h-4 rounded border-slate-300 dark:border-[#2E3448] accent-violet-600 cursor-pointer"
            />
            <span>Auto-upload on drop</span>
          </label>
        </div>
      </div>

      {/* Queue Controls */}
      {queue.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {queuedCount > 0 && (
            <button
              type="button"
              onClick={onUploadAllQueued}
              className="px-4 py-2 rounded-xl text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Upload {queuedCount} queued
            </button>
          )}
          {finishedCount > 0 && (
            <button
              type="button"
              onClick={onClearFinished}
              className="px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#242836] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Clear finished
            </button>
          )}
        </div>
      )}

      {/* Active Upload Queue */}
      {queue.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] divide-y divide-slate-200 dark:divide-[#1E2230] overflow-hidden">
          {queue.map((item) => {
            const isWorking = item.status === 'validating' || item.status === 'uploading';
            const savedBytes = Math.max(0, item.originalSizeBytes - item.sizeBytes);
            const savedPct =
              item.originalSizeBytes > 0
                ? Math.round((savedBytes / item.originalSizeBytes) * 100)
                : 0;

            return (
              <div
                key={item.localId}
                className="p-4 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  <img
                    src={item.previewUrl}
                    alt={item.filename}
                    className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-[#242836] bg-slate-100 dark:bg-[#181B25] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {item.filename}
                      </p>
                      <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                        {item.progress}%
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-tabular">
                      <span>{getFormatLabel(item.mimeType)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(item.sizeBytes)}</span>
                      {item.optimizedToWebP && savedPct > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          (WebP saved {savedPct}%)
                        </span>
                      )}
                      {item.width > 0 && item.height > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {item.width}×{item.height}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{item.album}</span>
                      {item.tags.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.tags.map((t) => `#${t}`).join(' ')}</span>
                        </>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1F2433] overflow-hidden mt-2.5">
                      <div
                        className={`h-full rounded-full transition-all duration-150 ${
                          item.status === 'error'
                            ? 'bg-red-500'
                            : item.status === 'success'
                            ? 'bg-emerald-500'
                            : 'bg-violet-600 dark:bg-violet-500'
                        }`}
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>

                    <div className="mt-1.5 flex items-center gap-1.5 text-xs">
                      {item.status === 'queued' && (
                        <span className="text-slate-500 dark:text-slate-400">
                          Ready in queue
                        </span>
                      )}
                      {item.status === 'validating' && (
                        <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Validating file on server...
                        </span>
                      )}
                      {item.status === 'uploading' && (
                        <span className="inline-flex items-center gap-1.5 text-violet-600 dark:text-violet-400">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          {storageMode === 'firebase'
                            ? 'Uploading to Firebase Storage...'
                            : 'Uploading to Local Studio Server...'}
                        </span>
                      )}
                      {item.status === 'success' && (
                        <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Uploaded successfully
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="break-words">{item.error || 'Upload failed'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Per-file actions */}
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {item.status === 'queued' && (
                    <button
                      type="button"
                      onClick={() => onUploadSingle(item.localId)}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Upload
                    </button>
                  )}
                  {item.status === 'error' && (
                    <button
                      type="button"
                      onClick={() => onRetryItem(item.localId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#2A3042] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  )}
                  {!isWorking && (
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.localId)}
                      aria-label={`Remove ${item.filename}`}
                      title="Remove from queue"
                      className="p-2 rounded-xl text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      {item.status === 'queued' ? (
                        <Trash2 className="w-4 h-4" />
                      ) : (
                        <X className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
