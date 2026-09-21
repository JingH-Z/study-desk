import type { Occurrence } from '../../types';
export interface PlacedOccurrence extends Occurrence {
  column: number;
  columns: number;
  conflict: boolean;
}
export function overlap(
  a: Pick<Occurrence, 'start' | 'end'>,
  b: Pick<Occurrence, 'start' | 'end'>,
) {
  return a.start < b.end && b.start < a.end;
}
// Connected overlap groups use greedy interval colouring. End==start frees a lane.
export function layoutDay(items: Occurrence[]): PlacedOccurrence[] {
  const sorted = [...items].sort(
    (a, b) => a.start - b.start || a.end - b.end || a.key.localeCompare(b.key),
  );
  const result: PlacedOccurrence[] = [];
  let group: Occurrence[] = [],
    end = -1;
  function flush() {
    const laneEnds: number[] = [];
    const placed = group.map((item) => {
      let column = laneEnds.findIndex((e) => e <= item.start);
      if (column < 0) column = laneEnds.length;
      laneEnds[column] = item.end;
      return {
        ...item,
        column,
        columns: 0,
        conflict: group.some((other) => other.key !== item.key && overlap(item, other)),
      };
    });
    result.push(...placed.map((item) => ({ ...item, columns: laneEnds.length })));
    group = [];
  }
  for (const item of sorted) {
    if (group.length && item.start >= end) flush();
    group.push(item);
    end = group.length === 1 ? item.end : Math.max(end, item.end);
  }
  flush();
  return result;
}
