import type { Task } from '../types';
export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function parseDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function daysUntil(value: string, now = new Date()): number {
  const d = parseDate(value);
  return Math.round(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
      Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) /
      86400000,
  );
}
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      Number(!!b.pinned) - Number(!!a.pinned) ||
      (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') ||
      a.created_at.localeCompare(b.created_at),
  );
}
export function upcomingTasks(tasks: Task[], now = new Date()): Task[] {
  return sortTasks(
    tasks.filter((task) => {
      if (task.completed) return false;
      if (task.pinned) return true;
      if (!task.due_date) return false;
      const days = daysUntil(task.due_date, now);
      return days >= 0 && days < 7;
    }),
  );
}
export function classLabel(value: Date | null, now = new Date()): string {
  if (!value) return '尚未安排上课时间';
  const days = daysUntil(dateKey(value), now);
  return `${days === 0 ? '今天' : days === 1 ? '明天' : value.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short' })} ${value.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}
export function shortDate(value: string): string {
  return parseDate(value).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
}
