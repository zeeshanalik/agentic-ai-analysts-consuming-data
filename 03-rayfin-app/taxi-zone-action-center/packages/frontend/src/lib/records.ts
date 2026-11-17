import type { ZoneActionRecord, ZoneTargetRecord } from '@rayfin-app/shared';
import { getRayfinClient } from './rayfin-client';

export const targetKey = (zone: string, borough: string, month: string) => JSON.stringify([month, borough, zone]);
export const targetFields = ['id', 'target_key', 'zone', 'borough', 'month', 'target_revenue', 'note', 'set_by', 'set_by_id', 'set_at'] as const;
export const actionFields = ['id', 'zone', 'borough', 'title', 'action_type', 'owner', 'due_date', 'status', 'note', 'created_by', 'created_by_id', 'created_at'] as const;

export async function loadTargets(): Promise<ZoneTargetRecord[]> {
  const client = await getRayfinClient();
  const rows: ZoneTargetRecord[] = [];
  let cursor: string | undefined;
  do {
    let query = client.data.ZoneTarget.select([...targetFields]).orderBy({ id: 'asc' }).first(100);
    if (cursor) query = query.after(cursor);
    const page = await query.executePaginated();
    rows.push(...page.items);
    if (!page.hasNextPage) break;
    if (!page.endCursor || page.endCursor === cursor) throw new Error('Target pagination did not advance.');
    cursor = page.endCursor;
  } while (cursor);
  return rows;
}

export async function loadActions(): Promise<ZoneActionRecord[]> {
  const client = await getRayfinClient();
  const rows: ZoneActionRecord[] = [];
  let cursor: string | undefined;
  do {
    let query = client.data.ZoneAction.select([...actionFields]).orderBy({ id: 'asc' }).first(100);
    if (cursor) query = query.after(cursor);
    const page = await query.executePaginated();
    rows.push(...page.items);
    if (!page.hasNextPage) break;
    if (!page.endCursor || page.endCursor === cursor) throw new Error('Action pagination did not advance.');
    cursor = page.endCursor;
  } while (cursor);
  return rows;
}

export async function writer() {
  const client = await getRayfinClient();
  const session = client.auth.getSession();
  if (!session.isAuthenticated || !session.user) throw new Error('Sign in before saving.');
  return { client, id: session.user.id, name: session.user.email || session.user.id };
}

export function dateOnly(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? 'Invalid date' : date.toISOString().slice(0, 10);
}
