import type { ZoneTargetRecord } from '@rayfin-app/shared';
import { describe, expect, it } from 'vitest';

import { defaultTargetMonth, gapToCurrent, planningMonths, targetKey, targetRange, upsertTarget, type TargetRepository } from './targets';

/** In-memory table with the same unique constraint on target_key as the app database. */
function memoryRepo(options: { raceWinner?: ZoneTargetRecord } = {}) {
  const rows = new Map<string, ZoneTargetRecord>();
  let pendingRace = options.raceWinner;
  const repo: TargetRepository = {
    async findByKey(key) {
      const row = [...rows.values()].find((item) => item.target_key === key);
      return row ? { id: row.id } : null;
    },
    async create(record) {
      if (pendingRace) {
        // Another session inserts the same key between our lookup and our insert.
        rows.set(pendingRace.id, pendingRace);
        pendingRace = undefined;
      }
      if ([...rows.values()].some((item) => item.target_key === record.target_key)) {
        throw new Error('Violation of UNIQUE KEY constraint on target_key');
      }
      rows.set(record.id, record);
      return record;
    },
    async update(id, changes) {
      const row = rows.get(id);
      if (!row) throw new Error('not found');
      rows.set(id, { ...row, ...changes });
      return changes;
    },
  };
  return { repo, rows };
}

const writer = { id: 'user-1', email: 'ops@contoso.com' };
const midtown = { zoneId: 161, zone: 'Midtown Center', borough: 'Manhattan', month: '2026-10' };

describe('target upsert key', () => {
  it('keys on Zone ID and month, so same-named zones never collide', () => {
    expect(targetKey(161, '2026-10')).toBe('161|2026-10');
    expect(targetKey(56, '2026-09')).not.toBe(targetKey(57, '2026-09'));
    expect(targetKey(161, '2026-09')).not.toBe(targetKey(161, '2026-10'));
  });

  it('saving twice for the same zone and month leaves one updated row', async () => {
    const { repo, rows } = memoryRepo();
    const first = await upsertTarget(repo, { ...midtown, targetRevenue: 4_200_000 }, writer, new Date(), () => 'a');
    const second = await upsertTarget(repo, { ...midtown, targetRevenue: 4_300_000, note: 'Raised' }, writer, new Date(), () => 'b');

    expect(rows.size).toBe(1);
    expect(second.id).toBe(first.id);
    expect([...rows.values()][0]).toMatchObject({ target_key: '161|2026-10', zone_id: 161, target_revenue: 4_300_000, note: 'Raised' });
  });

  it('updates the winning row when another session inserted the same key first', async () => {
    const winner: ZoneTargetRecord = {
      id: 'other',
      target_key: '161|2026-10',
      zone_id: 161,
      zone: 'Midtown Center',
      borough: 'Manhattan',
      month: '2026-10',
      target_revenue: 1,
      note: null,
      set_by: 'someone@contoso.com',
      set_by_id: 'user-2',
      set_at: new Date(),
    };
    const { repo, rows } = memoryRepo({ raceWinner: winner });
    const saved = await upsertTarget(repo, { ...midtown, targetRevenue: 4_200_000 }, writer, new Date(), () => 'mine');

    expect(rows.size).toBe(1);
    expect(saved.id).toBe('other');
    expect(rows.get('other')).toMatchObject({ target_revenue: 4_200_000, set_by_id: 'user-1' });
  });

  it('attributes the write to the signed-in user and rejects negative targets', async () => {
    const { repo } = memoryRepo();
    const saved = await upsertTarget(repo, { ...midtown, targetRevenue: 10 }, writer);
    expect(saved).toMatchObject({ set_by: 'ops@contoso.com', set_by_id: 'user-1' });
    await expect(upsertTarget(repo, { ...midtown, targetRevenue: -1 }, writer)).rejects.toThrow(/zero or more/);
  });
});

describe('target form helpers', () => {
  it('snaps the slider to $10,000 between 50% and 150% of the month', () => {
    expect(targetRange(4_009_290.95)).toEqual({ min: 2_000_000, max: 6_010_000, step: 10_000 });
  });

  it('describes the target against the current month', () => {
    expect(gapToCurrent(3_818_582, 4_009_291)).toBe('$190,709 below the current month');
    expect(gapToCurrent(4_200_000, 4_009_290.95)).toBe('$190,709 above the current month');
  });

  it('plans one month ahead, up to October 2026', () => {
    expect(planningMonths(['2026-07', '2026-08', '2026-09'])).toEqual(['2026-07', '2026-08', '2026-09', '2026-10']);
    expect(defaultTargetMonth('2026-08')).toBe('2026-09');
    expect(defaultTargetMonth('2026-09')).toBe('2026-10');
    expect(defaultTargetMonth('2026-10')).toBe('2026-10');
  });
});
