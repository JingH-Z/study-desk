import { describe, it, expect } from 'vitest';
import { daysUntil, sortTasks, dateKey, upcomingTasks } from './dates';
import type { Task } from '../types';

describe('upcoming tasks and long-term pins', () => {
  const task = (id: string, due_date: string | null, pinned = false, completed = false): Task => ({
    id,
    course_id: 'course',
    title: id,
    type: 'review',
    due_date,
    pinned,
    completed,
    created_at: id,
    completed_at: null,
  });
  const now = new Date(2026, 8, 21, 23, 59);
  it('includes today through day six, excludes day seven, overdue and undated unpinned tasks', () => {
    const tasks = [
      task('today', '2026-09-21'),
      task('six', '2026-09-27'),
      task('seven', '2026-09-28'),
      task('past', '2026-09-20'),
      task('undated', null),
    ];
    expect(upcomingTasks(tasks, now).map((t) => t.id)).toEqual(['today', 'six']);
  });
  it('puts pins first regardless of deadline, excludes completed pins and removes unpinned distant tasks', () => {
    const tasks = [
      task('today', '2026-09-21'),
      task('future', '2027-01-01', true),
      task('undated', null, true),
      task('past', '2026-09-20', true),
      task('done', '2027-01-01', true, true),
    ];
    expect(upcomingTasks(tasks, now).map((t) => t.id)).toEqual([
      'past',
      'future',
      'undated',
      'today',
    ]);
    expect(
      upcomingTasks(
        tasks.map((t) => ({ ...t, pinned: false })),
        now,
      ).map((t) => t.id),
    ).toEqual(['today']);
  });
  it('handles the seven-day window across month and year boundaries', () => {
    expect(
      upcomingTasks(
        [task('included', '2027-01-04'), task('excluded', '2027-01-05')],
        new Date(2026, 11, 29),
      ).map((t) => t.id),
    ).toEqual(['included']);
  });
});
describe('calendar days', () => {
  it('uses local dates rather than 24-hour intervals', () => {
    expect(daysUntil('2026-09-22', new Date(2026, 8, 21, 23, 59))).toBe(1);
    expect(daysUntil('2026-09-21', new Date(2026, 8, 21, 23, 59))).toBe(0);
    expect(daysUntil('2026-09-20', new Date(2026, 8, 21))).toBe(-1);
  });
  it('handles leap year and DST-adjacent dates', () => {
    expect(daysUntil('2024-03-01', new Date(2024, 1, 28, 23))).toBe(2);
    expect(daysUntil('2026-03-09', new Date(2026, 2, 7, 23))).toBe(2);
    expect(dateKey(new Date(2026, 0, 1))).toBe('2026-01-01');
  });
  it('puts overdue first, then dated tasks, then undated', () => {
    const tasks = [
      { id: 'a', due_date: null, created_at: '1' },
      { id: 'b', due_date: '2026-10-01', created_at: '2' },
      { id: 'c', due_date: '2026-09-01', created_at: '3' },
    ] as Task[];
    expect(sortTasks(tasks).map((t) => t.id)).toEqual(['c', 'b', 'a']);
  });
});
