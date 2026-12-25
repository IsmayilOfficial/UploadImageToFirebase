import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Heart,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { formatBytes, formatDate, getFormatLabel } from '../../lib/format';
import { normalizeClientTags } from '../../services/imageService';
import type { ImageAsset } from '../../types/image';

type SnippetFormat = 'url' | 'markdown' | 'html' | 'json';

interface ImagePreviewModalProps {
  asset: ImageAsset | null;
  availableAlbums: string[];
  onClose: () => void;
  onToggleFavorite: (asset: ImageAsset) => void;
  onRename: (asset: ImageAsset, newName: string) => Promise<void>;
  onUpdateOrganization: (
    asset: ImageAsset,
    patch: { album?: string; tags?: string[] }
  ) => Promise<void>;
  onCopyText: (text: string, label: string) => void;
  onDownload: (asset: ImageAsset) => void;
  onRequestDelete: (asset: ImageAsset) => void;
}

export function ImagePreviewModal({
  asset,
  availableAlbums,
  onClose,
  onToggleFavorite,
  onRename,
  onUpdateOrganization,
  onCopyText,
  onDownload,
  onRequestDelete,
}: ImagePreviewModalProps) {
  const [copied, setCopied] = useState(false);
  const [snippetFormat, setSnippetFormat] = useState<SnippetFormat>('url');
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [editingAlbum, setEditingAlbum] = useState(false);
  const [draftAlbum, setDraftAlbum] = useState('Unsorted');
  const [newTagInput, setNewTagInput] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);

  useEffect(() => {
    if (!asset) return;
    setEditingName(false);
    setDraftName(asset.filename);
    setEditingAlbum(false);
    setDraftAlbum(asset.album || 'Unsorted');
    setNewTagInput('');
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

  const getSnippetValue = (): string => {
    switch (snippetFormat) {
      case 'markdown':
        return `![${asset.filename}](${absoluteUrl})`;
      case 'html': {
        const dims =
          asset.width > 0 && asset.height > 0
            ? ` width="${asset.width}" height="${asset.height}"`
            : '';
        return `<img src="${absoluteUrl}" alt="${asset.filename}"${dims} />`;
      }
      case 'json':
        return JSON.stringify(
          {
            filename: asset.filename,
            url: absoluteUrl,
            format: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            width: asset.width,
            height: asset.height,
            album: asset.album,
            tags: asset.tags,
          },
          null,
          2
        );
      case 'url':
      default:
        return absoluteUrl;
    }
  };

  const snippetValue = getSnippetValue();

  const handleCopySnippet = () => {
    const labelMap: Record<SnippetFormat, string> = {
      url: 'Image URL',
      markdown: 'Markdown snippet',
      html: 'HTML snippet',
      json: 'JSON metadata',
    };
    onCopyText(snippetValue, labelMap[snippetFormat]);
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

  const handleSaveAlbum = async () => {
    const next = draftAlbum.trim() || 'Unsorted';
    if (next === asset.album) {
      setEditingAlbum(false);
      return;
    }
    setSavingOrg(true);
    try {
      await onUpdateOrganization(asset, { album: next });
      setEditingAlbum(false);
    } finally {
      setSavingOrg(false);
    }
  };

  const handleAddTag = async () => {
    if (!newTagInput.trim()) return;
    const merged = normalizeClientTags([...asset.tags, ...newTagInput.split(',')]);
    setSavingOrg(true);
    try {
      await onUpdateOrganization(asset, { tags: merged });
      setNewTagInput('');
    } finally {
      setSavingOrg(false);
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const nextTags = asset.tags.filter((t) => t !== tagToRemove);
    setSavingOrg(true);
    try {
      await onUpdateOrganization(asset, { tags: nextTags });
    } finally {
      setSavingOrg(false);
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
        <div className="flex-1 bg-slate-100 dark:bg-[#090A0F] flex items-center justify-center p-4 sm:p-8 min-h-[240px] max-h-[45vh] lg:max-h-[92vh] overflow-hidden relative">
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
        <div className="w-full lg:w-[390px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-[#1E2230] p-5 sm:p-6 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-4">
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
              <div className="py-2 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Format</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {getFormatLabel(asset.mimeType)} ({asset.mimeType})
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">File Size</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {formatBytes(asset.sizeBytes)}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Dimensions</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
                  {asset.width > 0 && asset.height > 0
                    ? `${asset.width} × ${asset.height} px`
                    : 'Not measured'}
                </dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Uploaded</dt>
                <dd className="font-mono-tabular text-slate-900 dark:text-slate-100 text-right">
                  {formatDate(asset.createdAt)}
                </dd>
              </div>

              {/* Editable Album */}
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-slate-500 dark:text-slate-400">Album</dt>
                <dd className="flex-1 flex items-center justify-end gap-1.5 min-w-0">
                  {editingAlbum ? (
                    <>
                      <input
                        type="text"
                        list="lumadrop-preview-albums"
                        value={draftAlbum}
                        onChange={(e) => setDraftAlbum(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleSaveAlbum();
                          if (e.key === 'Escape') setEditingAlbum(false);
                        }}
                        disabled={savingOrg}
                        className="w-36 px-2 py-1 rounded-lg text-xs bg-slate-100 dark:bg-[#161922] border border-violet-500 text-slate-900 dark:text-white focus:outline-none"
                        autoFocus
                      />
                      <datalist id="lumadrop-preview-albums">
                        <option value="Unsorted" />
                        {availableAlbums.map((a) => (
                          <option key={a} value={a} />
                        ))}
                      </datalist>
                      <button
                        type="button"
                        onClick={handleSaveAlbum}
                        disabled={savingOrg}
                        className="px-2 py-1 rounded-lg text-xs font-medium bg-violet-600 text-white cursor-pointer"
                      >
                        Save
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-900 dark:text-slate-100 truncate">
                        {asset.album || 'Unsorted'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingAlbum(true)}
                        aria-label="Edit album"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </dd>
              </div>

              {/* Editable Tags */}
              <div className="py-2.5 space-y-2">
                <dt className="text-slate-500 dark:text-slate-400 text-xs">Tags</dt>
                <dd className="space-y-2">
                  {asset.tags.length > 0 && (
                    <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-xs">
                      {asset.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            disabled={savingOrg}
                            aria-label={`Remove tag ${tag}`}
                            className="text-slate-400 hover:text-red-500 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleAddTag();
                      }}
                      placeholder="Add tag..."
                      disabled={savingOrg || asset.tags.length >= 10}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-[#161922] border border-slate-200 dark:border-[#242836] text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      disabled={savingOrg || !newTagInput.trim() || asset.tags.length >= 10}
                      aria-label="Add tag"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#262B3A] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </button>
                  </div>
                </dd>
              </div>

              {/* Share & Embed Snippets */}
              <div className="py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400 text-xs">
                    Embed & Share
                  </dt>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg border border-slate-200 dark:border-[#222634] bg-slate-50 dark:bg-[#161922]">
                    {(['url', 'markdown', 'html', 'json'] as SnippetFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          setSnippetFormat(fmt);
                          setCopied(false);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium uppercase transition-colors cursor-pointer ${
                          snippetFormat === fmt
                            ? 'bg-violet-600 text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {fmt === 'url' ? 'URL' : fmt === 'markdown' ? 'MD' : fmt.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <dd className="text-xs font-mono-tabular text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-[#161922] border border-slate-200 dark:border-[#222634] rounded-xl p-2.5 break-all max-h-28 overflow-y-auto select-all whitespace-pre-wrap">
                  {snippetValue}
                </dd>
              </div>
            </dl>
          </div>

          {/* Actions */}
          <div className="pt-4 mt-4 border-t border-slate-200 dark:border-[#1E2230] space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCopySnippet}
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
                    Copy {snippetFormat === 'url' ? 'URL' : snippetFormat.toUpperCase()}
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
