import { Pause, Play, X } from 'lucide-react';
import type { CSSProperties } from 'react';

import { Segmented } from '@/components/ui';
import { HEAT_STOP_POSITIONS, heatPosition, rampColor } from '@/lib/color';
import { dayLabel, monthLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

export type Speed = '1' | '2' | '4';

const speedOptions = [
  { value: '1' as const, label: '1x', title: 'Normal speed' },
  { value: '2' as const, label: '2x', title: 'Double speed' },
  { value: '4' as const, label: '4x', title: 'Four times speed' },
];

export function TimeLapseBar({
  days,
  dayIndex,
  playing,
  loading,
  active,
  speed,
  peaks,
  ramp,
  error,
  onPlay,
  onPause,
  onSeek,
  onSpeed,
  onExit,
}: {
  days: readonly string[];
  dayIndex: number;
  playing: boolean;
  loading: boolean;
  active: boolean;
  speed: Speed;
  peaks: readonly number[] | null;
  ramp: readonly string[];
  error: string | null;
  onPlay: () => void;
  onPause: () => void;
  onSeek: (day: number) => void;
  onSpeed: (speed: Speed) => void;
  onExit: () => void;
}) {
  const last = days.length - 1;
  const progress = last > 0 ? (dayIndex / last) * 100 : 0;
  const monthStarts = days
    .map((day, index) => ({ day, index }))
    .filter(({ day }) => day.endsWith('-01'));

  return (
    <div className="flex shrink-0 items-center gap-500 border-t border-border bg-card px-500 py-300">
      <button
        type="button"
        onClick={playing ? onPause : onPlay}
        disabled={loading}
        aria-label={playing ? 'Pause time-lapse' : 'Play time-lapse'}
        className={cn(
          'inline-flex size-1200 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_6px_color-mix(in_srgb,var(--color-primary)_18%,transparent)] transition hover:brightness-110 disabled:cursor-wait',
          loading && 'zone-pulse'
        )}
      >
        {playing ? (
          <Pause className="icon-size-300" aria-hidden="true" fill="currentColor" />
        ) : (
          <Play className="icon-size-300 translate-x-50" aria-hidden="true" fill="currentColor" />
        )}
      </button>

      <div className="w-44 shrink-0">
        <p className="eyebrow">{active ? 'Demand heat' : 'Time-lapse'}</p>
        <p className="num font-heading text-450 font-semibold leading-tight" aria-live="off">
          {active ? dayLabel(days[dayIndex] ?? '', true) : '1 Jul to 30 Sep'}
        </p>
        <p className="text-200 text-muted-foreground">
          {loading ? 'Loading 92 days of trips' : error ? 'Could not load the days' : active ? `Day ${dayIndex + 1} of ${days.length}` : 'Replay the quarter day by day'}
        </p>
      </div>

      <div className="relative min-w-0 flex-1">
        <div className="flex h-500 items-end gap-px" aria-hidden="true">
          {days.map((day, index) => {
            const t = peaks ? heatPosition(peaks[index] ?? 0) : 0;
            return (
              <span
                key={day}
                className={cn('flex-1 rounded-t-sm transition-colors', !peaks && (loading ? 'skeleton rounded-b-none' : 'bg-border/60'))}
                style={{
                  height: peaks ? `${18 + t * 82}%` : loading ? `${30 + ((index * 37) % 50)}%` : '18%',
                  background: peaks ? rampColor(ramp, Math.max(0.12, t), HEAT_STOP_POSITIONS) : undefined,
                  opacity: active && index === dayIndex ? 1 : peaks ? 0.85 : 1,
                  outline: active && index === dayIndex ? '1px solid var(--color-foreground)' : undefined,
                }}
              />
            );
          })}
        </div>
        <input
          type="range"
          className="range -mt-100 block"
          min={0}
          max={last}
          step={1}
          value={dayIndex}
          aria-label="Day of the time-lapse"
          aria-valuetext={dayLabel(days[dayIndex] ?? '', true)}
          onChange={(event) => onSeek(Number(event.target.value))}
          style={{ '--progress': `${progress}%` } as CSSProperties}
        />
        <div className="relative h-300 text-200 text-muted-foreground" aria-hidden="true">
          {monthStarts.map(({ day, index }) => (
            <span key={day} className="absolute top-0" style={{ left: `${(index / last) * 100}%` }}>
              {monthLabel(day.slice(0, 7), 'short')}
            </span>
          ))}
        </div>
      </div>

      <Segmented label="Time-lapse speed" options={speedOptions} value={speed} onChange={onSpeed} size="sm" />

      <button
        type="button"
        onClick={onExit}
        disabled={!active}
        aria-label="Back to the month view"
        title="Back to the month view"
        className={cn(
          'inline-flex size-800 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:text-foreground',
          !active && 'invisible'
        )}
      >
        <X className="icon-size-200" />
      </button>
    </div>
  );
}
