import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Heart,
  Trash2,
  X,
} from 'lucide-react';
import { formatBytes, formatDate, getFormatLabel } from '../../lib/format';
import type { ImageAsset } from '../../types/image';

interface ImagePreviewModalProps {
  asset: ImageAsset | null;
  onClose: () => void;
  onToggleFavorite: (asset: ImageAsset) => void;
  onRename: (asset: ImageAsset, newName: string) => Promise<void>;
  onCopyUrl: (asset: ImageAsset) => void;
  onDownload: (asset: ImageAsset) => void;
  onRequestDelete: (asset: ImageAsset) => void;
}

export function ImagePreviewModal({
  asset,
  onClose,
  onToggleFavorite,
  onRename,
  onCopyUrl,
  onDownload,
  onRequestDelete,
}: ImagePreviewModalProps) {
  const [copied, setCopied] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    if (!asset) return;
    setEditingName(false);
    setDraftName(asset.filename);
    setCopied(false);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [asset, onClose]);

  if (!asset) return null;

  const absoluteUrl = asset.downloadUrl.startsWith('http')
    ? asset.downloadUrl
    : `${window.location.origin}${asset.downloadUrl}`;

  const handleCopy = () => {
    onCopyUrl(asset);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveRename = async () => {
    if (!draftName.trim() || draftName.trim() === asset.filename) {
      setEditingName(false);
      return;
    }
    setSavingName(true);
    try {
      await onRename(asset, draftName.trim());
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${asset.filename}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] rounded-2xl border border-slate-200 dark:border-[#242836] bg-white dark:bg-[#11131A] shadow-2xl overflow-hidden flex flex-col lg:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Image Stage */}
        <div className="flex-1 bg-slate-100 dark:bg-[#090A0F] flex items-center justify-center p-4 sm:p-8 min-h-[260px] max-h-[55vh] lg:max-h-[92vh] overflow-hidden relative">
          <img
            src={asset.downloadUrl}
            alt={asset.filename}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-full object-contain rounded-lg"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="lg:hidden absolute top-3 right-3 p-2 rounded-xl bg-black/60 text-white hover:bg-black/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Details Panel */}
        <div className="w-full lg:w-[360px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-[#1E2230] p-5 sm:p-6 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {editingName ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveRename();
                        if (e.key === 'Escape') setEditingName(false);
                      }}
                      disabled={savingName}
                      className="w-full px-2.5 py-1.5 rounded-lg text-sm bg-slate-100 dark:bg-[#161922] border border-violet-500 text-slate-900 dark:text-white focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleSaveRename}
                      disabled={savingName}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-600 text-white cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                      {asset.filename}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditingName(true)}
                      aria-label="Rename image"
                      title="Rename"
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {asset.storageProvider === 'firebase'
                    ? 'Firebase Cloud Storage'
                    : 'Local Studio Server'}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close preview"
                className="hidden lg:inline-flex p-2 rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Metadata Table */}
            <dl className="divide-y divide-slate-100 dark:divide-[#1D212F] text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Format</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {getFormatLabel(asset.mimeType)} ({asset.mimeType})
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">File Size</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {formatBytes(asset.sizeBytes)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Dimensions</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {asset.width > 0 && asset.height > 0
                    ? `${asset.width} × ${asset.height} px`
                    : 'Not measured'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Uploaded</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100 text-right">
                  {formatDate(asset.createdAt)}
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="text-slate-500 dark:text-slate-400 mb-1">Storage URL</dt>
                <dd className="text-xs font-mono-tabular text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-[#161922] border border-slate-200 dark:border-[#222634] rounded-xl p-2.5 break-all select-all">
                  {absoluteUrl}
                </dd>
              </div>
            </dl>
          </div>

          {/* Actions */}
          <div className="pt-5 mt-5 border-t border-slate-200 dark:border-[#1E2230] space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium border border-slate-200 dark:border-[#242836] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copy URL
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onDownload(asset)}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Download
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onToggleFavorite(asset)}
                className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  asset.isFavorite
                    ? 'border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-300'
                    : 'border-slate-200 dark:border-[#242836] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${asset.isFavorite ? 'fill-current' : ''}`} />
                {asset.isFavorite ? 'Favorited' : 'Favorite'}
              </button>

              <button
                type="button"
                onClick={() => onRequestDelete(asset)}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Image
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
