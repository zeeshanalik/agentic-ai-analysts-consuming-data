export type Rgb = [number, number, number];

export function parseHex(value: string): Rgb {
  const hex = value.trim().replace('#', '');
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex.padEnd(6, '0').slice(0, 6);
  const number = Number.parseInt(full, 16);
  if (Number.isNaN(number)) return [0, 0, 0];
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
}

export function toHex([r, g, b]: Rgb) {
  return `#${[r, g, b].map((part) => Math.round(Math.max(0, Math.min(255, part))).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(a: string, b: string, t: number) {
  const ca = parseHex(a);
  const cb = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  return toHex([ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k]);
}

/** Interpolates along colour stops; `positions` defaults to evenly spaced stops. */
export function rampColor(stops: readonly string[], t: number, positions?: readonly number[]) {
  if (stops.length === 0) return '#000000';
  if (stops.length === 1) return stops[0];
  const at = positions ?? stops.map((_, index) => index / (stops.length - 1));
  const k = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  for (let index = 1; index < stops.length; index++) {
    if (k <= at[index]) {
      const span = at[index] - at[index - 1] || 1;
      return mix(stops[index - 1], stops[index], (k - at[index - 1]) / span);
    }
  }
  return stops[stops.length - 1];
}

/**
 * Empirical-CDF colour position: each value maps to its rank among `values`, so the
 * whole ramp is used even when a few zones (the airports) dwarf the rest.
 */
export function rankScale(values: readonly number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = sorted.length;
  return (value: number) => {
    if (n === 0 || !Number.isFinite(value)) return 0;
    if (n === 1) return 1;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < value) lo = mid + 1;
      else hi = mid;
    }
    let upper = lo;
    while (upper < n && sorted[upper] === value) upper++;
    const rank = (lo + upper - 1) / 2;
    return Math.max(0, Math.min(1, rank / (n - 1)));
  };
}

/** Value at each quantile, for the legend under a rank scale. */
export function quantiles(values: readonly number[], points: readonly number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return points.map(() => Number.NaN);
  return points.map((p) => {
    const position = Math.max(0, Math.min(1, p)) * (sorted.length - 1);
    const low = Math.floor(position);
    const high = Math.ceil(position);
    return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
  });
}

/** Demand heat on a log scale: a normal day (1x) stays dark, 2x glows, 4x and above is white hot. */
export const HEAT_FLOOR = 1;
export const HEAT_CEILING = 4;

export function heatPosition(heat: number) {
  if (!Number.isFinite(heat) || heat <= 0) return 0;
  const t = (Math.log2(heat) - Math.log2(HEAT_FLOOR)) / (Math.log2(HEAT_CEILING) - Math.log2(HEAT_FLOOR));
  return Math.max(0, Math.min(1, t));
}

export const HEAT_STOP_POSITIONS = [0, 0.38, 0.7, 1] as const;

export function readCssColor(name: string, fallback: string) {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export function gradientCss(stops: readonly string[], positions?: readonly number[]) {
  const at = positions ?? stops.map((_, index) => index / Math.max(1, stops.length - 1));
  return `linear-gradient(90deg, ${stops.map((stop, index) => `${stop} ${Math.round(at[index] * 100)}%`).join(', ')})`;
}
