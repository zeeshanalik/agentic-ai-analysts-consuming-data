export interface DailyTrips {
  zoneId: number;
  /** Calendar day, YYYY-MM-DD. */
  day: string;
  trips: number;
}

export interface ZoneHeat {
  zoneId: number;
  /** Average trips per day over the whole period, counting days without trips. */
  average: number;
  trips: number[];
  heat: number[];
  /** Busy enough for its heat to mean something (see MIN_DAILY_AVERAGE). */
  eligible: boolean;
}

export interface HeatLeader {
  zoneId: number;
  heat: number;
  trips: number;
}

export interface HeatModel {
  days: string[];
  zones: Map<number, ZoneHeat>;
  /** The highest heat among eligible zones on each day. */
  peaks: number[];
  top(dayIndex: number, size?: number): HeatLeader[];
}

/**
 * Zones averaging fewer trips a day are not ranked: one extra trip on a quiet zone
 * would otherwise read as a "3x" spike.
 */
export const MIN_DAILY_AVERAGE = 25;

/** Inclusive list of calendar days between two YYYY-MM-DD dates. */
export function daysBetween(start: string, end: string) {
  const days: string[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (cursor <= last) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

/** A zone's trips on one day divided by its own average day. */
export function demandHeat(trips: number, average: number) {
  return average > 0 ? trips / average : 0;
}

export function buildHeatModel(
  rows: readonly DailyTrips[],
  days: readonly string[],
  minAverage = MIN_DAILY_AVERAGE,
  include: (zoneId: number) => boolean = () => true
): HeatModel {
  const index = new Map(days.map((day, position) => [day, position]));
  const tripsByZone = new Map<number, number[]>();
  for (const row of rows) {
    const position = index.get(row.day);
    if (position === undefined) continue;
    let series = tripsByZone.get(row.zoneId);
    if (!series) {
      series = new Array<number>(days.length).fill(0);
      tripsByZone.set(row.zoneId, series);
    }
    series[position] += row.trips;
  }

  const zones = new Map<number, ZoneHeat>();
  for (const [zoneId, trips] of tripsByZone) {
    const average = days.length ? trips.reduce((sum, value) => sum + value, 0) / days.length : 0;
    zones.set(zoneId, {
      zoneId,
      average,
      trips,
      heat: trips.map((value) => demandHeat(value, average)),
      eligible: average >= minAverage && include(zoneId),
    });
  }

  const eligible = [...zones.values()].filter((zone) => zone.eligible);
  const peaks = days.map((_, position) => eligible.reduce((max, zone) => Math.max(max, zone.heat[position]), 0));

  return {
    days: [...days],
    zones,
    peaks,
    top(dayIndex, size = 3) {
      return eligible
        .map((zone) => ({ zoneId: zone.zoneId, heat: zone.heat[dayIndex] ?? 0, trips: zone.trips[dayIndex] ?? 0 }))
        .sort((a, b) => b.heat - a.heat || b.trips - a.trips)
        .slice(0, size);
    },
  };
}
