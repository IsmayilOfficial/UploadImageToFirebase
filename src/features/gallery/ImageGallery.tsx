import {
  Copy,
  Download,
  Heart,
  ImageOff,
  LayoutGrid,
  List,
  Search,
  Trash2,
  Upload,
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
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectImage: (asset: ImageAsset) => void;
  onToggleFavorite: (asset: ImageAsset) => void;
  onCopyUrl: (asset: ImageAsset) => void;
  onDownloadImage: (asset: ImageAsset) => void;
  onRequestDelete: (asset: ImageAsset) => void;
  onGoToUpload: () => void;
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
  searchQuery,
  onSearchChange,
  onSelectImage,
  onToggleFavorite,
  onCopyUrl,
  onDownloadImage,
  onRequestDelete,
  onGoToUpload,
  emptyTitle = 'No images in your library yet',
  emptyDescription = 'Upload JPEG, PNG, WebP, GIF, or AVIF assets to start managing your cloud studio library.',
  hideToolbar = false,
}: ImageGalleryProps) {
  return (
    <div className="space-y-4">
      {!hideToolbar && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Format Filter Segmented Control */}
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

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Mobile search fallback */}
            <div className="relative md:hidden flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search filename..."
                className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-white dark:bg-[#11131A] border border-slate-200 dark:border-[#222634] text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
              />
            </div>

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
          {images.map((asset) => (
            <article
              key={asset.id}
              className="group rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] overflow-hidden hover:border-violet-500/50 transition-colors"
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

                {/* Unboxed clean metadata with typographic separators */}
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                  {getFormatLabel(asset.mimeType)} · {formatBytes(asset.sizeBytes)}
                  {asset.width > 0 && asset.height > 0
                    ? ` · ${asset.width}×${asset.height}`
                    : ''}
                  {' · '}
                  {formatShortDate(asset.createdAt)}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* List View */}
      {!loading && images.length > 0 && layout === 'list' && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#1E2230] text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Asset</th>
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4 text-right">Dimensions</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-4">Uploaded</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1B1F2C] text-sm">
              {images.map((asset) => (
                <tr
                  key={asset.id}
                  className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
                >
                  <td className="py-2.5 px-4">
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
                      <span className="font-medium text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 truncate max-w-[220px]">
                        {asset.filename}
                      </span>
                    </button>
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {getFormatLabel(asset.mimeType)}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 text-right font-mono-tabular">
                    {asset.width > 0 && asset.height > 0
                      ? `${asset.width}×${asset.height}`
                      : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-300 text-right font-mono-tabular">
                    {formatBytes(asset.sizeBytes)}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap">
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
