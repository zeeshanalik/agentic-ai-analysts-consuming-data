import type { ZoneTargetRecord } from '@rayfin-app/shared';

import { money, shiftMonth } from './format';

/** Upsert key: one target per zone and month, keyed on the model's Zone ID (zone names are not unique). */
export const targetKey = (zoneId: number, month: string) => `${zoneId}|${month}`;

export const PLANNING_MONTH = '2026-10';
export const TARGET_STEP = 10_000;

export interface TargetInput {
  zoneId: number;
  zone: string;
  borough: string;
  month: string;
  targetRevenue: number;
  note?: string;
}

export interface Writer {
  id: string;
  email: string;
}

/** The storage operations the upsert needs; the app binds them to the Rayfin data client. */
export interface TargetRepository {
  findByKey(key: string): Promise<{ id: string } | null | undefined>;
  create(record: ZoneTargetRecord): Promise<ZoneTargetRecord>;
  update(id: string, changes: Omit<ZoneTargetRecord, 'id'>): Promise<Partial<ZoneTargetRecord>>;
}

export function targetRecord(input: TargetInput, writer: Writer, now: Date): Omit<ZoneTargetRecord, 'id'> {
  return {
    target_key: targetKey(input.zoneId, input.month),
    zone_id: input.zoneId,
    zone: input.zone,
    borough: input.borough,
    month: input.month,
    target_revenue: input.targetRevenue,
    note: input.note?.trim() ? input.note.trim() : null,
    set_by: writer.email,
    set_by_id: writer.id,
    set_at: now,
  };
}

/**
 * Saves a target so each zone and month has exactly one row. If another session
 * inserted the same key between our lookup and our insert, the unique constraint
 * rejects the insert and we update the row that won instead.
 */
export async function upsertTarget(
  repo: TargetRepository,
  input: TargetInput,
  writer: Writer,
  now = new Date(),
  newId: () => string = () => crypto.randomUUID()
): Promise<ZoneTargetRecord> {
  if (!Number.isFinite(input.targetRevenue) || input.targetRevenue < 0) {
    throw new Error('Enter a revenue target of zero or more.');
  }
  const changes = targetRecord(input, writer, now);
  const existing = await repo.findByKey(changes.target_key);
  if (existing) {
    return { ...changes, ...(await repo.update(existing.id, changes)), id: existing.id };
  }
  try {
    return await repo.create({ id: newId(), ...changes });
  } catch (error) {
    const winner = await repo.findByKey(changes.target_key).catch(() => null);
    if (!winner) throw error;
    return { ...changes, ...(await repo.update(winner.id, changes)), id: winner.id };
  }
}

export function snapTarget(value: number, step = TARGET_STEP) {
  return Math.max(0, Math.round(value / step) * step);
}

/** Slider range: 50% to 150% of the zone's revenue in the selected month, snapped to $10,000. */
export function targetRange(revenue: number) {
  const min = snapTarget(revenue * 0.5);
  const max = Math.max(snapTarget(revenue * 1.5), min + TARGET_STEP);
  return { min, max, step: TARGET_STEP };
}

/** "$190,709 below the current month" */
export function gapToCurrent(target: number, revenue: number) {
  const gap = target - revenue;
  if (Math.abs(gap) < 0.5) return 'Same as the current month';
  return `${money(Math.abs(gap))} ${gap < 0 ? 'below' : 'above'} the current month`;
}

/** The model months plus the planning month, in order. */
export function planningMonths(modelMonths: readonly string[]) {
  return [...new Set([...modelMonths, PLANNING_MONTH])].sort();
}

/** The month after the selected one, capped at the planning month. */
export function defaultTargetMonth(selected: string) {
  const next = shiftMonth(selected, 1);
  return next > PLANNING_MONTH ? PLANNING_MONTH : next;
}
