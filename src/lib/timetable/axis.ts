import { SCHOOL_SLICES } from './config';

type Interval = { start: number; end: number };
export type AxisBand = Interval & {
  kind: 'lesson' | 'break' | 'extra';
  number?: number;
  label?: string;
  top: number;
  height: number;
};
// Geometry alone is compressed. Merging and conflict detection still use real minutes.
export function buildTimeAxis(available: number, items: Interval[] = []) {
  const first = SCHOOL_SLICES[0].start,
    last = SCHOOL_SLICES.at(-1)!.end;
  const start = Math.min(first, ...items.map((x) => x.start));
  const end = Math.max(last, ...items.map((x) => x.end));
  const specs: (Omit<AxisBand, 'top' | 'height'> & { fixed: number; weight: number })[] = [];
  const gap = (a: number, b: number, label?: string, extra = false) => {
    if (a >= b) return;
    // Events wholly in a recess need readable/clickable space, even during lunch.
    const occupied = items.some((x) => x.start >= a && x.end <= b);
    specs.push({
      start: a,
      end: b,
      kind: extra ? 'extra' : 'break',
      label,
      fixed: occupied || extra ? 0 : label ? 12 : b - a > 5 ? 4 : 2,
      weight: occupied || extra ? 1 : 0,
    });
  };
  gap(start, first, '课前', true);
  SCHOOL_SLICES.forEach((s, i) => {
    specs.push({ start: s.start, end: s.end, kind: 'lesson', number: i + 1, fixed: 0, weight: 1 });
    if (i < SCHOOL_SLICES.length - 1)
      gap(s.end, SCHOOL_SLICES[i + 1].start, i === 4 ? '午休' : i === 10 ? '晚饭' : undefined);
  });
  gap(last, end, '课后', true);
  const fixed = specs.reduce((n, b) => n + b.fixed, 0);
  const weight = specs.reduce((n, b) => n + b.weight, 0);
  const rowHeight = Math.min(72, Math.max(34, (available - fixed) / weight));
  let height = 0;
  const bands: AxisBand[] = specs.map(({ fixed, weight, ...s }) => {
    const band = { ...s, top: height, height: fixed + weight * rowHeight };
    height += band.height;
    return band;
  });
  const y = (minute: number) => {
    if (minute <= start) return 0;
    if (minute >= end) return height;
    const band = bands.find((b) => minute >= b.start && minute < b.end)!;
    return band.top + ((minute - band.start) / (band.end - band.start)) * band.height;
  };
  const minute = (position: number) => {
    if (position <= 0) return start;
    if (position >= height) return end;
    const band = bands.find((b) => position >= b.top && position < b.top + b.height)!;
    return band.start + ((position - band.top) / band.height) * (band.end - band.start);
  };
  return { bands, rowHeight, height, start, end, y, minute };
}
