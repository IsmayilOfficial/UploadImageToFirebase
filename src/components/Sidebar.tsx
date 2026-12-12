import type { User } from 'firebase/auth';
import {
  Clock,
  FolderHeart,
  HardDrive,
  Images,
  LayoutDashboard,
  LogIn,
  LogOut,
  Settings,
  UploadCloud,
  X,
} from 'lucide-react';
import avatarStudioCreator from '../assets/images/avatar_studio_creator_1797079861182.jpg';
import { formatBytes } from '../lib/format';
import type { DashboardStats, StorageProvider, ViewSection } from '../types/image';
import { Logo } from './Logo';

interface SidebarProps {
  activeView: ViewSection;
  onNavigate: (view: ViewSection) => void;
  stats: DashboardStats;
  storageMode: StorageProvider;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: {
    library: number;
    recent: number;
    favorites: number;
  };
}

interface NavItem {
  id: ViewSection;
  label: string;
  icon: typeof LayoutDashboard;
  count?: number;
}

export function Sidebar({
  activeView,
  onNavigate,
  stats,
  storageMode,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  mobileOpen,
  onCloseMobile,
  counts,
}: SidebarProps) {
  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'upload', label: 'Upload Images', icon: UploadCloud },
    { id: 'library', label: 'My Library', icon: Images, count: counts.library },
    { id: 'recent', label: 'Recent Uploads', icon: Clock, count: counts.recent },
    { id: 'favorites', label: 'Favorites', icon: FolderHeart, count: counts.favorites },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const usageRatio =
    stats.storageQuotaBytes > 0
      ? Math.min(100, (stats.totalStorageBytes / stats.storageQuotaBytes) * 100)
      : 0;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0E1016] border-r border-slate-200 dark:border-[#1E2230]">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-[#1E2230] shrink-0">
        <Logo />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-violet-600/10 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? 'text-violet-600 dark:text-violet-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 space-y-4 border-t border-slate-200 dark:border-[#1E2230]">
        {/* Storage Usage Indicator */}
        <div className="rounded-2xl border border-slate-200 dark:border-[#202433] bg-slate-50 dark:bg-[#131620] p-3.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <HardDrive className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
              Storage Used
            </span>
            <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {usageRatio.toFixed(1)}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#222738] overflow-hidden mb-2">
            <div
              className="h-full rounded-full bg-violet-600 dark:bg-violet-500 transition-all duration-300"
              style={{ width: `${Math.max(usageRatio, stats.totalStorageBytes > 0 ? 2 : 0)}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            {formatBytes(stats.totalStorageBytes)} / {formatBytes(stats.storageQuotaBytes)}
          </p>
        </div>

        {/* User Profile Area */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={user?.photoURL || avatarStudioCreator}
              alt={user?.displayName || 'Studio profile'}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-[#242836] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                {user ? user.displayName || 'Cloud Creator' : 'Local Studio'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user
                  ? user.email || 'Firebase Cloud'
                  : storageMode === 'firebase'
                  ? 'Sign in for cloud'
                  : 'Express Server'}
              </p>
            </div>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              title="Sign in with Google"
              aria-label="Sign in with Google"
              className="p-2 rounded-xl text-violet-600 dark:text-violet-400 hover:bg-violet-500/10 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[260px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
