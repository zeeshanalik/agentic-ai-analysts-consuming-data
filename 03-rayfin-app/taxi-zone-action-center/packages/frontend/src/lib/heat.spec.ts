import { describe, expect, it } from 'vitest';

import { buildHeatModel, daysBetween, demandHeat } from './heat';

describe('demand heat', () => {
  it('covers 1 July to 30 September 2026 as 92 days', () => {
    const days = daysBetween('2026-07-01', '2026-09-30');
    expect(days).toHaveLength(92);
    expect(days[0]).toBe('2026-07-01');
    expect(days[61]).toBe('2026-08-31');
  });

  it("divides a day's trips by the zone's own average day", () => {
    expect(demandHeat(1262, 161.4)).toBeCloseTo(7.82, 2);
    expect(demandHeat(5, 0)).toBe(0);
  });

  it('counts days without trips in the average and lights up the spike', () => {
    const days = daysBetween('2026-08-28', '2026-09-01'); // 5 days
    const model = buildHeatModel(
      [
        // A stadium zone: quiet, then a tournament day.
        { zoneId: 93, day: '2026-08-28', trips: 20 },
        { zoneId: 93, day: '2026-08-29', trips: 20 },
        { zoneId: 93, day: '2026-08-31', trips: 160 },
        // A steady zone.
        ...days.map((day) => ({ zoneId: 161, day, trips: 100 })),
      ],
      days,
      10
    );
    const stadium = model.zones.get(93)!;
    expect(stadium.average).toBe(40); // (20 + 20 + 0 + 160 + 0) / 5
    expect(stadium.heat[3]).toBe(4);
    expect(stadium.heat[2]).toBe(0);
    expect(model.zones.get(161)!.heat.every((value) => value === 1)).toBe(true);
    expect(model.top(3, 1)[0]).toMatchObject({ zoneId: 93, heat: 4, trips: 160 });
    expect(model.peaks[3]).toBe(4);
  });

  it('does not rank zones that average under the threshold', () => {
    const days = daysBetween('2026-07-01', '2026-07-02');
    const model = buildHeatModel(
      [
        { zoneId: 1, day: '2026-07-01', trips: 6 },
        { zoneId: 2, day: '2026-07-01', trips: 30 },
        { zoneId: 2, day: '2026-07-02', trips: 20 },
      ],
      days,
      10
    );
    expect(model.zones.get(1)!.eligible).toBe(false);
    expect(model.top(0).map((leader) => leader.zoneId)).toEqual([2]);
  });
});
