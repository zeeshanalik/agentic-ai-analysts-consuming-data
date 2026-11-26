import { CarTaxiFront, Moon, QrCode, Sun } from 'lucide-react';

import { ZoneSearch, type SearchableZone } from '@/components/city/ZoneSearch';
import { tabs, type Tab } from '@/components/tabs';
import { Avatar } from '@/components/ui';
import { useTheme } from '@/hooks/theme.context';
import { monthLabel } from '@/lib/format';
import { cn } from '@/lib/utils';


export function Header({
  tab,
  onTab,
  months,
  month,
  onMonth,
  boroughs,
  borough,
  onBorough,
  userName,
  userEmail,
  actionCount,
  zones,
  onPickZone,
  onInvite,
}: {
  tab: Tab;
  onTab: (tab: Tab) => void;
  months: string[];
  month: string;
  onMonth: (month: string) => void;
  boroughs: string[];
  borough: string;
  onBorough: (borough: string) => void;
  userName: string;
  userEmail: string;
  actionCount: number;
  zones: readonly SearchableZone[];
  onPickZone: (zoneId: number) => void;
  onInvite: () => void;
}) {
  const { isDark, toggleTheme } = useTheme();
  return (
    <header className="relative z-30 flex h-header shrink-0 items-center gap-600 border-b border-border bg-background/85 px-600 backdrop-blur">
      <div className="flex min-w-0 items-center gap-300">
        <span className="flex size-1000 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <CarTaxiFront className="icon-size-300" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="truncate font-heading text-450 font-semibold leading-tight tracking-tight">Taxi Zone Action Center</h1>
          <p className="mt-50 inline-flex items-center gap-150 rounded-full border border-positive/30 bg-positive/10 px-200 py-50 text-100 font-semibold text-foreground">
            <span className="live-dot" aria-hidden="true" />
            Live from NYC Taxi Analytics
          </p>
        </div>
      </div>

      <nav aria-label="Views" className="flex items-center gap-100 rounded-xl border border-border bg-card p-100">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => onTab(item.id)}
            className={cn(
              'inline-flex h-800 cursor-pointer items-center gap-200 rounded-lg px-400 text-300 font-medium transition-colors',
              tab === item.id ? 'bg-elevated text-foreground shadow-[inset_0_0_0_1px_var(--color-border)]' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {item.label}
            {item.id === 'board' ? (
              <span className={cn('num rounded-full px-150 text-200', tab === item.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground')}>
                {actionCount}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-300">
        <ZoneSearch zones={zones} onPick={onPickZone} className="w-52" />
        <label className="sr-only" htmlFor="month-select">
          Month
        </label>
        <select
          id="month-select"
          className="field w-auto min-w-44 font-medium"
          value={month}
          onChange={(event) => onMonth(event.target.value)}
          disabled={months.length === 0}
        >
          {(months.length ? months : [month]).map((value) => (
            <option key={value} value={value}>
              {monthLabel(value)}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="borough-select">
          Borough
        </label>
        <select
          id="borough-select"
          className="field w-auto min-w-40 font-medium"
          value={borough}
          onChange={(event) => onBorough(event.target.value)}
        >
          <option value="All">All boroughs</option>
          {boroughs.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onInvite}
          aria-label="Invite the room"
          title="Invite the room: show the join QR code"
          className="inline-flex size-1000 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
        >
          <QrCode className="icon-size-200" />
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDark ? 'Light theme' : 'Dark theme'}
          className="inline-flex size-1000 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
        >
          {isDark ? <Sun className="icon-size-200" /> : <Moon className="icon-size-200" />}
        </button>
        <Avatar name={userName} title={userEmail} className="size-1000 bg-primary/15 text-highlight" />
      </div>
    </header>
  );
}
