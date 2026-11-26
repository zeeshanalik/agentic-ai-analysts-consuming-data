import { ArrowDownRight, ArrowUpRight, Target, TrendingUp } from 'lucide-react';

import { useActionCenter } from '@/components/app-context';
import { CountUp, DeltaChip, EmptyState, Skeleton } from '@/components/ui';
import {
  count,
  money,
  money2,
  moneyCompact,
  monthLabel,
  percent,
  shiftMonth,
  signedMoney,
  signedMoneyCompact,
  signedPercent,
  signedPoints,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AreaMonth } from '@/queries';

const change = (current: number | undefined, previous: number | undefined) =>
  current !== undefined && previous !== undefined && Number.isFinite(current) && Number.isFinite(previous) && previous !== 0
    ? current / previous - 1
    : null;

function KpiTile({
  label,
  value,
  format,
  delta,
  deltaLabel,
  loading,
}: {
  label: string;
  value: number | undefined;
  format: (value: number) => string;
  delta: number | null;
  deltaLabel: string;
  loading: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-150 rounded-lg border border-border bg-elevated px-400 py-300">
      <p className="eyebrow">{label}</p>
      {loading ? (
        <Skeleton className="my-50 h-800 w-3/4" />
      ) : value === undefined || !Number.isFinite(value) ? (
        <span className="num text-hero-700 leading-hero-700 font-semibold text-muted-foreground">--</span>
      ) : (
        <CountUp value={value} format={format} className="truncate text-hero-700 leading-hero-700 font-semibold tracking-tight" />
      )}
      {loading ? <Skeleton className="h-500 w-1/2" /> : <DeltaChip value={delta} label={deltaLabel} className="self-start" />}
    </div>
  );
}

export function RightRail() {
  const { model, live, month, borough, openZone } = useActionCenter();
  const previousMonth = shiftMonth(month, -1);
  const hasPrevious = model.months.includes(previousMonth);
  const areaKey = borough === 'All' ? null : borough;
  const current: AreaMonth | undefined = model.areas.get(month)?.get(areaKey);
  const previous: AreaMonth | undefined = hasPrevious ? model.areas.get(previousMonth)?.get(areaKey) : undefined;
  const vs = `vs ${monthLabel(previousMonth, 'short')}`;
  const loading = model.status === 'loading';

  const zoneRows = [...(model.zones.get(month)?.values() ?? [])].filter((row) => borough === 'All' || row.borough === borough);
  const previousRows = model.zones.get(previousMonth);
  const movers = hasPrevious
    ? zoneRows
        .map((row) => ({ row, delta: row.revenue - (previousRows?.get(row.zoneId)?.revenue ?? 0) }))
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
        .slice(0, 5)
    : [];
  const maxMove = Math.max(1, ...movers.map((item) => Math.abs(item.delta)));

  const below = live.targets
    .filter((target) => target.month === month && (borough === 'All' || target.borough === borough))
    .map((target) => ({ target, revenue: model.zones.get(month)?.get(target.zone_id)?.revenue ?? 0 }))
    .filter((item) => item.revenue < item.target.target_revenue)
    .sort((a, b) => a.revenue - a.target.target_revenue - (b.revenue - b.target.target_revenue));

  return (
    <aside aria-label="Month summary" className="scroll-thin flex min-h-0 flex-col gap-400 overflow-y-auto pr-100">
      <section className="surface p-400" aria-labelledby="kpi-title">
        <div className="mb-300 flex items-baseline justify-between gap-300">
          <h2 id="kpi-title" className="font-heading text-400 font-semibold">
            {monthLabel(month)}
          </h2>
          <span className="text-200 text-muted-foreground">{borough === 'All' ? 'All boroughs' : borough}</span>
        </div>
        <div className="grid grid-cols-2 gap-300">
          <KpiTile
            label="Trips"
            value={current?.trips}
            loading={loading}
            format={count}
            delta={change(current?.trips, previous?.trips)}
            deltaLabel={`${signedPercent(change(current?.trips, previous?.trips))} ${vs}`}
          />
          <KpiTile
            label="Revenue"
            value={current?.revenue}
            loading={loading}
            format={moneyCompact}
            delta={change(current?.revenue, previous?.revenue)}
            deltaLabel={`${signedPercent(change(current?.revenue, previous?.revenue))} ${vs}`}
          />
          <KpiTile
            label="Avg per trip"
            value={current?.avgRevenuePerTrip}
            loading={loading}
            format={money2}
            delta={change(current?.avgRevenuePerTrip, previous?.avgRevenuePerTrip)}
            deltaLabel={`${signedPercent(change(current?.avgRevenuePerTrip, previous?.avgRevenuePerTrip))} ${vs}`}
          />
          <KpiTile
            label="Tip %"
            value={current?.tipPct}
            loading={loading}
            format={percent}
            delta={current && previous ? current.tipPct - previous.tipPct : null}
            deltaLabel={`${signedPoints(current && previous ? current.tipPct - previous.tipPct : null)} ${vs}`}
          />
        </div>
      </section>

      <section className="surface" aria-labelledby="movers-title">
        <header className="flex items-center justify-between px-400 pt-400 pb-200">
          <h2 id="movers-title" className="flex items-center gap-200 font-heading text-400 font-semibold">
            <TrendingUp className="icon-size-200 text-highlight" aria-hidden="true" />
            Biggest movers
          </h2>
          <span className="text-200 text-muted-foreground">Revenue {vs}</span>
        </header>
        {loading ? (
          <div className="space-y-300 px-400 pb-400">
            {[0, 1, 2, 3, 4].map((key) => (
              <Skeleton key={key} className="h-1000 w-full" />
            ))}
          </div>
        ) : movers.length === 0 ? (
          <EmptyState title="No earlier month to compare" hint="Pick August or September to see who moved." className="py-500" />
        ) : (
          <ol className="px-200 pb-200">
            {movers.map(({ row, delta }) => (
              <li key={row.zoneId}>
                <button
                  type="button"
                  onClick={() => openZone(row.zoneId)}
                  className="group flex w-full cursor-pointer flex-col gap-150 rounded-lg px-200 py-200 text-left transition-colors hover:bg-accent"
                >
                  <span className="flex w-full items-baseline justify-between gap-300">
                    <span className="min-w-0 truncate text-300 font-medium">
                      {row.zone}
                      <span className="ml-200 text-200 font-normal text-muted-foreground">{row.borough}</span>
                    </span>
                    <span className={cn('num flex shrink-0 items-center gap-50 text-300 font-semibold', delta >= 0 ? 'text-positive' : 'text-negative')}>
                      {delta >= 0 ? <ArrowUpRight className="icon-size-150" aria-hidden="true" /> : <ArrowDownRight className="icon-size-150" aria-hidden="true" />}
                      {signedMoneyCompact(delta)}
                    </span>
                  </span>
                  <span className="h-100 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <span
                      className={cn('block h-full rounded-full', delta >= 0 ? 'bg-positive/70' : 'bg-negative/70')}
                      style={{ width: `${Math.max(4, (Math.abs(delta) / maxMove) * 100)}%` }}
                    />
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="surface" aria-labelledby="below-title">
        <header className="flex items-center justify-between px-400 pt-400 pb-200">
          <h2 id="below-title" className="flex items-center gap-200 font-heading text-400 font-semibold">
            <Target className="icon-size-200 text-negative" aria-hidden="true" />
            Below target
          </h2>
          <span className="num rounded-full bg-muted px-200 text-200 text-muted-foreground">{below.length}</span>
        </header>
        {live.status === 'loading' ? (
          <div className="space-y-300 px-400 pb-400">
            <Skeleton className="h-1000 w-full" />
            <Skeleton className="h-1000 w-full" />
          </div>
        ) : below.length === 0 ? (
          <EmptyState
            title={`No zones below target in ${monthLabel(month, 'name')}`}
            hint="Open a zone and set a target to track it here."
            className="py-500"
          />
        ) : (
          <ul className="px-200 pb-200">
            {below.slice(0, 6).map(({ target, revenue }) => {
              const share = Math.min(1, revenue / Math.max(1, target.target_revenue));
              return (
                <li key={target.target_key}>
                  <button
                    type="button"
                    onClick={() => openZone(target.zone_id)}
                    className="flex w-full cursor-pointer flex-col gap-150 rounded-lg px-200 py-200 text-left transition-colors hover:bg-accent"
                  >
                    <span className="flex w-full items-baseline justify-between gap-300">
                      <span className="min-w-0 truncate text-300 font-medium">{target.zone}</span>
                      <span className="num shrink-0 text-300 font-semibold text-negative">{signedMoney(revenue - target.target_revenue)}</span>
                    </span>
                    <span className="flex w-full items-center gap-300 text-200 text-muted-foreground">
                      <span className="h-100 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                        <span className="block h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
                      </span>
                      <span className="num shrink-0">
                        {moneyCompact(revenue)} of {money(target.target_revenue)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {below.length > 6 ? <li className="px-200 pb-200 text-200 text-muted-foreground">and {below.length - 6} more in the Zones table</li> : null}
          </ul>
        )}
      </section>
    </aside>
  );
}
