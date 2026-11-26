import { MIN_DAILY_AVERAGE, type HeatModel } from '@/lib/heat';
import { HEAT_CEILING, HEAT_FLOOR, HEAT_STOP_POSITIONS, heatPosition, quantiles, rampColor, rankScale } from '@/lib/color';
import { count, money, money2, moneyCompact, multiplier, signedMoneyCompact } from '@/lib/format';
import type { ZoneMonth } from '@/queries';

export type MapMetric = 'revenuePerHour' | 'revenue' | 'trips' | 'gap';

export const metricLabels: Record<MapMetric, string> = {
  revenuePerHour: 'Revenue per hour',
  revenue: 'Revenue',
  trips: 'Trips',
  gap: 'Gap to target',
};

/**
 * Zones with fewer trips in the month are shown grey instead of ranked. Revenue per
 * hour needs real volume (about 10 trips a day) or a handful of long trips dominates.
 */
export const MIN_TRIPS: Record<Exclude<MapMetric, 'gap'>, number> = {
  revenuePerHour: 300,
  revenue: 30,
  trips: 30,
};

/** Bends the rank so most of the city stays dark and the top quartile glows. */
const GAMMA = 1.7;

export interface MapPalette {
  ramp: [string, string, string, string];
  empty: string;
  negative: string;
  positive: string;
}

export interface Legend {
  kind: 'sequential' | 'diverging' | 'heat';
  stops: string[];
  positions?: readonly number[];
  labels: [string, string, string];
  note: string;
}

export interface Paint {
  fills: Map<number, string>;
  glow: Map<number, number>;
  legend: Legend;
}

const metricValue: Record<Exclude<MapMetric, 'gap'>, (row: ZoneMonth) => number> = {
  revenuePerHour: (row) => row.revenuePerHour,
  revenue: (row) => row.revenue,
  trips: (row) => row.trips,
};

const metricFormat: Record<Exclude<MapMetric, 'gap'>, (value: number) => string> = {
  revenuePerHour: (value) => money2(value).replace(/\.\d+$/, ''),
  revenue: moneyCompact,
  trips: (value) => (value >= 10_000 ? `${Math.round(value / 1000)}K` : count(value)),
};

/** Colours every zone by the selected metric for one month. */
export function paintMetric(
  metric: MapMetric,
  rows: ReadonlyMap<number, ZoneMonth> | undefined,
  targets: ReadonlyMap<number, number>,
  palette: MapPalette,
  drawable: (zoneId: number) => boolean = () => true
): Paint {
  const fills = new Map<number, string>();
  const glow = new Map<number, number>();

  if (metric === 'gap') {
    const gaps = new Map<number, number>();
    for (const [zoneId, target] of targets) if (drawable(zoneId)) gaps.set(zoneId, (rows?.get(zoneId)?.revenue ?? 0) - target);
    const maxAbs = Math.max(1, ...[...gaps.values()].map(Math.abs));
    for (const [zoneId, gap] of gaps) {
      fills.set(zoneId, rampColor([palette.negative, palette.ramp[0], palette.positive], 0.5 + gap / (2 * maxAbs)));
      glow.set(zoneId, Math.min(1, Math.abs(gap) / maxAbs) * 0.6);
    }
    return {
      fills,
      glow,
      legend: {
        kind: 'diverging',
        stops: [palette.negative, palette.ramp[0], palette.positive],
        labels: gaps.size ? [`-${moneyCompact(maxAbs)}`, 'On target', `+${moneyCompact(maxAbs)}`] : ['Below', 'On target', 'Above'],
        note: gaps.size ? `${gaps.size} ${gaps.size === 1 ? 'zone has' : 'zones have'} a target this month` : 'No targets for this month yet',
      },
    };
  }

  const value = metricValue[metric];
  const eligible = [...(rows?.values() ?? [])].filter(
    (row) => row.trips >= MIN_TRIPS[metric] && Number.isFinite(value(row)) && drawable(row.zoneId)
  );
  const values = eligible.map(value);
  const rank = rankScale(values);
  for (const row of eligible) {
    const t = Math.pow(rank(value(row)), GAMMA);
    fills.set(row.zoneId, rampColor(palette.ramp, t));
    if (t > 0.72) glow.set(row.zoneId, (t - 0.72) / 0.28);
  }
  const [low, mid, high] = quantiles(values, [0, Math.pow(0.5, 1 / GAMMA), 1]);
  const format = metricFormat[metric];
  return {
    fills,
    glow,
    legend: {
      kind: 'sequential',
      stops: [...palette.ramp],
      labels: values.length ? [format(low), format(mid), format(high)] : ['--', '--', '--'],
      note: `Zones ranked low to high. Grey: under ${count(MIN_TRIPS[metric])} trips this month.`,
    },
  };
}

/** The top zones for the current metric, for the numbered map markers. */
export function topZones(metric: MapMetric, rows: ReadonlyMap<number, ZoneMonth> | undefined, include: (zoneId: number) => boolean, size = 3) {
  if (metric === 'gap' || !rows) return [];
  const value = metricValue[metric];
  return [...rows.values()]
    .filter((row) => row.trips >= MIN_TRIPS[metric] && Number.isFinite(value(row)) && include(row.zoneId))
    .sort((a, b) => value(b) - value(a))
    .slice(0, size);
}

/** Colours every zone by its demand heat on one day of the time-lapse. */
export function paintHeat(model: HeatModel, dayIndex: number, palette: MapPalette): Paint {
  const fills = new Map<number, string>();
  const glow = new Map<number, number>();
  for (const zone of model.zones.values()) {
    if (!zone.eligible) continue;
    const t = heatPosition(zone.heat[dayIndex] ?? 0);
    fills.set(zone.zoneId, rampColor(palette.ramp, t, HEAT_STOP_POSITIONS));
    if (t > 0.4) glow.set(zone.zoneId, Math.min(1, (t - 0.4) / 0.45));
  }
  return {
    fills,
    glow,
    legend: {
      kind: 'heat',
      stops: [...palette.ramp],
      positions: HEAT_STOP_POSITIONS,
      labels: [`${multiplier(HEAT_FLOOR)} or less`, multiplier(2), `${multiplier(HEAT_CEILING)}+`],
      note: `Trips that day vs the zone's average day. Grey: under ${MIN_DAILY_AVERAGE} trips a day.`,
    },
  };
}

export function formatMetric(metric: MapMetric, row: ZoneMonth | undefined, target?: number) {
  if (metric === 'gap') return target === undefined ? 'No target' : signedMoneyCompact((row?.revenue ?? 0) - target);
  if (!row) return '--';
  if (metric === 'revenuePerHour') return money2(row.revenuePerHour);
  if (metric === 'revenue') return money(row.revenue);
  return count(row.trips);
}
