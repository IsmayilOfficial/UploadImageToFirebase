import { useState } from 'react';
import {
  Archive,
  Check,
  CheckSquare,
  Copy,
  Download,
  Folder,
  Heart,
  ImageOff,
  LayoutGrid,
  List,
  Search,
  Square,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatBytes, formatShortDate, getFormatLabel } from '../../lib/format';
import type {
  FormatFilter,
  ImageAsset,
  LayoutMode,
  SortOption,
} from '../../types/image';

interface ImageGalleryProps {
  images: ImageAsset[];
  loading: boolean;
  layout: LayoutMode;
  onLayoutChange: (mode: LayoutMode) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  formatFilter: FormatFilter;
  onFormatFilterChange: (filter: FormatFilter) => void;
  albumFilter: string;
  onAlbumFilterChange: (album: string) => void;
  availableAlbums: string[];
  tagFilter: string | null;
  onTagFilterChange: (tag: string | null) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onClearSelection: () => void;
  onBatchSetAlbum: (album: string) => Promise<void>;
  onBatchAddTags: (tagsInput: string) => Promise<void>;
  onBatchExportZip: () => Promise<void>;
  onBatchDeleteRequest: () => void;
  zipExporting: boolean;
  onSelectImage: (asset: ImageAsset) => void;
  onToggleFavorite: (asset: ImageAsset) => void;
  onCopyUrl: (asset: ImageAsset) => void;
  onDownloadImage: (asset: ImageAsset) => void;
  onRequestDelete: (asset: ImageAsset) => void;
  onGoToUpload: () => void;
  onManageTags?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  hideToolbar?: boolean;
}

const FORMAT_OPTIONS: { id: FormatFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'jpeg', label: 'JPEG' },
  { id: 'png', label: 'PNG' },
  { id: 'webp', label: 'WebP' },
  { id: 'gif', label: 'GIF' },
  { id: 'avif', label: 'AVIF' },
];

export function ImageGallery({
  images,
  loading,
  layout,
  onLayoutChange,
  sortBy,
  onSortChange,
  formatFilter,
  onFormatFilterChange,
  albumFilter,
  onAlbumFilterChange,
  availableAlbums,
  tagFilter,
  onTagFilterChange,
  searchQuery,
  onSearchChange,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onBatchSetAlbum,
  onBatchAddTags,
  onBatchExportZip,
  onBatchDeleteRequest,
  zipExporting,
  onSelectImage,
  onToggleFavorite,
  onCopyUrl,
  onDownloadImage,
  onRequestDelete,
  onGoToUpload,
  onManageTags,
  emptyTitle = 'No images in your library yet',
  emptyDescription = 'Upload JPEG, PNG, WebP, GIF, or AVIF assets to start managing your cloud studio library.',
  hideToolbar = false,
}: ImageGalleryProps) {
  const [albumPopoverOpen, setAlbumPopoverOpen] = useState(false);
  const [batchAlbumInput, setBatchAlbumInput] = useState('');
  const [tagPopoverOpen, setTagPopoverOpen] = useState(false);
  const [batchTagsInput, setBatchTagsInput] = useState('');
  const [batchBusy, setBatchBusy] = useState(false);

  const selectedCount = selectedIds.size;
  const allVisibleSelected =
    images.length > 0 && images.every((img) => selectedIds.has(img.id));

  const handleApplyBatchAlbum = async () => {
    if (!batchAlbumInput.trim()) return;
    setBatchBusy(true);
    try {
      await onBatchSetAlbum(batchAlbumInput.trim());
      setBatchAlbumInput('');
      setAlbumPopoverOpen(false);
    } finally {
      setBatchBusy(false);
    }
  };

  const handleApplyBatchTags = async () => {
    if (!batchTagsInput.trim()) return;
    setBatchBusy(true);
    try {
      await onBatchAddTags(batchTagsInput);
      setBatchTagsInput('');
      setTagPopoverOpen(false);
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {!hideToolbar && (
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Format Filter Segmented Control + Active Tag Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] overflow-x-auto">
              {FORMAT_OPTIONS.map((opt) => {
                const active = formatFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onFormatFilterChange(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {tagFilter && (
              <button
                type="button"
                onClick={() => onTagFilterChange(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Tag: #{tagFilter}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Mobile search fallback */}
            <div className="relative md:hidden flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search filename or #tag..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-white dark:bg-[#11131A] border border-slate-200 dark:border-[#222634] text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
              />
            </div>

            {/* Album Filter Select */}
            <select
              value={albumFilter}
              onChange={(e) => onAlbumFilterChange(e.target.value)}
              aria-label="Filter by album"
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
            >
              <option value="all">All albums</option>
              {availableAlbums.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>

            {onManageTags && (
              <button
                type="button"
                onClick={onManageTags}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] text-slate-700 dark:text-slate-200 hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-violet-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Tag className="w-3.5 h-3.5 text-sky-500" />
                Manage Tags
              </button>
            )}

            {/* Sort Select */}
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              aria-label="Sort images"
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
            >
              <option value="date-desc">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="name-asc">Filename A–Z</option>
              <option value="name-desc">Filename Z–A</option>
              <option value="size-desc">Largest size</option>
            </select>

            {/* Layout Toggle */}
            <div className="flex items-center p-1 rounded-xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A]">
              <button
                type="button"
                onClick={() => onLayoutChange('grid')}
                aria-label="Grid layout"
                aria-pressed={layout === 'grid'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  layout === 'grid'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onLayoutChange('list')}
                aria-label="List layout"
                aria-pressed={layout === 'list'}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  layout === 'list'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Select Bulk Action Bar */}
      {selectedCount > 0 && (
        <div
          role="region"
          aria-label="Bulk selection actions"
          className="rounded-2xl border border-violet-500/40 bg-white dark:bg-[#141722] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-slate-900 dark:text-white font-mono-tabular">
              {selectedCount} selected
            </span>
            <button
              type="button"
              onClick={() =>
                allVisibleSelected
                  ? onClearSelection()
                  : onSelectAll(images.map((i) => i.id))
              }
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              {allVisibleSelected ? 'Deselect all' : `Select all (${images.length})`}
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 relative">
            {/* Move to Album Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlbumPopoverOpen((p) => !p);
                  setTagPopoverOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#262B3A] bg-slate-50 dark:bg-[#1A1E2C] text-slate-700 dark:text-slate-200 hover:border-violet-500/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Folder className="w-3.5 h-3.5 text-violet-500" />
                Move to Album
              </button>

              {albumPopoverOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-[#262B3A] bg-white dark:bg-[#11131A] p-3 shadow-xl z-30 space-y-2.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Assign album to {selectedCount} item(s)
                  </p>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      list="lumadrop-bulk-albums"
                      value={batchAlbumInput}
                      onChange={(e) => setBatchAlbumInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleApplyBatchAlbum();
                      }}
                      placeholder="Album name..."
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-[#161922] border border-slate-200 dark:border-[#242836] text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleApplyBatchAlbum}
                      disabled={batchBusy || !batchAlbumInput.trim()}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-600 text-white disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      Apply
                    </button>
                  </div>
                  <datalist id="lumadrop-bulk-albums">
                    {availableAlbums.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  {availableAlbums.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {availableAlbums.slice(0, 6).map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={async () => {
                            setBatchBusy(true);
                            try {
                              await onBatchSetAlbum(name);
                              setAlbumPopoverOpen(false);
                            } finally {
                              setBatchBusy(false);
                            }
                          }}
                          className="text-[11px] px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#191D2A] text-slate-600 dark:text-slate-300 hover:text-violet-600 dark:hover:text-violet-300 cursor-pointer"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Add Tags Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setTagPopoverOpen((p) => !p);
                  setAlbumPopoverOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#262B3A] bg-slate-50 dark:bg-[#1A1E2C] text-slate-700 dark:text-slate-200 hover:border-violet-500/50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Tag className="w-3.5 h-3.5 text-sky-500" />
                Add Tags
              </button>

              {tagPopoverOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 dark:border-[#262B3A] bg-white dark:bg-[#11131A] p-3 shadow-xl z-30 space-y-2.5">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Add comma-separated tags
                  </p>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={batchTagsInput}
                      onChange={(e) => setBatchTagsInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleApplyBatchTags();
                      }}
                      placeholder="featured, web"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-[#161922] border border-slate-200 dark:border-[#242836] text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleApplyBatchTags}
                      disabled={batchBusy || !batchTagsInput.trim()}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-600 text-white disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Export ZIP */}
            <button
              type="button"
              onClick={onBatchExportZip}
              disabled={zipExporting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Archive className="w-3.5 h-3.5" />
              {zipExporting ? 'Bundling ZIP...' : 'Export ZIP'}
            </button>

            {/* Batch Delete */}
            <button
              type="button"
              onClick={onBatchDeleteRequest}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] overflow-hidden"
            >
              <div className="aspect-[4/3] bg-slate-200 dark:bg-[#191D28]" />
              <div className="p-3.5 space-y-2">
                <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-[#1C202E]" />
                <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-[#161924]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && images.length === 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#181B25] text-slate-400 flex items-center justify-center mx-auto mb-4">
            <ImageOff className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {emptyTitle}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            {emptyDescription}
          </p>
          <button
            type="button"
            onClick={onGoToUpload}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Upload Images
          </button>
        </div>
      )}

      {/* Grid View */}
      {!loading && images.length > 0 && layout === 'grid' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {images.map((asset) => {
            const isSelected = selectedIds.has(asset.id);
            return (
              <article
                key={asset.id}
                className={`group rounded-2xl border bg-white dark:bg-[#11131A] overflow-hidden transition-colors ${
                  isSelected
                    ? 'border-violet-500 ring-1 ring-violet-500/40'
                    : 'border-slate-200 dark:border-[#222634] hover:border-violet-500/50'
                }`}
              >
                <div
                  onClick={() => onSelectImage(asset)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectImage(asset);
                    }
                  }}
                  aria-label={`Preview ${asset.filename}`}
                  className="relative aspect-[4/3] bg-slate-100 dark:bg-[#161923] overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  <img
                    src={asset.downloadUrl}
                    alt={asset.filename}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150" />

                  {/* Selection Checkbox */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(asset.id);
                    }}
                    aria-label={isSelected ? `Deselect ${asset.filename}` : `Select ${asset.filename}`}
                    aria-pressed={isSelected}
                    className={`absolute top-2.5 left-2.5 w-7 h-7 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-violet-600 text-white opacity-100'
                        : selectedCount > 0
                        ? 'bg-black/65 text-white opacity-100 hover:bg-black/80'
                        : 'bg-black/60 text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-black/80'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <span className="w-3.5 h-3.5 rounded-[4px] border border-white/80" />
                    )}
                  </button>

                  {/* Hover Quick Actions */}
                  <div
                    className="absolute top-2.5 right-2.5 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(asset)}
                      aria-label={asset.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                      title={asset.isFavorite ? 'Unfavorite' : 'Favorite'}
                      className={`p-2 rounded-xl backdrop-blur-xs transition-colors cursor-pointer ${
                        asset.isFavorite
                          ? 'bg-violet-600 text-white'
                          : 'bg-black/60 text-white hover:bg-black/80'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${asset.isFavorite ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyUrl(asset)}
                      aria-label={`Copy URL for ${asset.filename}`}
                      title="Copy URL"
                      className="p-2 rounded-xl bg-black/60 text-white hover:bg-black/80 backdrop-blur-xs transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadImage(asset)}
                      aria-label={`Download ${asset.filename}`}
                      title="Download"
                      className="p-2 rounded-xl bg-black/60 text-white hover:bg-black/80 backdrop-blur-xs transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(asset)}
                      aria-label={`Delete ${asset.filename}`}
                      title="Delete"
                      className="p-2 rounded-xl bg-black/60 text-red-300 hover:bg-red-600 hover:text-white backdrop-blur-xs transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectImage(asset)}
                      className="text-sm font-medium text-slate-900 dark:text-white truncate hover:text-violet-600 dark:hover:text-violet-400 transition-colors text-left cursor-pointer"
                    >
                      {asset.filename}
                    </button>
                    {asset.isFavorite && (
                      <Heart className="w-3.5 h-3.5 text-violet-500 fill-current shrink-0" />
                    )}
                  </div>

                  {/* Unboxed technical metadata */}
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                    {getFormatLabel(asset.mimeType)} · {formatBytes(asset.sizeBytes)}
                    {asset.width > 0 && asset.height > 0
                      ? ` · ${asset.width}×${asset.height}`
                      : ''}
                    {' · '}
                    {formatShortDate(asset.createdAt)}
                  </p>

                  {/* Unboxed album & clickable tags */}
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-400 dark:text-slate-500">
                    <button
                      type="button"
                      onClick={() => onAlbumFilterChange(asset.album)}
                      className="hover:text-slate-700 dark:hover:text-slate-300 transition-colors cursor-pointer truncate max-w-[140px]"
                    >
                      {asset.album || 'Unsorted'}
                    </button>
                    {asset.tags.slice(0, 4).map((tag) => (
                      <span key={tag} className="inline-flex items-center gap-1.5">
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onTagFilterChange(tag)}
                          className="text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          #{tag}
                        </button>
                      </span>
                    ))}
                    {asset.tags.length > 4 && (
                      <span className="text-slate-400 dark:text-slate-500 font-mono-tabular">
                        +{asset.tags.length - 4}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* List View */}
      {!loading && images.length > 0 && layout === 'list' && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E2230] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-4 pr-2 w-10">
                  <button
                    type="button"
                    onClick={() =>
                      allVisibleSelected
                        ? onClearSelection()
                        : onSelectAll(images.map((i) => i.id))
                    }
                    aria-label={allVisibleSelected ? 'Deselect all visible' : 'Select all visible'}
                    className="text-slate-400 hover:text-violet-500 cursor-pointer flex items-center"
                  >
                    {allVisibleSelected ? (
                      <CheckSquare className="w-4 h-4 text-violet-500" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-3">Asset</th>
                <th className="py-3 px-3">Album & Tags</th>
                <th className="py-3 px-3">Format</th>
                <th className="py-3 px-3 text-right">Dimensions</th>
                <th className="py-3 px-3 text-right">Size</th>
                <th className="py-3 px-3">Uploaded</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1B1F2C] text-sm">
              {images.map((asset) => {
                const isSelected = selectedIds.has(asset.id);
                return (
                  <tr
                    key={asset.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-violet-500/[0.06]'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <td className="py-2.5 pl-4 pr-2">
                      <button
                        type="button"
                        onClick={() => onToggleSelect(asset.id)}
                        aria-label={isSelected ? `Deselect ${asset.filename}` : `Select ${asset.filename}`}
                        className="text-slate-400 hover:text-violet-500 cursor-pointer flex items-center"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-violet-500" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => onSelectImage(asset)}
                        className="flex items-center gap-3 text-left cursor-pointer group"
                      >
                        <img
                          src={asset.downloadUrl}
                          alt={asset.filename}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-[#242836] shrink-0"
                        />
                        <span className="font-medium text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 truncate max-w-[200px]">
                          {asset.filename}
                        </span>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                      <span>{asset.album || 'Unsorted'}</span>
                      {asset.tags.length > 0 && (
                        <span className="text-sky-600 dark:text-sky-400">
                          {' '}
                          · {asset.tags.map((t) => `#${t}`).join(' ')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {getFormatLabel(asset.mimeType)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 text-right font-mono-tabular">
                      {asset.width > 0 && asset.height > 0
                        ? `${asset.width}×${asset.height}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 text-right font-mono-tabular">
                      {formatBytes(asset.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap">
                      {formatShortDate(asset.createdAt)}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(asset)}
                          aria-label={asset.isFavorite ? 'Remove favorite' : 'Favorite'}
                          className={`p-2 rounded-lg transition-colors cursor-pointer ${
                            asset.isFavorite
                              ? 'text-violet-600 dark:text-violet-400'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${asset.isFavorite ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onCopyUrl(asset)}
                          aria-label={`Copy URL for ${asset.filename}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadImage(asset)}
                          aria-label={`Download ${asset.filename}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(asset)}
                          aria-label={`Delete ${asset.filename}`}
                          className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
