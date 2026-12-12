import { CheckCircle2, Clock, HardDrive, Images } from 'lucide-react';
import { formatBytes } from '../../lib/format';
import type { DashboardStats } from '../../types/image';

interface StatsGridProps {
  stats: DashboardStats;
  loading?: boolean;
}

export function StatsGrid({ stats, loading = false }: StatsGridProps) {
  const cards = [
    {
      label: 'Total Images',
      value: stats.totalImages.toLocaleString(),
      detail: 'Assets stored in active library',
      icon: Images,
      accent: 'text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Total Storage Used',
      value: formatBytes(stats.totalStorageBytes),
      detail: `Of ${formatBytes(stats.storageQuotaBytes)} quota`,
      icon: HardDrive,
      accent: 'text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Recent Uploads',
      value: stats.recentUploadsCount.toLocaleString(),
      detail: 'Added in the last 24 hours',
      icon: Clock,
      accent: 'text-violet-600 dark:text-violet-400',
    },
    {
      label: 'Successful Uploads',
      value: stats.successfulUploadsCount.toLocaleString(),
      detail: 'Verified & persisted assets',
      icon: CheckCircle2,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
  ];

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-5"
          >
            <div className="h-4 w-24 rounded bg-slate-200 dark:bg-[#1C202E] mb-4" />
            <div className="h-7 w-20 rounded bg-slate-200 dark:bg-[#1C202E] mb-2" />
            <div className="h-3.5 w-36 rounded bg-slate-100 dark:bg-[#171B26]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-2xl border border-slate-200 dark:border-[#222634] bg-white dark:bg-[#11131A] p-5 transition-colors"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.label}
              </span>
              <Icon className={`w-4 h-4 shrink-0 ${card.accent}`} />
            </div>
            <p className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white font-mono-tabular">
              {card.value}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {card.detail}
            </p>
          </div>
        );
      })}
    </div>
  );
}
