import type { ActionStatus, ZoneActionRecord, ZoneTargetRecord } from '@rayfin-app/shared';
import { describe, expect, it, vi } from 'vitest';

import { createLiveStore, withStatus, type RecordsApi } from './live-store';

function action(id: string, status: ActionStatus = 'Planned', createdBy = 'user-1'): ZoneActionRecord {
  return {
    id,
    zone_id: 132,
    zone: 'JFK Airport',
    borough: 'Queens',
    title: `Action ${id}`,
    action_type: 'Add cabs',
    priority: 'High',
    owner: 'Airport desk',
    due_date: '2026-12-01',
    status,
    note: null,
    created_by: `${createdBy}@contoso.com`,
    created_by_id: createdBy,
    created_at: '2026-11-26T09:00:00Z',
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeApi(initial: ZoneActionRecord[]) {
  let server = initial.map((row) => ({ ...row }));
  const targets: ZoneTargetRecord[] = [];
  const api: RecordsApi = {
    loadTargets: vi.fn(async () => targets.map((row) => ({ ...row }))),
    loadActions: vi.fn(async () => server.map((row) => ({ ...row }))),
    createAction: vi.fn(async (record: ZoneActionRecord) => {
      server.push({ ...record });
      return record;
    }),
    updateActionStatus: vi.fn(async (id: string, status: ActionStatus) => {
      server = server.map((row) => (row.id === id ? { ...row, status } : row));
      return { status };
    }),
    targets: {
      findByKey: async (key) => targets.find((row) => row.target_key === key) ?? null,
      create: async (record) => {
        targets.push(record);
        return record;
      },
      update: async (id, changes) => {
        const index = targets.findIndex((row) => row.id === id);
        targets[index] = { ...targets[index], ...changes };
        return changes;
      },
    },
    writer: async () => ({ id: 'user-1', email: 'presenter@contoso.com' }),
  };
  return { api, setServer: (rows: ZoneActionRecord[]) => (server = rows), targets };
}

const statusOf = (store: ReturnType<typeof createLiveStore>, id: string) => store.getSnapshot().actions.find((row) => row.id === id)?.status;

describe('status changes', () => {
  it('applies a status to one action only', () => {
    const rows = [action('a'), action('b')];
    const next = withStatus(rows, 'a', 'In progress');
    expect(next.map((row) => row.status)).toEqual(['In progress', 'Planned']);
    expect(next[1]).toBe(rows[1]);
  });

  it('moves a card optimistically and keeps it after the write succeeds', async () => {
    const { api } = fakeApi([action('a')]);
    const store = createLiveStore(api);
    await store.refresh();

    const pending = store.moveAction('a', 'In progress');
    expect(statusOf(store, 'a')).toBe('In progress');
    await pending;
    expect(api.updateActionStatus).toHaveBeenCalledWith('a', 'In progress');
    await store.refresh();
    expect(statusOf(store, 'a')).toBe('In progress');
  });

  it('rolls the card back when the write fails', async () => {
    const { api } = fakeApi([action('a')]);
    api.updateActionStatus = vi.fn(async () => {
      throw new Error('403 Forbidden');
    });
    const store = createLiveStore(api);
    await store.refresh();

    await expect(store.moveAction('a', 'Done')).rejects.toThrow('403 Forbidden');
    expect(statusOf(store, 'a')).toBe('Planned');
  });

  it('keeps the optimistic status while a 5-second refresh returns older data', async () => {
    const { api } = fakeApi([action('a')]);
    const write = deferred<Partial<ZoneActionRecord>>();
    api.updateActionStatus = vi.fn(() => write.promise);
    const store = createLiveStore(api);
    await store.refresh();

    const moving = store.moveAction('a', 'In progress');
    await store.refresh(); // server still says Planned
    expect(statusOf(store, 'a')).toBe('In progress');
    write.resolve({ status: 'In progress' });
    await moving;
    expect(statusOf(store, 'a')).toBe('In progress');
  });

  it('ignores a refresh that started before the move and finished after it', async () => {
    const { api } = fakeApi([action('a')]);
    const slowLoad = deferred<ZoneActionRecord[]>();
    const store = createLiveStore(api);
    await store.refresh();

    api.loadActions = vi.fn(() => slowLoad.promise);
    const refreshing = store.refresh();
    await store.moveAction('a', 'Done');
    slowLoad.resolve([action('a', 'Planned')]);
    await refreshing;
    expect(statusOf(store, 'a')).toBe('Done');
  });
});

describe('live board', () => {
  it('shows actions created in another session after the next refresh and flags them as arrivals', async () => {
    const { api, setServer } = fakeApi([action('a')]);
    const store = createLiveStore(api);
    await store.refresh();
    expect(store.getSnapshot().arrivals.size).toBe(0);

    setServer([action('a'), action('from-phone', 'Planned', 'user-2')]);
    await store.refresh();
    expect(store.getSnapshot().actions.map((row) => row.id)).toContain('from-phone');
    expect([...store.getSnapshot().arrivals]).toEqual(['from-phone']);
  });

  it('attributes new actions to the signed-in user', async () => {
    const { api } = fakeApi([]);
    const store = createLiveStore(api);
    await store.refresh();
    const saved = await store.addAction({
      zone_id: 93,
      zone: 'Flushing Meadows-Corona Park',
      borough: 'Queens',
      title: 'Add cabs for the US Open',
      action_type: 'Add cabs',
      priority: 'High',
      owner: 'Anyone typed here',
      due_date: '2026-12-01',
      note: '',
    });
    expect(saved).toMatchObject({ created_by: 'presenter@contoso.com', created_by_id: 'user-1', status: 'Planned', note: null });
    expect(store.getSnapshot().actions).toHaveLength(1);
    expect(store.getSnapshot().arrivals.size).toBe(0);
  });

  it('upserts targets so a second save replaces the first', async () => {
    const { api, targets } = fakeApi([]);
    const store = createLiveStore(api);
    await store.refresh();
    const input = { zoneId: 93, zone: 'Flushing Meadows-Corona Park', borough: 'Queens', month: '2026-10' };
    await store.saveTarget({ ...input, targetRevenue: 500_000 });
    await store.saveTarget({ ...input, targetRevenue: 450_000 });
    expect(targets).toHaveLength(1);
    expect(store.getSnapshot().targets).toHaveLength(1);
    expect(store.getSnapshot().targets[0]).toMatchObject({ target_key: '93|2026-10', target_revenue: 450_000 });
  });
});
