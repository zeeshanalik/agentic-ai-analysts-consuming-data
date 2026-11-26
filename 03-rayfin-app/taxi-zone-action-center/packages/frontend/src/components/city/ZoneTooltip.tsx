import { Plane } from 'lucide-react';

import type { HoverPoint } from '@/components/city/ZoneMap';
import { count, dayLabel, money, money2, multiplier, percent, signedMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ZoneMonth } from '@/queries';

export interface TooltipZone {
  zoneId: number;
  zone: string;
  borough: string;
  isAirport: boolean;
  row?: ZoneMonth;
  target?: number;
  monthName: string;
  heat?: { day: string; trips: number; heat: number; eligible: boolean };
}

const WIDTH = 272;

export function ZoneTooltip({ data, point }: { data: TooltipZone; point: HoverPoint }) {
  const left = point.x + 18 + WIDTH > point.width ? point.x - WIDTH - 18 : point.x + 18;
  const top = Math.min(Math.max(12, point.y - 40), point.height - 270);
  const gap = data.target !== undefined ? (data.row?.revenue ?? 0) - data.target : undefined;
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 rounded-xl border border-border bg-popover/95 p-400 text-popover-foreground shadow-[0_16px_40px_rgb(0_0_0/0.35)] backdrop-blur"
      style={{ left, top, width: WIDTH }}
    >
      <div className="flex items-start justify-between gap-200">
        <div className="min-w-0">
          <p className="font-heading text-400 font-semibold leading-tight">{data.zone}</p>
          <p className="text-200 text-muted-foreground">
            {data.borough} · {data.monthName}
          </p>
        </div>
        {data.isAirport ? <Plane className="icon-size-200 shrink-0 text-highlight" aria-label="Airport" /> : null}
      </div>

      {data.heat ? (
        <div className="mt-300 rounded-lg bg-primary/12 px-300 py-200 text-250">
          <span className="font-semibold text-highlight">{dayLabel(data.heat.day)}</span>{' '}
          {data.heat.eligible ? (
            <>
              <span className="num">{count(data.heat.trips)}</span> trips,{' '}
              <span className="num font-semibold">{multiplier(data.heat.heat)}</span> a usual day
            </>
          ) : (
            <span className="text-muted-foreground">too few trips to rank</span>
          )}
        </div>
      ) : null}

      {data.row ? (
        <dl className="mt-300 grid grid-cols-2 gap-x-300 gap-y-200 text-250">
          <Metric label="Revenue per hour" value={money2(data.row.revenuePerHour)} />
          <Metric label="Revenue" value={money(data.row.revenue)} />
          <Metric label="Trips" value={count(data.row.trips)} />
          <Metric label="Tip %" value={percent(data.row.tipPct)} />
        </dl>
      ) : (
        <p className="mt-300 text-250 text-muted-foreground">No trips started here this month.</p>
      )}

      {data.target !== undefined && gap !== undefined ? (
        <div className="mt-300 flex items-center justify-between border-t border-border pt-300 text-250">
          <span className="text-muted-foreground">
            Target <span className="num text-foreground">{money(data.target)}</span>
          </span>
          <span className={cn('num font-semibold', gap < 0 ? 'text-negative' : 'text-positive')}>{signedMoney(gap)}</span>
        </div>
      ) : null}
      <p className="mt-300 text-200 text-muted-foreground">Click to open the zone</p>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-200 text-muted-foreground">{label}</dt>
      <dd className="num truncate text-300 font-semibold">{value}</dd>
    </div>
  );
}
