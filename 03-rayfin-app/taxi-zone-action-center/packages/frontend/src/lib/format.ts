const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const pct1 = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const compactShort = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export const money = (value: unknown) => (isNumber(value) ? usd0.format(value) : '--');
export const money2 = (value: unknown) => (isNumber(value) ? usd2.format(value) : '--');
export const count = (value: unknown) => (isNumber(value) ? whole.format(value) : '--');
export const percent = (value: unknown) => (isNumber(value) ? pct1.format(value) : '--');

/** $11.7M, $890K, $640. */
export function moneyCompact(value: unknown) {
  if (!isNumber(value)) return '--';
  const abs = Math.abs(value);
  const text = abs >= 1_000_000 ? compact.format(abs) : abs >= 1_000 ? compactShort.format(abs) : whole.format(abs);
  return `${value < 0 ? '-' : ''}$${text}`;
}

export function countCompact(value: unknown) {
  if (!isNumber(value)) return '--';
  return Math.abs(value) >= 10_000 ? compactShort.format(value) : whole.format(value);
}

export function signedMoneyCompact(value: unknown) {
  if (!isNumber(value)) return '--';
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${moneyCompact(Math.abs(value))}`;
}

export function signedMoney(value: unknown) {
  if (!isNumber(value)) return '--';
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${usd0.format(Math.abs(value))}`;
}

export function signedPercent(value: unknown) {
  if (!isNumber(value)) return '--';
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${pct1.format(Math.abs(value))}`;
}

/** Difference between two ratios in percentage points, e.g. "+0.4 pts". */
export function signedPoints(value: unknown) {
  if (!isNumber(value)) return '--';
  const points = Math.abs(value * 100).toFixed(1);
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${points} pts`;
}

export function multiplier(value: unknown) {
  if (!isNumber(value)) return '--';
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)}x`;
}

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2026-09" to "September 2026" (long) or "Sep" (short). */
export function monthLabel(month: string, style: 'long' | 'short' | 'name' = 'long') {
  const [year, number] = month.split('-').map(Number);
  const name = monthNames[(number || 1) - 1] ?? month;
  if (style === 'short') return name.slice(0, 3);
  if (style === 'name') return name;
  return `${name} ${year}`;
}

export function shiftMonth(month: string, delta: number) {
  const [year, number] = month.split('-').map(Number);
  const index = year * 12 + (number - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-08-31" to "Mon 31 Aug". */
export function dayLabel(day: string, withYear = false) {
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  const text = `${weekdays[date.getUTCDay()]} ${date.getUTCDate()} ${monthNames[date.getUTCMonth()].slice(0, 3)}`;
  return withYear ? `${text} ${date.getUTCFullYear()}` : text;
}

/** Calendar date (YYYY-MM-DD) of a stored date, read in UTC so date-only values never shift a day. */
export function isoDay(value: Date | string | null | undefined) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

/** "12 Dec" for a due date. */
export function shortDate(value: Date | string | null | undefined) {
  const day = isoDay(value);
  if (!day) return '--';
  const [, month, date] = day.split('-').map(Number);
  return `${date} ${monthNames[month - 1].slice(0, 3)}`;
}

export function localIsoDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function timeAgo(value: Date | string | null | undefined, now = Date.now()) {
  if (!value) return '';
  const time = (value instanceof Date ? value : new Date(value)).getTime();
  if (Number.isNaN(time)) return '';
  const minutes = Math.round((now - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} d ago`;
}
