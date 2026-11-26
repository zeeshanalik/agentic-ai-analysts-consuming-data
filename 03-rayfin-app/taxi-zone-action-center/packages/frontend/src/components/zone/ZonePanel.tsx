import { motion, useReducedMotion } from 'framer-motion';
import { CalendarClock, ListChecks, Plane, X } from 'lucide-react';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';

import { actionIcons, priorityStyles, statusStyles } from '@/components/action-meta';
import { useActionCenter } from '@/components/app-context';
import { ActionForm } from '@/components/zone/ActionForm';
import { TargetForm } from '@/components/zone/TargetForm';
import { DailySparkline, HourHeatmap } from '@/components/zone/ZoneCharts';
import { Avatar, EmptyState, ErrorNote, Skeleton } from '@/components/ui';
import { useChartPalette } from '@/hooks/use-chart-palette';
import { cachedHeatModel, QUARTER_END, QUARTER_START } from '@/hooks/use-heat-model';
import { useSemanticModelQuery } from '@/hooks/use-semantic-model-query';
import { daysBetween } from '@/lib/heat';
import { count, isoDay, money, money2, monthLabel, percent, shortDate, signedPercent, signedPoints } from '@/lib/format';
import { cn } from '@/lib/utils';
import { zoneGeometry } from '@/lib/zone-geo';
import { parseZoneDays, parseZoneHours, zoneDaysQuery, zoneHoursQuery, type DayTrips, type HourCell } from '@/queries';

const idle = { connection: '', query: '' };

// Per-zone results for the session: reopening a zone is instant and costs the capacity nothing.
const hourCache = new Map<string, HourCell[]>();
const dayCache = new Map<number, DayTrips[]>();

const clockHour = (hour: number) => `${hour % 12 === 0 ? 12 : hour % 12}${hour < 12 ? 'am' : 'pm'}`;

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-border px-600 py-500">
      <div className="mb-300 flex items-baseline justify-between gap-300">
        <h3 className="font-heading text-400 font-semibold">{title}</h3>
        {aside ? <span className="text-200 text-muted-foreground">{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Compare({ label, value, delta, deltaText, borough }: { label: string; value: string; delta: number | null; deltaText: string; borough: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-elevated px-400 py-300">
      <p className="eyebrow">{label}</p>
      <p className="num mt-100 truncate font-heading text-hero-700 leading-hero-700 font-semibold tracking-tight">{value}</p>
      <p className="mt-100 truncate text-200 text-muted-foreground">
        {delta === null || !Number.isFinite(delta) ? (
          'No borough comparison'
        ) : (
          <>
            <span className={cn('num font-semibold', delta > 0 ? 'text-positive' : delta < 0 ? 'text-negative' : 'text-foreground')}>{deltaText}</span>{' '}
            vs {borough} avg
          </>
        )}
      </p>
    </div>
  );
}

export function ZonePanel({ zoneId, onClose }: { zoneId: number; onClose: () => void }) {
  const { model, live, month } = useActionCenter();
  const reduced = useReducedMotion();
  const palette = useChartPalette();
  const panel = useRef<HTMLElement>(null);
  const shape = zoneGeometry().byId.get(zoneId);
  const info = model.zoneInfo.get(zoneId);
  const zone = info?.zone ?? shape?.zone ?? `Zone ${zoneId}`;
  const borough = info?.borough ?? shape?.borough ?? 'Unknown';
  const row = model.zones.get(month)?.get(zoneId);
  const area = model.areas.get(month)?.get(borough);
  const zonesInBorough = [...(model.zones.get(month)?.values() ?? [])].filter((item) => item.borough === borough && item.trips > 0).length;
  const avgRevenue = area && zonesInBorough ? area.revenue / zonesInBorough : undefined;
  const avgTrips = area && zonesInBorough ? area.trips / zonesInBorough : undefined;
  const ratio = (value: number | undefined, base: number | undefined) =>
    value !== undefined && base !== undefined && Number.isFinite(value) && Number.isFinite(base) && base !== 0 ? value / base - 1 : null;

  const heatCache = cachedHeatModel();
  const cachedDays = useMemo<DayTrips[] | null>(() => {
    if (!heatCache) return dayCache.get(zoneId) ?? null;
    const series = heatCache.zones.get(zoneId);
    return heatCache.days.map((day, index) => ({ day, trips: series?.trips[index] ?? 0 }));
  }, [heatCache, zoneId]);
  const hoursKey = `${zoneId}|${month}`;
  const cachedHours = hourCache.get(hoursKey) ?? null;
  const daysQuery = useMemo(() => (cachedDays ? idle : zoneDaysQuery(zoneId)), [cachedDays, zoneId]);
  const daysResult = useSemanticModelQuery(daysQuery);
  const hoursQuery = useMemo(() => (cachedHours ? idle : zoneHoursQuery(zoneId, month)), [cachedHours, zoneId, month]);
  const hoursResult = useSemanticModelQuery(hoursQuery);

  const days = useMemo<DayTrips[] | null>(() => {
    if (cachedDays) return cachedDays;
    if (daysResult.data?.status !== 'success') return null;
    const byDay = new Map(parseZoneDays(daysResult.data.table).map((item) => [item.day, item.trips]));
    return daysBetween(QUARTER_START, QUARTER_END).map((day) => ({ day, trips: byDay.get(day) ?? 0 }));
  }, [cachedDays, daysResult.data]);
  const hours = useMemo(
    () => cachedHours ?? (hoursResult.data?.status === 'success' ? parseZoneHours(hoursResult.data.table) : null),
    [cachedHours, hoursResult.data]
  );

  useEffect(() => {
    if (days && !dayCache.has(zoneId)) dayCache.set(zoneId, days);
    if (hours && !hourCache.has(hoursKey)) hourCache.set(hoursKey, hours);
  }, [days, hours, zoneId, hoursKey]);
  const daysError = daysResult.error?.message || (daysResult.data?.status === 'error' ? daysResult.data.error.message : null);
  const hoursError = hoursResult.error?.message || (hoursResult.data?.status === 'error' ? hoursResult.data.error.message : null);

  const zoneActions = live.actions.filter((action) =>
    action.zone_id ? action.zone_id === zoneId : action.zone === zone && action.borough === borough
  );

  useEffect(() => {
    if (!panel.current) return;
    panel.current.focus({ preventScroll: true });
    panel.current.scrollTop = 0;
  }, [zoneId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const peakHour = hours?.reduce((best, cell) => (cell.trips > (best?.trips ?? -1) ? cell : best), hours[0]);

  return (
    <motion.aside
      ref={panel}
      tabIndex={-1}
      key="zone-panel"
      aria-label={`Zone details: ${zone}`}
      initial={reduced ? { opacity: 0 } : { x: '100%' }}
      animate={reduced ? { opacity: 1 } : { x: 0 }}
      exit={reduced ? { opacity: 0 } : { x: '100%' }}
      transition={{ type: 'tween', duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      className="scroll-thin fixed top-header right-0 bottom-0 z-40 w-panel max-w-full overflow-y-auto border-l border-border bg-card outline-none"
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-400 border-b border-border bg-card/95 px-600 pt-500 pb-400 backdrop-blur">
        <div className="min-w-0">
          <p className="flex items-center gap-200 text-250 text-muted-foreground">
            <span>{borough}</span>
            <span aria-hidden="true">·</span>
            <span>{monthLabel(month)}</span>
            {info?.isAirport ? (
              <span className="inline-flex items-center gap-100 rounded-full bg-primary/16 px-200 py-50 text-200 font-semibold text-highlight">
                <Plane className="icon-size-150" aria-hidden="true" />
                Airport
              </span>
            ) : null}
          </p>
          <h2 className="mt-100 font-heading text-hero-800 leading-hero-800 font-semibold tracking-tight">{zone}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close zone details"
          className="inline-flex size-1000 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground"
        >
          <X className="icon-size-200" />
        </button>
      </header>

      <div className="grid grid-cols-2 gap-300 px-600 py-500">
        <Compare
          label="Revenue"
          value={money(row?.revenue ?? 0)}
          delta={ratio(row?.revenue, avgRevenue)}
          deltaText={signedPercent(ratio(row?.revenue, avgRevenue))}
          borough={borough}
        />
        <Compare
          label="Trips"
          value={count(row?.trips ?? 0)}
          delta={ratio(row?.trips, avgTrips)}
          deltaText={signedPercent(ratio(row?.trips, avgTrips))}
          borough={borough}
        />
        <Compare
          label="Revenue per hour"
          value={money2(row?.revenuePerHour)}
          delta={ratio(row?.revenuePerHour, area?.revenuePerHour)}
          deltaText={signedPercent(ratio(row?.revenuePerHour, area?.revenuePerHour))}
          borough={borough}
        />
        <Compare
          label="Tip %"
          value={percent(row?.tipPct)}
          delta={row && area ? row.tipPct - area.tipPct : null}
          deltaText={signedPoints(row && area ? row.tipPct - area.tipPct : null)}
          borough={borough}
        />
      </div>

      <Section title="Daily trips" aside={`July to September, ${monthLabel(month, 'name')} highlighted`}>
        {daysError ? (
          <ErrorNote onRetry={() => void daysResult.refetch()}>Could not load the daily trips: {daysError}</ErrorNote>
        ) : days ? (
          <DailySparkline days={days} month={month} palette={palette} />
        ) : (
          <Skeleton className="h-28 w-full" />
        )}
      </Section>

      <Section
        title="When demand happens"
        aside={peakHour && peakHour.trips > 0 ? `Busiest hour: ${peakHour.weekdayLabel} ${clockHour(peakHour.hour)}` : `${monthLabel(month, 'name')} by weekday and hour`}
      >
        {hoursError ? (
          <ErrorNote onRetry={() => void hoursResult.refetch()}>Could not load the hours: {hoursError}</ErrorNote>
        ) : hours ? (
          <HourHeatmap cells={hours} palette={palette} />
        ) : (
          <Skeleton className="h-44 w-full" />
        )}
      </Section>

      <Section title="Set target" aside="One revenue target per zone and month">
        <TargetForm key={zoneId} zoneId={zoneId} zone={zone} borough={borough} revenue={row?.revenue ?? 0} />
      </Section>

      <Section title="Plan an action" aside="Lands on the Action board">
        <ActionForm key={zoneId} zoneId={zoneId} zone={zone} borough={borough} />
      </Section>

      <Section title="Actions for this zone" aside={`${zoneActions.length} on the board`}>
        {zoneActions.length === 0 ? (
          <EmptyState icon={<ListChecks className="icon-size-400" />} title="No actions yet" hint="Pick a template above to plan the first one." className="py-400" />
        ) : (
          <ul className="space-y-200">
            {zoneActions.map((action) => {
              const Icon = actionIcons[action.action_type];
              return (
                <motion.li
                  layout
                  key={action.id}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-300 rounded-lg border border-border bg-elevated px-300 py-300"
                >
                  <Icon className="icon-size-200 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-300 font-medium">{action.title}</p>
                    <p className="flex items-center gap-200 text-200 text-muted-foreground">
                      <span className={cn('rounded-full px-150 font-semibold', priorityStyles[action.priority])}>{action.priority}</span>
                      <CalendarClock className="icon-size-100" aria-hidden="true" />
                      Due {shortDate(action.due_date)}
                      <span aria-hidden="true">·</span>
                      added {isoDay(action.created_at) ? shortDate(action.created_at) : ''}
                    </p>
                  </div>
                  <span className={cn('shrink-0 rounded-full px-200 py-50 text-200 font-semibold', statusStyles[action.status])}>{action.status}</span>
                  <Avatar name={action.owner} title={`Owner: ${action.owner}`} className="size-700 text-100" />
                </motion.li>
              );
            })}
          </ul>
        )}
      </Section>
    </motion.aside>
  );
}
