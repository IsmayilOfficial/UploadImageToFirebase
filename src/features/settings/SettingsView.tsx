import type { User } from 'firebase/auth';
import {
  Cloud,
  Database,
  LogIn,
  LogOut,
  Moon,
  Server,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { firebaseConfig, isFirebaseConfigured } from '../../lib/firebase';
import type { StorageProvider } from '../../types/image';

interface SettingsViewProps {
  storageMode: StorageProvider;
  onChangeStorageMode: (mode: StorageProvider) => void;
  firestoreStatus: 'connected' | 'offline' | 'unconfigured';
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export function SettingsView({
  storageMode,
  onChangeStorageMode,
  firestoreStatus,
  user,
  onSignIn,
  onSignOut,
  theme,
  onToggleTheme,
}: SettingsViewProps) {
  return (
    <div className="max-w-3xl space-y-6">
      {/* Storage Provider Selection */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Storage Destination
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Choose whether uploads target your authenticated Firebase Cloud Storage bucket + Firestore metadata, or the Local Studio Express server.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onChangeStorageMode('firebase')}
            disabled={!isFirebaseConfigured}
            className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer disabled:opacity-50 ${
              storageMode === 'firebase'
                ? 'border-violet-500 bg-violet-500/10'
                : 'border-slate-200 dark:border-[#242836] hover:border-slate-300 dark:hover:border-[#32384D]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <Cloud className="w-4 h-4 text-violet-500" />
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {storageMode === 'firebase' ? 'Active' : 'Cloud'}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Firebase Cloud
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Persistent Firebase Storage uploads with Firestore real-time metadata sync.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onChangeStorageMode('local')}
            className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
              storageMode === 'local'
                ? 'border-violet-500 bg-violet-500/10'
                : 'border-slate-200 dark:border-[#242836] hover:border-slate-300 dark:hover:border-[#32384D]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <Server className="w-4 h-4 text-sky-500" />
              <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                {storageMode === 'local' ? 'Active' : 'Local'}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Local Studio Server
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Development mode backed by Express validation and server filesystem storage.
            </p>
          </button>
        </div>
      </section>

      {/* Firebase Configuration & Auth Status */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-violet-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Firebase Project & Authentication
            </h2>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-[#242836] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out ({user.email})
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={!isFirebaseConfigured}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign in with Google
            </button>
          )}
        </div>

        <dl className="divide-y divide-slate-100 dark:divide-[#1D212F] text-sm">
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Project ID</dt>
            <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
              {firebaseConfig.projectId || 'Not configured'}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Storage Bucket</dt>
            <dd className="font-mono-tabular text-slate-900 dark:text-slate-100">
              {firebaseConfig.storageBucket || 'Not configured'}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Firestore Connection</dt>
            <dd className="font-mono-tabular text-slate-900 dark:text-slate-100 capitalize">
              {firestoreStatus}
            </dd>
          </div>
          <div className="py-2.5 flex items-center justify-between gap-4">
            <dt className="text-slate-500 dark:text-slate-400">Upload Security</dt>
            <dd className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
              <ShieldCheck className="w-4 h-4" />
              Server MIME + magic-byte verification active
            </dd>
          </div>
        </dl>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Firestore rules (<code className="font-mono-tabular">firestore.rules</code>) are deployed to the provisioned database. To enable cloud uploads to Firebase Storage in production, ensure Firebase Storage is initialized in your Firebase Console and deploy <code className="font-mono-tabular">storage.rules</code>.
        </p>
      </section>

      {/* Appearance */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Interface Appearance
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Switch between dark studio graphite and light mode.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border border-slate-200 dark:border-[#242836] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-4 h-4" />
              Switch to Light
            </>
          ) : (
            <>
              <Moon className="w-4 h-4" />
              Switch to Dark
            </>
          )}
        </button>
      </section>
    </div>
  );
}
