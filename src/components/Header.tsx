import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Menu,
  Moon,
  Search,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { formatDate } from '../lib/format';
import type { AppNotification, StorageProvider, ViewSection } from '../types/image';

interface HeaderProps {
  activeView: ViewSection;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onUploadClick: () => void;
  onOpenMobileMenu: () => void;
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onClearNotifications: () => void;
  storageMode: StorageProvider;
  userEmail?: string | null;
}

const VIEW_TITLES: Record<ViewSection, string> = {
  overview: 'Studio Overview',
  upload: 'Upload Workspace',
  library: 'My Library',
  recent: 'Recent Uploads',
  favorites: 'Favorites',
  tags: 'Tag Manager',
  settings: 'Studio Settings',
};

export function Header({
  activeView,
  searchQuery,
  onSearchChange,
  theme,
  onToggleTheme,
  onUploadClick,
  onOpenMobileMenu,
  notifications,
  onMarkAllRead,
  onClearNotifications,
  storageMode,
  userEmail,
}: HeaderProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!notifOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [notifOpen]);

  return (
    <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-[#1E2230] bg-white/95 dark:bg-[#090A0F]/95 backdrop-blur-xs sticky top-0 z-30 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-[#222634] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="min-w-0">
          <h1 className="text-[15px] sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
            {VIEW_TITLES[activeView]}
          </h1>
          <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 truncate">
            {storageMode === 'firebase'
              ? `Firebase Cloud · ${userEmail || 'Signed in'}`
              : 'Local Studio Server · Express validation & storage'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Search Input */}
        <div className="relative hidden md:block w-56 lg:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by filename..."
            aria-label="Search images by filename"
            className="w-full pl-9 pr-8 py-2 rounded-xl text-sm bg-slate-100 dark:bg-[#131620] border border-slate-200 dark:border-[#222634] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-violet-500 transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Notifications Popover */}
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((prev) => !prev);
              if (!notifOpen && unreadCount > 0) {
                onMarkAllRead();
              }
            }}
            aria-label="Toggle notifications"
            className="relative p-2 sm:p-2.5 rounded-xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-[#2E3448] transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-600 text-white text-[10px] font-mono-tabular flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-[#242836] bg-white dark:bg-[#11131A] shadow-xl overflow-hidden z-40">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#202433] flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Activity Log
                </span>
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearNotifications}
                    className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1C202E]">
                {notifications.length === 0 ? (
                  <p className="p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                    No upload events recorded yet.
                  </p>
                ) : (
                  notifications.map((notif) => (
                    <div key={notif.id} className="px-4 py-3 text-left">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {notif.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                        {notif.detail}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 font-mono-tabular">
                        {formatDate(notif.timestamp)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          className="p-2 sm:p-2.5 rounded-xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-[#2E3448] transition-colors cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Primary Upload CTA */}
        <button
          type="button"
          onClick={onUploadClick}
          className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-sm font-medium bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Upload className="w-4 h-4 shrink-0" />
          <span>Upload</span>
        </button>
      </div>
    </header>
  );
}
