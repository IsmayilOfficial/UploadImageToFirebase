import { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  GitMerge,
  Images,
  Search,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react';
import { formatBytes } from '../../lib/format';
import { normalizeClientTags } from '../../services/imageService';
import type { ImageAsset } from '../../types/image';

type TagSortOption = 'count-desc' | 'name-asc' | 'name-desc' | 'size-desc';

interface TagSummary {
  name: string;
  count: number;
  totalBytes: number;
  samples: ImageAsset[];
  albums: string[];
}

interface TagsViewProps {
  images: ImageAsset[];
  loading: boolean;
  onRenameOrMergeTag: (sourceTag: string, targetTag: string) => Promise<void>;
  onRequestDeleteTag: (tag: string, affectedCount: number) => void;
  onOpenTagInLibrary: (tag: string) => void;
  onGoToLibrary: () => void;
}

export function TagsView({
  images,
  loading,
  onRenameOrMergeTag,
  onRequestDeleteTag,
  onOpenTagInLibrary,
  onGoToLibrary,
}: TagsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<TagSortOption>('count-desc');

  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [draftRename, setDraftRename] = useState('');

  const [mergingTag, setMergingTag] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState('');

  const [busyTag, setBusyTag] = useState<string | null>(null);

  const { tagSummaries, taggedImagesCount } = useMemo(() => {
    const map = new Map<
      string,
      { count: number; totalBytes: number; samples: ImageAsset[]; albumSet: Set<string> }
    >();
    let taggedCount = 0;

    for (const img of images) {
      if (img.tags.length > 0) taggedCount += 1;
      for (const tag of img.tags) {
        const entry = map.get(tag) ?? {
          count: 0,
          totalBytes: 0,
          samples: [],
          albumSet: new Set<string>(),
        };
        entry.count += 1;
        entry.totalBytes += img.sizeBytes;
        if (entry.samples.length < 3) entry.samples.push(img);
        entry.albumSet.add(img.album || 'Unsorted');
        map.set(tag, entry);
      }
    }

    const list: TagSummary[] = Array.from(map.entries()).map(([name, entry]) => ({
      name,
      count: entry.count,
      totalBytes: entry.totalBytes,
      samples: entry.samples,
      albums: Array.from(entry.albumSet),
    }));

    return { tagSummaries: list, taggedImagesCount: taggedCount };
  }, [images]);

  const topTag = useMemo(() => {
    if (tagSummaries.length === 0) return null;
    return [...tagSummaries].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))[0];
  }, [tagSummaries]);

  const existingTagSet = useMemo(
    () => new Set(tagSummaries.map((t) => t.name)),
    [tagSummaries]
  );

  const filteredTags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    const list = q
      ? tagSummaries.filter(
          (t) =>
            t.name.includes(q) ||
            t.albums.some((album) => album.toLowerCase().includes(q))
        )
      : tagSummaries;

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'name-desc':
          return b.name.localeCompare(a.name);
        case 'size-desc':
          return b.totalBytes - a.totalBytes || b.count - a.count;
        case 'count-desc':
        default:
          return b.count - a.count || a.name.localeCompare(b.name);
      }
    });
  }, [tagSummaries, searchQuery, sortBy]);

  const normalizedDraftRename = useMemo(
    () => normalizeClientTags([draftRename])[0] ?? '',
    [draftRename]
  );

  const startRename = (tagName: string) => {
    setMergingTag(null);
    setEditingTag(tagName);
    setDraftRename(tagName);
  };

  const startMerge = (tagName: string) => {
    setEditingTag(null);
    const other = tagSummaries.find((t) => t.name !== tagName)?.name ?? '';
    setMergingTag(tagName);
    setMergeTarget(other);
  };

  const handleConfirmRename = async (sourceTag: string) => {
    if (!normalizedDraftRename || normalizedDraftRename === sourceTag) return;
    setBusyTag(sourceTag);
    try {
      await onRenameOrMergeTag(sourceTag, normalizedDraftRename);
      setEditingTag(null);
      setDraftRename('');
    } finally {
      setBusyTag(null);
    }
  };

  const handleConfirmMerge = async (sourceTag: string) => {
    if (!mergeTarget || mergeTarget === sourceTag) return;
    setBusyTag(sourceTag);
    try {
      await onRenameOrMergeTag(sourceTag, mergeTarget);
      setMergingTag(null);
      setMergeTarget('');
    } finally {
      setBusyTag(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Summary Metrics */}
      <section aria-label="Tag summary metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Unique Tags
            </span>
            <TagIcon className="w-4 h-4 text-violet-500" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-white font-mono-tabular">
            {loading ? '—' : tagSummaries.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active across your library
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Tagged Assets
            </span>
            <Images className="w-4 h-4 text-sky-500" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-white font-mono-tabular">
            {loading ? '—' : `${taggedImagesCount} / ${images.length}`}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {loading
              ? 'Loading library...'
              : `${Math.max(0, images.length - taggedImagesCount)} untagged`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Most Used Tag
            </span>
            <GitMerge className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-slate-900 dark:text-white truncate">
            {loading ? '—' : topTag ? `#${topTag.name}` : 'None'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {topTag ? `${topTag.count} image(s) · ${formatBytes(topTag.totalBytes)}` : 'Add tags to images'}
          </p>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter tags or album names..."
            aria-label="Filter tags"
            className="w-full pl-9 pr-8 py-2 rounded-xl text-sm bg-white dark:bg-[#11131A] border border-slate-200 dark:border-[#222634] text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear tag filter"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as TagSortOption)}
            aria-label="Sort tags"
            className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] text-slate-700 dark:text-slate-200 focus:outline-none focus:border-violet-500 cursor-pointer"
          >
            <option value="count-desc">Most used</option>
            <option value="name-asc">Tag A–Z</option>
            <option value="name-desc">Tag Z–A</option>
            <option value="size-desc">Largest footprint</option>
          </select>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] divide-y divide-slate-200 dark:divide-[#1E2230]">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-[#191D28]" />
                <div className="h-4 w-32 rounded bg-slate-200 dark:bg-[#1C202E]" />
              </div>
              <div className="h-4 w-24 rounded bg-slate-100 dark:bg-[#161924]" />
            </div>
          ))}
        </div>
      )}

      {/* Empty Library Tags State */}
      {!loading && tagSummaries.length === 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#181B25] text-slate-400 flex items-center justify-center mx-auto mb-4">
            <TagIcon className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            No tags created yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            Add tags during upload, via the library bulk action bar, or inside any image preview modal to organize and manage them here.
          </p>
          <button
            type="button"
            onClick={onGoToLibrary}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer"
          >
            Open My Library
          </button>
        </div>
      )}

      {/* Filtered Empty State */}
      {!loading && tagSummaries.length > 0 && filteredTags.length === 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-10 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            No tags match &ldquo;{searchQuery}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="mt-3 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline cursor-pointer"
          >
            Clear filter
          </button>
        </div>
      )}

      {/* Tag Directory */}
      {!loading && filteredTags.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] overflow-hidden">
          <div className="hidden md:grid md:grid-cols-[minmax(0,2fr)_110px_110px_auto] gap-4 px-5 py-3 border-b border-slate-200 dark:border-[#1E2230] text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Tag</span>
            <span className="text-right">Images</span>
            <span className="text-right">Storage</span>
            <span className="text-right min-w-[220px]">Actions</span>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#1E2230]">
            {filteredTags.map((tag) => {
              const isEditing = editingTag === tag.name;
              const isMerging = mergingTag === tag.name;
              const isBusy = busyTag === tag.name;
              const willMergeOnRename =
                isEditing &&
                Boolean(normalizedDraftRename) &&
                normalizedDraftRename !== tag.name &&
                existingTagSet.has(normalizedDraftRename);

              return (
                <div
                  key={tag.name}
                  className="px-4 sm:px-5 py-3.5 grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_110px_110px_auto] gap-3 md:gap-4 items-center hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                >
                  {/* Tag Name & Preview Thumbnails */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center -space-x-2 shrink-0">
                      {tag.samples.map((sample) => (
                        <img
                          key={sample.id}
                          src={sample.downloadUrl}
                          alt={sample.filename}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-lg object-cover border border-white dark:border-[#11131A] bg-slate-100 dark:bg-[#181B25]"
                        />
                      ))}
                    </div>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenTagInLibrary(tag.name)}
                        className="text-sm font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer truncate block max-w-full text-left"
                      >
                        #{tag.name}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {tag.albums.slice(0, 3).join(' · ')}
                        {tag.albums.length > 3 ? ` · +${tag.albums.length - 3}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Mobile Compact Counts */}
                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular md:hidden">
                    <span>
                      {tag.count} {tag.count === 1 ? 'image' : 'images'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(tag.totalBytes)}</span>
                  </div>

                  {/* Desktop Counts */}
                  <div className="hidden md:block text-right text-sm text-slate-700 dark:text-slate-200 font-mono-tabular">
                    {tag.count}
                  </div>
                  <div className="hidden md:block text-right text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {formatBytes(tag.totalBytes)}
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center md:justify-end gap-2 min-w-0 md:min-w-[220px]">
                    {isEditing ? (
                      <div className="flex flex-col items-stretch sm:items-end gap-1.5 w-full md:w-auto">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={draftRename}
                            onChange={(e) => setDraftRename(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleConfirmRename(tag.name);
                              if (e.key === 'Escape') setEditingTag(null);
                            }}
                            aria-label={`Rename tag ${tag.name}`}
                            placeholder="new-tag-name"
                            disabled={isBusy}
                            className="w-36 sm:w-40 px-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-[#161922] border border-violet-500 text-slate-900 dark:text-white focus:outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => void handleConfirmRename(tag.name)}
                            disabled={
                              isBusy ||
                              !normalizedDraftRename ||
                              normalizedDraftRename === tag.name
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            {willMergeOnRename ? 'Merge' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTag(null)}
                            disabled={isBusy}
                            aria-label="Cancel rename"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {willMergeOnRename && (
                          <span className="text-[11px] text-amber-600 dark:text-amber-400">
                            Matches existing #{normalizedDraftRename} — saving will merge
                          </span>
                        )}
                      </div>
                    ) : isMerging ? (
                      <div className="flex items-center gap-1.5 w-full md:w-auto">
                        <select
                          value={mergeTarget}
                          onChange={(e) => setMergeTarget(e.target.value)}
                          aria-label={`Merge ${tag.name} into`}
                          disabled={isBusy}
                          className="flex-1 md:w-40 px-2.5 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-[#161922] border border-violet-500 text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                        >
                          {tagSummaries
                            .filter((t) => t.name !== tag.name)
                            .map((other) => (
                              <option key={other.name} value={other.name}>
                                #{other.name} ({other.count})
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleConfirmMerge(tag.name)}
                          disabled={isBusy || !mergeTarget || mergeTarget === tag.name}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                          Merge
                        </button>
                        <button
                          type="button"
                          onClick={() => setMergingTag(null)}
                          disabled={isBusy}
                          aria-label="Cancel merge"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startRename(tag.name)}
                          aria-label={`Rename #${tag.name}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#242836] text-slate-700 dark:text-slate-200 hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-violet-300 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Rename
                        </button>

                        <button
                          type="button"
                          onClick={() => startMerge(tag.name)}
                          disabled={tagSummaries.length < 2}
                          aria-label={`Merge #${tag.name}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#242836] text-slate-700 dark:text-slate-200 hover:border-violet-500/50 hover:text-violet-600 dark:hover:text-violet-300 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                          Merge
                        </button>

                        <button
                          type="button"
                          onClick={() => onRequestDeleteTag(tag.name, tag.count)}
                          aria-label={`Delete #${tag.name}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
