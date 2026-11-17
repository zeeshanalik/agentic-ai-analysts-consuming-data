import { describe, it, expect } from 'vitest';
import { dateOnly, targetKey } from './records';
import { daxString, zonePerformance } from '@/queries';

describe('writeback and query boundaries', () => {
  it('uses unambiguous per-zone, borough, month keys', () => {
    expect(targetKey('A|B', 'C', '2026-09')).not.toBe(targetKey('A', 'B|C', '2026-09'));
    expect(targetKey('Midtown', 'Manhattan', '2026-09')).not.toBe(targetKey('Midtown', 'Manhattan', '2026-10'));
  });
  it('preserves date-only values in UTC', () => {
    expect(dateOnly('2026-10-15T00:00:00Z')).toBe('2026-10-15');
    expect(dateOnly(new Date('2026-10-15T00:00:00Z'))).toBe('2026-10-15');
  });
  it('escapes DAX values and omits the borough filter for All', () => {
    expect(daxString('a"b')).toBe('"a""b"');
    expect(zonePerformance('2026-09', 'All').query).not.toContain('__');
    expect(zonePerformance('2026-09', 'Manhattan').query).toContain('TREATAS({"Manhattan"}');
  });
});
