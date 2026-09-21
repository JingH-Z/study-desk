import { describe, it, expect } from 'vitest';
import { buildTimeAxis } from './axis';
import { SCHOOL_SLICES } from './config';

describe('compact time axis', () => {
  it.each([1080, 900, 768])('fits all fourteen lessons at viewport height %i', (height) => {
    const available = height - 170;
    const axis = buildTimeAxis(available);
    expect(axis.height).toBeLessThanOrEqual(available + 0.001);
    expect(axis.bands.filter((b) => b.kind === 'lesson').map((b) => b.number)).toEqual(
      Array.from({ length: 14 }, (_, i) => i + 1),
    );
    for (const slice of SCHOOL_SLICES)
      expect(axis.y(slice.end) - axis.y(slice.start)).toBeCloseTo(axis.rowHeight);
    expect(axis.bands.filter((b) => b.label).map((b) => [b.label, b.height])).toEqual([
      ['午休', 12],
      ['晚饭', 12],
    ]);
  });
  it('preserves continuous minute order and round trips through lessons, recesses and outside hours', () => {
    const axis = buildTimeAxis(720, [
      { start: 390, end: 430 },
      { start: 750, end: 780 },
      { start: 1320, end: 1400 },
    ]);
    for (let m = axis.start; m < axis.end; m++) {
      expect(axis.y(m + 1)).toBeGreaterThan(axis.y(m));
      expect(axis.minute(axis.y(m))).toBeCloseTo(m);
    }
    expect(axis.y(780) - axis.y(750)).toBeGreaterThan(15);
  });
  it('uses minimum readable rows and permits scrolling only when space is insufficient', () => {
    const axis = buildTimeAxis(200);
    expect(axis.rowHeight).toBe(34);
    expect(axis.height).toBeGreaterThan(200);
  });
  it('maps contiguous merged periods across their compressed gaps', () => {
    const axis = buildTimeAxis(700);
    const selected = axis.bands.filter((b) => b.start >= 810 && b.end <= 965);
    expect(axis.y(965) - axis.y(810)).toBeCloseTo(selected.reduce((n, b) => n + b.height, 0));
    expect(selected.filter((b) => b.kind === 'lesson')).toHaveLength(3);
  });
});
