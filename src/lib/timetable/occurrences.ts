import type { Course, Occurrence, ScheduleEntry, Snapshot } from '../../types';
import { dateKey, parseDate } from '../dates';
import { clockTime, minutes, slotSegments, teachingAdjacent } from './config';
export type ScheduleData = Pick<Snapshot, 'courses' | 'entries' | 'exceptions'>;
export function addDays(day: string, n: number): string {
  const d = parseDate(day);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}
export function weekStart(day: string): string {
  const d = parseDate(day);
  return addDays(day, -(d.getDay() + 6) % 7);
}
export function weekDays(day: string): string[] {
  const monday = weekStart(day);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
export function occursOn(e: ScheduleEntry, day: string): boolean {
  if (e.archived) return false;
  return e.recurrence === 'once'
    ? e.specific_date === day
    : !!e.start_date &&
        !!e.end_date &&
        day >= e.start_date &&
        day <= e.end_date &&
        parseDate(day).getDay() === e.weekday;
}
export function mergeOccurrences(parts: Occurrence[]): Occurrence[] {
  const groups = new Map<string, Occurrence[]>();
  for (const p of parts) {
    const key = `${p.date}|${p.merge_key}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const out: Occurrence[] = [];
  for (const values of groups.values()) {
    const sorted = [...values].sort(
      (a, b) => a.start - b.start || a.end - b.end || a.key.localeCompare(b.key),
    );
    let current: Occurrence | undefined;
    for (const p of sorted) {
      if (current && (p.start <= current.end || teachingAdjacent(current.end, p.start))) {
        current.end = Math.max(current.end, p.end);
        current.entry_ids = [...new Set([...current.entry_ids, ...p.entry_ids])].sort();
        current.key = `${current.date}|${current.merge_key}|${current.start}`;
      } else {
        current = { ...p, entry_ids: [...p.entry_ids] };
        out.push(current);
      }
    }
  }
  return out.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.start - b.start ||
      a.end - b.end ||
      a.key.localeCompare(b.key),
  );
}
export function occurrences(data: ScheduleData, from: string, to: string): Occurrence[] {
  const parts: Occurrence[] = [];
  const courses = new Map(data.courses.map((c) => [c.id, c]));
  const exceptions = new Map(data.exceptions.map((e) => [`${e.entry_id}|${e.date}`, e]));
  const finalTime = parseDate(to).getTime();
  for (
    let cursor = parseDate(from);
    cursor.getTime() <= finalTime;
    cursor.setDate(cursor.getDate() + 1)
  ) {
    const day = dateKey(cursor);
    for (const entry of data.entries) {
      const exception = exceptions.get(`${entry.id}|${day}`);
      if (!exception && !occursOn(entry, day)) continue;
      if (exception?.exception_type === 'cancelled') continue;
      const course = entry.course_id ? courses.get(entry.course_id) : null;
      if (entry.course_id && !course) continue;
      const origin = exception ? 'override' : entry.recurrence;
      const mergeKey = exception
        ? `override:${exception.group_id}`
        : entry.recurrence === 'once'
          ? `once:${entry.id}`
          : course
            ? `course:${course.id}:${entry.location || course.location}:${entry.notes}`
            : `event:${entry.id}`;
      const segments = exception
        ? exception.segments.map((s) => ({
            start: minutes(s.start_time),
            end: minutes(s.end_time),
          }))
        : entry.slots.flatMap(slotSegments);
      for (const [i, s] of segments.entries())
        parts.push({
          key: `${day}|${entry.id}|${i}`,
          date: day,
          course_id: entry.course_id,
          title: course?.name ?? entry.title,
          location: exception?.location ?? (entry.location || course?.location || ''),
          notes: entry.notes,
          color: course?.color ?? entry.color,
          start: s.start,
          end: s.end,
          entry_ids: [entry.id],
          origin,
          merge_key: mergeKey,
        });
    }
  }
  return mergeOccurrences(parts);
}
export function occurrenceDate(o: Occurrence): Date {
  const d = parseDate(o.date);
  d.setHours(Math.floor(o.start / 60), o.start % 60, 0, 0);
  return d;
}
// No arbitrary 30/365-day horizon: inspect each rule's first viable date and explicit dates.
export function nextClass(courseId: string, data: ScheduleData, now = new Date()): Date | null {
  const today = dateKey(now),
    dates = new Set<string>();
  const entries = data.entries.filter((e) => e.course_id === courseId);
  for (const x of data.exceptions) {
    if (
      x.exception_type === 'override' &&
      x.date >= today &&
      entries.some((e) => e.id === x.entry_id)
    )
      dates.add(x.date);
  }
  for (const e of entries) {
    if (e.archived) continue;
    if (e.recurrence === 'once') {
      if (e.specific_date && e.specific_date >= today) dates.add(e.specific_date);
      continue;
    }
    let day = e.start_date! > today ? e.start_date! : today;
    day = addDays(day, (e.weekday! - parseDate(day).getDay() + 7) % 7);
    const exceptionCount = data.exceptions.filter((x) => x.entry_id === e.id).length;
    for (let i = 0; i < exceptionCount + 2 && day <= e.end_date!; i++, day = addDays(day, 7)) {
      const viable = occurrences(data, day, day).some(
        (o) => o.entry_ids.includes(e.id) && occurrenceDate(o).getTime() >= now.getTime(),
      );
      if (viable) {
        dates.add(day);
        break;
      }
    }
  }
  let best: Date | null = null;
  for (const day of dates)
    for (const o of occurrences(data, day, day)) {
      if (o.course_id !== courseId) continue;
      const d = occurrenceDate(o);
      if (d >= now && (!best || d < best)) best = d;
    }
  return best;
}
export function sortCourses(courses: Course[], data: ScheduleData, now = new Date()): Course[] {
  const next = new Map(
    courses.map((c) => [c.id, nextClass(c.id, data, now)?.getTime() ?? Infinity]),
  );
  return [...courses].sort(
    (a, b) => next.get(a.id)! - next.get(b.id)! || a.name.localeCompare(b.name, 'zh-CN'),
  );
}
export function occurrenceTime(o: Occurrence): string {
  return `${clockTime(o.start)}–${clockTime(o.end)}`;
}
