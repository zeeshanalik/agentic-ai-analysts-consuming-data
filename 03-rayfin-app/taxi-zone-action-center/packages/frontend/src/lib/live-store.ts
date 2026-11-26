import type { ActionStatus, ZoneActionRecord, ZoneTargetRecord } from '@rayfin-app/shared';

import { upsertTarget, type TargetInput, type TargetRepository, type Writer } from './targets';

/** Storage operations behind the live store; `records.ts` binds them to the Rayfin data client. */
export interface RecordsApi {
  loadTargets(): Promise<ZoneTargetRecord[]>;
  loadActions(): Promise<ZoneActionRecord[]>;
  createAction(record: ZoneActionRecord): Promise<ZoneActionRecord>;
  updateActionStatus(id: string, status: ActionStatus): Promise<Partial<ZoneActionRecord>>;
  targets: TargetRepository;
  writer(): Promise<Writer>;
}

export interface LiveSnapshot {
  targets: ZoneTargetRecord[];
  actions: ZoneActionRecord[];
  status: 'loading' | 'ready' | 'error';
  /** Message from the last failed refresh, cleared by the next successful one. */
  error: string | null;
  lastSync: number | null;
  /** Ids of actions that appeared from another session in the latest refresh. */
  arrivals: ReadonlySet<string>;
}

export type NewAction = Omit<ZoneActionRecord, 'id' | 'created_by' | 'created_by_id' | 'created_at' | 'status'> &
  Partial<Pick<ZoneActionRecord, 'status'>>;

const message = (error: unknown) => (error instanceof Error ? error.message : 'The operation failed. Please retry.');

const createdTime = (record: ZoneActionRecord) => {
  const time = new Date(record.created_at).getTime();
  return Number.isNaN(time) ? 0 : time;
};

/** Newest first, so new actions land at the top of their column. */
export const byNewest = (a: ZoneActionRecord, b: ZoneActionRecord) => createdTime(b) - createdTime(a) || a.id.localeCompare(b.id);

/** Applies a status change to one action, leaving the others untouched. */
export function withStatus(actions: readonly ZoneActionRecord[], id: string, status: ActionStatus) {
  return actions.map((action) => (action.id === id && action.status !== status ? { ...action, status } : action));
}

/**
 * Holds the app-owned records, merges each 5-second refresh with changes that are
 * still in flight, and applies writes optimistically with rollback on error.
 */
export function createLiveStore(api: RecordsApi) {
  let serverTargets: ZoneTargetRecord[] = [];
  let serverActions: ZoneActionRecord[] = [];
  const statusPatches = new Map<string, ActionStatus>();
  const pendingActions = new Map<string, ZoneActionRecord>();
  const pendingTargets = new Map<string, ZoneTargetRecord>();
  // Sequence of the latest local write per record, so a refresh that started before
  // the write cannot overwrite it with older server data.
  const touched = new Map<string, number>();
  let sequence = 0;
  let status: LiveSnapshot['status'] = 'loading';
  let error: string | null = null;
  let lastSync: number | null = null;
  let arrivals: ReadonlySet<string> = new Set();
  let loadedOnce = false;
  let inFlight: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  let snapshot: LiveSnapshot;

  function compute(): LiveSnapshot {
    const actions = serverActions.map((action) => {
      const patch = statusPatches.get(action.id);
      return patch && patch !== action.status ? { ...action, status: patch } : action;
    });
    const known = new Set(actions.map((action) => action.id));
    for (const pending of pendingActions.values()) if (!known.has(pending.id)) actions.push(pending);
    actions.sort(byNewest);

    const targets = serverTargets.filter((target) => !pendingTargets.has(target.target_key));
    targets.push(...pendingTargets.values());
    return { targets, actions, status, error, lastSync, arrivals };
  }

  function emit() {
    snapshot = compute();
    for (const listener of listeners) listener();
  }

  snapshot = compute();

  async function runRefresh() {
    const startedAt = sequence;
    try {
      const [targets, actions] = await Promise.all([api.loadTargets(), api.loadActions()]);
      const previous = new Set(serverActions.map((action) => action.id));
      const keepLocal = (key: string) => (touched.get(key) ?? -1) > startedAt;

      const localActions = new Map(serverActions.map((action) => [action.id, action]));
      serverActions = actions.map((action) => (keepLocal(action.id) ? localActions.get(action.id) ?? action : action));
      for (const [id, local] of localActions) {
        if (keepLocal(id) && !serverActions.some((action) => action.id === id)) serverActions.push(local);
      }

      const localTargets = new Map(serverTargets.map((target) => [target.target_key, target]));
      serverTargets = targets.map((target) =>
        keepLocal(target.target_key) ? localTargets.get(target.target_key) ?? target : target
      );

      arrivals = loadedOnce
        ? new Set(actions.filter((action) => !previous.has(action.id) && !touched.has(action.id)).map((action) => action.id))
        : new Set();
      loadedOnce = true;
      status = 'ready';
      error = null;
      lastSync = Date.now();
    } catch (cause) {
      error = message(cause);
      if (!loadedOnce) status = 'error';
      throw cause;
    } finally {
      emit();
    }
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    getSnapshot: () => snapshot,

    /** Loads both records; concurrent calls share one request. */
    refresh(): Promise<void> {
      inFlight ??= runRefresh().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },

    /** Optimistic status change with rollback when the write fails. */
    async moveAction(id: string, next: ActionStatus) {
      const current = snapshot.actions.find((action) => action.id === id);
      if (!current || current.status === next) return;
      const mark = ++sequence;
      touched.set(id, mark);
      statusPatches.set(id, next);
      emit();
      try {
        const saved = await api.updateActionStatus(id, next);
        serverActions = serverActions.map((action) => (action.id === id ? { ...action, ...saved, status: next } : action));
        const pending = pendingActions.get(id);
        if (pending) pendingActions.set(id, { ...pending, status: next });
        touched.set(id, ++sequence);
      } catch (cause) {
        touched.set(id, ++sequence);
        throw cause;
      } finally {
        if (statusPatches.get(id) === next) statusPatches.delete(id);
        emit();
      }
    },

    /** Optimistic create, attributed to the signed-in user. */
    async addAction(input: NewAction) {
      const writer = await api.writer();
      const record: ZoneActionRecord = {
        ...input,
        status: input.status ?? 'Planned',
        note: input.note?.trim() ? input.note.trim() : null,
        id: crypto.randomUUID(),
        created_by: writer.email,
        created_by_id: writer.id,
        created_at: new Date(),
      };
      touched.set(record.id, ++sequence);
      pendingActions.set(record.id, record);
      emit();
      try {
        const saved = await api.createAction(record);
        const final = { ...record, ...saved };
        pendingActions.delete(record.id);
        touched.set(final.id, ++sequence);
        serverActions = [...serverActions.filter((action) => action.id !== final.id), final];
        return final;
      } catch (cause) {
        pendingActions.delete(record.id);
        throw cause;
      } finally {
        emit();
      }
    },

    /** Upserts one target per zone and month (see `upsertTarget`). */
    async saveTarget(input: TargetInput) {
      const writer = await api.writer();
      const optimistic = snapshot.targets.find((target) => target.zone_id === input.zoneId && target.month === input.month);
      const key = `${input.zoneId}|${input.month}`;
      touched.set(key, ++sequence);
      pendingTargets.set(key, {
        id: optimistic?.id ?? `pending-${key}`,
        target_key: key,
        zone_id: input.zoneId,
        zone: input.zone,
        borough: input.borough,
        month: input.month,
        target_revenue: input.targetRevenue,
        note: input.note ?? null,
        set_by: writer.email,
        set_by_id: writer.id,
        set_at: new Date(),
      });
      emit();
      try {
        const saved = await upsertTarget(api.targets, input, writer);
        serverTargets = [...serverTargets.filter((target) => target.target_key !== saved.target_key), saved];
        return saved;
      } finally {
        pendingTargets.delete(key);
        touched.set(key, ++sequence);
        emit();
      }
    },
  };
}

export type LiveStore = ReturnType<typeof createLiveStore>;
