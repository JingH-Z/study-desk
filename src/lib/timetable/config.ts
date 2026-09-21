import periods from './periods.json';
import type { TimeSlot } from '../../types';
export const PERIODS = periods;
export const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};
export const clockTime = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const SCHOOL_SLICES = PERIODS.flatMap((p) =>
  p.subperiods.map(([start, end], i) => ({
    period: p.number,
    subperiod: i + 1,
    start: minutes(start),
    end: minutes(end),
  })),
);
export function periodSlot(number = 1, selected: number[] = []): TimeSlot {
  return {
    time_mode: 'period',
    period_number: number,
    selected_subperiods: selected,
    start_time: null,
    end_time: null,
  };
}
export function customSlot(start = '09:00', end = '10:00'): TimeSlot {
  return {
    time_mode: 'custom',
    period_number: null,
    selected_subperiods: [],
    start_time: start,
    end_time: end,
  };
}
export function slotSegments(slot: TimeSlot): { start: number; end: number }[] {
  if (slot.time_mode === 'custom') {
    const valid = (t: string | null) => t !== null && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
    if (!valid(slot.start_time) || !valid(slot.end_time)) return [];
    const start = minutes(slot.start_time!),
      end = minutes(slot.end_time!);
    return end > start ? [{ start, end }] : [];
  }
  const p = PERIODS.find((p) => p.number === slot.period_number);
  if (!p) return [];
  return p.subperiods.flatMap(([s, e], i) =>
    !slot.selected_subperiods.length || slot.selected_subperiods.includes(i + 1)
      ? [{ start: minutes(s), end: minutes(e) }]
      : [],
  );
}
// Only real neighbouring teaching slices bridge a school break (never lunch/dinner).
export function teachingAdjacent(end: number, start: number): boolean {
  if (start === end) return true;
  return SCHOOL_SLICES.some(
    (s, i) => s.end === end && SCHOOL_SLICES[i + 1]?.start === start && start - end <= 15,
  );
}
export function slotLabel(slot: TimeSlot): string {
  if (slot.time_mode === 'custom') return `${slot.start_time}–${slot.end_time}`;
  const selected = slot.selected_subperiods.length
    ? `小节 ${[...slot.selected_subperiods].sort().join('、')}`
    : '全部小节';
  return `第${slot.period_number}大节 · ${selected}`;
}
