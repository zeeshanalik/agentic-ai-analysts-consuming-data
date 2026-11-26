import zoneMonthsDax from './zone-months.dax?raw';
import areaMonthsDax from './area-months.dax?raw';
import zoneHoursDax from './zone-hours.dax?raw';
import zoneDaysDax from './zone-days.dax?raw';
import dailyTripsDax from './daily-trips.dax?raw';

import { isoDay } from '@/lib/format';

export const MODEL_CONNECTION = 'taximodel';

/** The query files carry `//` notes for readers; the wire query starts at EVALUATE. */
const clean = (query: string) => query.replace(/^\s*\/\/.*$/gm, '').trim();

export const daxString = (value: string) => `"${value.replaceAll('"', '""')}"`;

function zoneIdLiteral(zoneId: number) {
  if (!Number.isInteger(zoneId) || zoneId < 0) throw new Error(`Invalid zone id: ${zoneId}`);
  return String(zoneId);
}

function monthLiteral(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error(`Invalid month: ${month}`);
  return daxString(month);
}

export const zoneMonthsQuery = () => ({ connection: MODEL_CONNECTION, query: clean(zoneMonthsDax) });
export const areaMonthsQuery = () => ({ connection: MODEL_CONNECTION, query: clean(areaMonthsDax) });
export const dailyTripsQuery = () => ({ connection: MODEL_CONNECTION, query: clean(dailyTripsDax) });

export const zoneHoursQuery = (zoneId: number, month: string) => ({
  connection: MODEL_CONNECTION,
  query: clean(zoneHoursDax).replace('__ZONE_ID__', zoneIdLiteral(zoneId)).replace('__MONTH__', monthLiteral(month)),
});

export const zoneDaysQuery = (zoneId: number) => ({
  connection: MODEL_CONNECTION,
  query: clean(zoneDaysDax).replace('__ZONE_ID__', zoneIdLiteral(zoneId)),
});

/* Result parsing: columns are looked up by the names the queries return, never by position. */

export interface QueryTableShape {
  columns: readonly { name: string }[];
  rows: readonly (readonly unknown[])[];
}

function reader(table: QueryTableShape, names: readonly string[]) {
  const index = new Map(table.columns.map((column, position) => [column.name, position]));
  const missing = names.filter((name) => !index.has(name));
  if (missing.length) throw new Error(`The model returned an unexpected shape (missing ${missing.join(', ')}).`);
  return (row: readonly unknown[], name: string) => row[index.get(name)!];
}

const num = (value: unknown) => {
  if (value === null || value === undefined || value === '') return Number.NaN;
  const number = typeof value === 'bigint' ? Number(value) : Number(value);
  return Number.isFinite(number) ? number : Number.NaN;
};
const bool = (value: unknown) => value === true || value === 'true' || value === 1;
const text = (value: unknown) => (value === null || value === undefined ? '' : String(value));
const day = (value: unknown) => isoDay(value instanceof Date ? value : text(value).slice(0, 10));

export interface Measures {
  trips: number;
  revenue: number;
  avgRevenuePerTrip: number;
  revenuePerHour: number;
  tipPct: number;
  appBookingPct: number;
}

export interface ZoneMonth extends Measures {
  zoneId: number;
  zone: string;
  borough: string;
  isAirport: boolean;
  month: string;
}

export interface AreaMonth extends Measures {
  month: string;
  /** `null` for the whole city. */
  borough: string | null;
}

export interface HourCell {
  weekday: number;
  weekdayLabel: string;
  hour: number;
  trips: number;
}

export interface DayTrips {
  day: string;
  trips: number;
}

export interface ZoneDayTrips extends DayTrips {
  zoneId: number;
}

const measureColumns = ['[Trips]', '[Revenue]', '[Avg Revenue per Trip]', '[Revenue per Hour]', '[Tip %]', '[App Booking %]'];

function measures(read: ReturnType<typeof reader>, row: readonly unknown[]): Measures {
  return {
    trips: num(read(row, '[Trips]')) || 0,
    revenue: num(read(row, '[Revenue]')) || 0,
    avgRevenuePerTrip: num(read(row, '[Avg Revenue per Trip]')),
    revenuePerHour: num(read(row, '[Revenue per Hour]')),
    tipPct: num(read(row, '[Tip %]')),
    appBookingPct: num(read(row, '[App Booking %]')),
  };
}

export function parseZoneMonths(table: QueryTableShape): ZoneMonth[] {
  const read = reader(table, [
    'Pickup Zone[Zone ID]', 'Pickup Zone[Zone]', 'Pickup Zone[Borough]', 'Pickup Zone[Is Airport]', 'Date[Year Month]',
    ...measureColumns,
  ]);
  return table.rows.map((row) => ({
    zoneId: num(read(row, 'Pickup Zone[Zone ID]')),
    zone: text(read(row, 'Pickup Zone[Zone]')),
    borough: text(read(row, 'Pickup Zone[Borough]')),
    isAirport: bool(read(row, 'Pickup Zone[Is Airport]')),
    month: text(read(row, 'Date[Year Month]')),
    ...measures(read, row),
  }));
}

export function parseAreaMonths(table: QueryTableShape): AreaMonth[] {
  const read = reader(table, ['Date[Year Month]', 'Pickup Zone[Borough]', '[Is City Total]', ...measureColumns]);
  return table.rows.map((row) => ({
    month: text(read(row, 'Date[Year Month]')),
    borough: bool(read(row, '[Is City Total]')) ? null : text(read(row, 'Pickup Zone[Borough]')),
    ...measures(read, row),
  }));
}

export function parseZoneHours(table: QueryTableShape): HourCell[] {
  const read = reader(table, ['Date[Day of Week Number]', 'Date[Day of Week Short]', 'Hour[Hour]', '[Trips]']);
  return table.rows.map((row) => ({
    weekday: num(read(row, 'Date[Day of Week Number]')),
    weekdayLabel: text(read(row, 'Date[Day of Week Short]')),
    hour: num(read(row, 'Hour[Hour]')),
    trips: num(read(row, '[Trips]')) || 0,
  }));
}

export function parseZoneDays(table: QueryTableShape): DayTrips[] {
  const read = reader(table, ['Date[Date]', '[Trips]']);
  return table.rows.map((row) => ({ day: day(read(row, 'Date[Date]')), trips: num(read(row, '[Trips]')) || 0 }));
}

export function parseDailyTrips(table: QueryTableShape): ZoneDayTrips[] {
  const read = reader(table, ['Pickup Zone[Zone ID]', 'Date[Date]', '[Trips]']);
  return table.rows.map((row) => ({
    zoneId: num(read(row, 'Pickup Zone[Zone ID]')),
    day: day(read(row, 'Date[Date]')),
    trips: num(read(row, '[Trips]')) || 0,
  }));
}
