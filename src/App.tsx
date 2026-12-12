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
import { Sidebar } from './components/Sidebar';
import { ToastContainer, type ToastMessage } from './components/ToastContainer';
import { StatsGrid } from './features/dashboard/StatsGrid';
import { ImageGallery } from './features/gallery/ImageGallery';
import { ImagePreviewModal } from './features/gallery/ImagePreviewModal';
import { SettingsView } from './features/settings/SettingsView';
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
import {
  computeStatsFromAssets,
  deleteAsset,
  extractImageDimensions,
  fetchLocalLibrary,
  renameAsset,
  toggleFavoriteAsset,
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

  // Default to local mode until user signs into Firebase Auth, then automatically switch to firebase
  const [storageMode, setStorageMode] = useState<StorageProvider>('local');

  const [localImages, setLocalImages] = useState<ImageAsset[]>([]);
  const [localStats, setLocalStats] = useState<DashboardStats>(EMPTY_STATS);
  const [localLoading, setLocalLoading] = useState(true);

  const [firebaseImages, setFirebaseImages] = useState<ImageAsset[]>([]);
  const [firebaseLoading, setFirebaseLoading] = useState(false);
  const [firebaseSuccessfulCount, setFirebaseSuccessfulCount] = useState(0);

  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [autoUpload, setAutoUpload] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [layout, setLayout] = useState<LayoutMode>('grid');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');

  const [selectedImage, setSelectedImage] = useState<ImageAsset | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ImageAsset | null>(null);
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
      setLocalImages(data.images);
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

  // Revoke any dangling queue preview object URLs on unmount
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

  // Keep selectedImage synced with updates (favorite, rename)
  useEffect(() => {
    if (!selectedImage) return;
    const fresh = activeImages.find((img) => img.id === selectedImage.id);
    if (fresh) {
      setSelectedImage(fresh);
    }
  }, [activeImages, selectedImage]);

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
          `Stored in ${uploaded.storageProvider === 'firebase' ? 'Firebase Cloud' : 'Local Studio Server'}`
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

      const prepared: UploadQueueItem[] = await Promise.all(
        files.map(async (file) => {
          const previewUrl = URL.createObjectURL(file);
          const dims = await extractImageDimensions(file);
          return {
            localId: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
            file,
            previewUrl,
            filename: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            width: dims.width,
            height: dims.height,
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
    [autoUpload, runUploadForItem]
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

  const handleCopyUrl = useCallback(
    async (asset: ImageAsset) => {
      const url = asset.downloadUrl.startsWith('http')
        ? asset.downloadUrl
        : `${window.location.origin}${asset.downloadUrl}`;
      try {
        await navigator.clipboard.writeText(url);
        pushToast('success', 'Image URL copied', asset.filename);
      } catch {
        pushToast('info', 'Copy URL', url);
      }
    },
    [pushToast]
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

  const handleConfirmDelete = useCallback(async () => {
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
  }, [pendingDelete, selectedImage, refreshLocalLibrary, pushToast, pushNotification]);

  const recentThreshold = Date.now() - 24 * 60 * 60 * 1000;
  const counts = useMemo(
    () => ({
      library: activeImages.length,
      recent: activeImages.filter(
        (img) => new Date(img.createdAt).getTime() >= recentThreshold
      ).length,
      favorites: activeImages.filter((img) => img.isFavorite).length,
    }),
    [activeImages, recentThreshold]
  );

  const filteredImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeImages.filter((img) => {
      if (activeView === 'favorites' && !img.isFavorite) return false;
      if (
        activeView === 'recent' &&
        new Date(img.createdAt).getTime() < recentThreshold
      ) {
        return false;
      }
      if (q && !img.filename.toLowerCase().includes(q)) return false;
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
  }, [activeImages, activeView, searchQuery, formatFilter, sortBy, recentThreshold]);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090A0F] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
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
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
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
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSelectImage={setSelectedImage}
              onToggleFavorite={handleToggleFavorite}
              onCopyUrl={handleCopyUrl}
              onDownloadImage={handleDownload}
              onRequestDelete={setPendingDelete}
              onGoToUpload={() => setActiveView('upload')}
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
                  : 'Upload new images or clear your active search and format filters.'
              }
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              storageMode={storageMode}
              onChangeStorageMode={(mode) => {
                setStorageMode(mode);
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
        onClose={() => setSelectedImage(null)}
        onToggleFavorite={handleToggleFavorite}
        onRename={handleRename}
        onCopyUrl={handleCopyUrl}
        onDownload={handleDownload}
        onRequestDelete={setPendingDelete}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete image?"
        description={
          pendingDelete
            ? `Permanently delete "${pendingDelete.filename}" from ${
                pendingDelete.storageProvider === 'firebase'
                  ? 'Firebase Storage and Firestore'
                  : 'the Local Studio Server'
              }? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete image"
        isBusy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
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
