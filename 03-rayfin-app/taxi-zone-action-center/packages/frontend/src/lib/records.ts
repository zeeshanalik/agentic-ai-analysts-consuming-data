import {
  actionPriorities,
  actionStatuses,
  actionTypes,
  type ZoneActionRecord,
  type ZoneTargetRecord,
} from '@rayfin-app/shared';

import type { RecordsApi } from './live-store';
import { getRayfinClient } from './rayfin-client';
import type { TargetRepository, Writer } from './targets';

export const targetFields = [
  'id', 'target_key', 'zone_id', 'zone', 'borough', 'month', 'target_revenue', 'note', 'set_by', 'set_by_id', 'set_at',
] as const;
export const actionFields = [
  'id', 'zone_id', 'zone', 'borough', 'title', 'action_type', 'priority', 'owner', 'due_date', 'status', 'note',
  'created_by', 'created_by_id', 'created_at',
] as const;

const PAGE = 500;

interface Page<T> {
  items: T[];
  hasNextPage: boolean;
  endCursor?: string | null;
}

async function loadAll<T>(fetchPage: (cursor?: string) => Promise<Page<T>>, label: string) {
  const rows: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await fetchPage(cursor);
    rows.push(...page.items);
    if (!page.hasNextPage) return rows;
    if (!page.endCursor || page.endCursor === cursor) throw new Error(`${label} paging did not advance.`);
    cursor = page.endCursor;
  }
}

const pick = <T extends string>(values: readonly T[], value: unknown, fallback: T): T =>
  values.find((item) => item === value) ?? fallback;

export function normalizeTarget(row: Partial<ZoneTargetRecord>): ZoneTargetRecord {
  return {
    id: String(row.id),
    target_key: String(row.target_key ?? ''),
    zone_id: Number(row.zone_id ?? 0),
    zone: String(row.zone ?? ''),
    borough: String(row.borough ?? ''),
    month: String(row.month ?? ''),
    target_revenue: Number(row.target_revenue ?? 0),
    note: row.note ?? null,
    set_by: String(row.set_by ?? ''),
    set_by_id: String(row.set_by_id ?? ''),
    set_at: row.set_at ?? '',
  };
}

export function normalizeAction(row: Partial<ZoneActionRecord>): ZoneActionRecord {
  return {
    id: String(row.id),
    zone_id: Number(row.zone_id ?? 0),
    zone: String(row.zone ?? ''),
    borough: String(row.borough ?? ''),
    title: String(row.title ?? ''),
    action_type: pick(actionTypes, row.action_type, 'Data check'),
    priority: pick(actionPriorities, row.priority, 'Medium'),
    owner: String(row.owner ?? ''),
    due_date: row.due_date ?? '',
    status: pick(actionStatuses, row.status, 'Planned'),
    note: row.note ?? null,
    created_by: String(row.created_by ?? ''),
    created_by_id: String(row.created_by_id ?? ''),
    created_at: row.created_at ?? '',
  };
}

/** The signed-in user every write is attributed to. */
export async function currentWriter(): Promise<Writer> {
  const client = await getRayfinClient();
  const session = client.auth.getSession();
  if (!session.isAuthenticated || !session.user) throw new Error('Sign in before saving.');
  return { id: session.user.id, email: session.user.email || session.user.id };
}

const targetRepository: TargetRepository = {
  async findByKey(key) {
    const client = await getRayfinClient();
    return client.data.ZoneTarget.select(['id']).where({ target_key: { eq: key } }).findFirst();
  },
  async create(record) {
    const client = await getRayfinClient();
    return normalizeTarget({ ...record, ...(await client.data.ZoneTarget.create(record)) });
  },
  async update(id, changes) {
    const client = await getRayfinClient();
    return client.data.ZoneTarget.update({ id }, changes);
  },
};

export const rayfinRecords: RecordsApi = {
  async loadTargets() {
    const client = await getRayfinClient();
    const rows = await loadAll((cursor) => {
      let query = client.data.ZoneTarget.select([...targetFields]).orderBy({ id: 'asc' }).first(PAGE);
      if (cursor) query = query.after(cursor);
      return query.executePaginated();
    }, 'Targets');
    return rows.map(normalizeTarget);
  },
  async loadActions() {
    const client = await getRayfinClient();
    const rows = await loadAll((cursor) => {
      let query = client.data.ZoneAction.select([...actionFields]).orderBy({ id: 'asc' }).first(PAGE);
      if (cursor) query = query.after(cursor);
      return query.executePaginated();
    }, 'Actions');
    return rows.map(normalizeAction);
  },
  async createAction(record) {
    const client = await getRayfinClient();
    return normalizeAction({ ...record, ...(await client.data.ZoneAction.create(record)) });
  },
  async updateActionStatus(id, status) {
    const client = await getRayfinClient();
    return client.data.ZoneAction.update({ id }, { status });
  },
  targets: targetRepository,
  writer: currentWriter,
};
