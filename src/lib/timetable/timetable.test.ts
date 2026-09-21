import { describe, it, expect } from 'vitest';
import type { Course, ScheduleEntry, ScheduleException, TimeSlot } from '../../types';
import { PERIODS, periodSlot, customSlot, slotSegments } from './config';
import {
  addDays,
  nextClass,
  occurrences,
  sortCourses,
  weekDays,
  weekStart,
  type ScheduleData,
} from './occurrences';
import { layoutDay, overlap } from './layout';
const monday = '2026-01-05';
const course = (id = 'math'): Course => ({
  id,
  name: id,
  location: '六教6A201',
  color: '#6976cf',
  created_at: '',
});
function entry(
  id = 'rule',
  slots: TimeSlot[] = [periodSlot(2)],
  patch: Partial<ScheduleEntry> = {},
): ScheduleEntry {
  return {
    id,
    course_id: 'math',
    title: '',
    location: '',
    notes: '',
    color: '#6976cf',
    recurrence: 'weekly',
    weekday: 1,
    start_date: '2026-01-01',
    end_date: '2026-06-07',
    specific_date: null,
    created_at: '',
    slots,
    ...patch,
  };
}
function data(entries: ScheduleEntry[], exceptions: ScheduleException[] = []): ScheduleData {
  return { courses: [course(), course('physics')], entries, exceptions };
}
function exception(
  type: 'cancelled' | 'override',
  entry_id = 'rule',
  patch: Partial<ScheduleException> = {},
): ScheduleException {
  return {
    id: 'exception',
    entry_id,
    date: monday,
    exception_type: type,
    group_id: 'group',
    segments: type === 'override' ? [{ start_time: '18:00', end_time: '20:00' }] : [],
    ...patch,
  };
}
const times = (d: ScheduleData, day = monday) =>
  occurrences(d, day, day).map((o) => [o.start, o.end]);

describe('course long-term edits preserve dated exceptions', () => {
  it('keeps an override after changing weekday and date range', () => {
    const d = data(
      [entry('rule', [periodSlot(1)], { weekday: 3, start_date: '2026-02-01' })],
      [exception('override', 'rule', { location: '临时教室' })],
    );
    const actual = occurrences(d, monday, monday);
    expect(actual).toHaveLength(1);
    expect(actual[0].location).toBe('临时教室');
    expect(times(d)).toEqual([[1080, 1200]]);
    expect(nextClass('math', d, new Date(2026, 0, 5, 17))).toEqual(new Date(2026, 0, 5, 18));
  });
  it('retired rules generate only explicit overrides and still support next class', () => {
    const d = data(
      [entry('rule', [periodSlot(1)], { archived: true })],
      [exception('override', 'rule', { location: '' })],
    );
    expect(occurrences(d, monday, '2026-01-20')).toHaveLength(1);
    expect(occurrences(d, monday, monday)[0].location).toBe('');
    expect(nextClass('math', d, new Date(2026, 0, 5, 17))).toEqual(new Date(2026, 0, 5, 18));
    expect(nextClass('math', { ...d, exceptions: [] }, new Date(2026, 0, 5))).toBeNull();
  });
  it('keeps cancellations when regular times change', () => {
    const d = data([entry('rule', [periodSlot(6)])], [exception('cancelled')]);
    expect(times(d)).toEqual([]);
    expect(times(d, '2026-01-12')).toEqual([[1160, 1305]]);
  });
});
describe('single period configuration and merging', () => {
  it('has the exact six big periods and fourteen 45-minute small periods', () => {
    expect(PERIODS.map((p) => p.subperiods.length)).toEqual([2, 3, 2, 2, 2, 3]);
    expect(slotSegments(periodSlot(6))).toEqual([
      { start: 1160, end: 1205 },
      { start: 1210, end: 1255 },
      { start: 1260, end: 1305 },
    ]);
  });
  it('consecutive small periods 1+2 become one block', () => {
    expect(times(data([entry('a', [periodSlot(2, [1, 2])])]))).toEqual([[590, 685]]);
  });
  it('all three small periods become one block', () => {
    expect(times(data([entry('a', [periodSlot(2, [1, 2, 3])])]))).toEqual([[590, 735]]);
  });
  it('unselected means the whole big period', () => {
    expect(times(data([entry()]))).toEqual([[590, 735]]);
  });
  it('nonconsecutive 1+3 leave the middle slot free', () => {
    expect(times(data([entry('a', [periodSlot(2, [1, 3])])]))).toEqual([
      [590, 635],
      [690, 735],
    ]);
  });
  it('only small period 2 means 10:40–11:25', () => {
    expect(times(data([entry('a', [periodSlot(2, [2])])]))).toEqual([[640, 685]]);
  });
  it('same-course slots in adjacent big periods merge', () => {
    expect(times(data([entry('a', [periodSlot(1), periodSlot(2)])]))).toEqual([[480, 735]]);
  });
  it('Monday period 3 + period 4.1 is one 13:30–16:05 block', () => {
    expect(times(data([entry('a', [periodSlot(3), periodSlot(4, [1])])]))).toEqual([[810, 965]]);
  });
  it('merges adjacent weekly rules and retains both source ids for whole-instance edits', () => {
    const o = occurrences(
      data([entry('a', [periodSlot(3)]), entry('b', [periodSlot(4, [1])])]),
      monday,
      monday,
    );
    expect(o).toHaveLength(1);
    expect(o[0].entry_ids).toEqual(['a', 'b']);
    expect([o[0].start, o[0].end]).toEqual([810, 965]);
  });
  it('does not bridge lunch or dinner', () => {
    expect(
      times(data([entry('a', [periodSlot(2), periodSlot(3), periodSlot(5), periodSlot(6)])])),
    ).toHaveLength(4);
  });
  it('never merges different courses', () => {
    expect(
      times(
        data([
          entry('a', [periodSlot(3)]),
          entry('b', [periodSlot(4, [1])], { course_id: 'physics' }),
        ]),
      ),
    ).toHaveLength(2);
  });
  it('does not merge independent one-off instances of the same course', () => {
    const once = {
      recurrence: 'once' as const,
      weekday: null,
      start_date: null,
      end_date: null,
      specific_date: monday,
    };
    expect(
      times(
        data([
          entry('a', [customSlot('13:00', '14:00')], once),
          entry('b', [customSlot('14:00', '15:00')], once),
        ]),
      ),
    ).toHaveLength(2);
  });
  it('does not merge independent overrides', () => {
    const entries = [entry('a'), entry('b')];
    const ex = [
      exception('override', 'a', {
        group_id: 'a',
        segments: [{ start_time: '13:00', end_time: '14:00' }],
      }),
      exception('override', 'b', {
        group_id: 'b',
        segments: [{ start_time: '14:00', end_time: '15:00' }],
      }),
    ];
    expect(times(data(entries, ex))).toHaveLength(2);
  });
  it('batch override of a merged block renders once and preserves source ids', () => {
    const d = data(
      [entry('a'), entry('b')],
      [exception('override', 'a'), exception('override', 'b')],
    );
    const o = occurrences(d, monday, monday);
    expect(o).toHaveLength(1);
    expect(o[0].entry_ids).toEqual(['a', 'b']);
    expect(times(d)).toEqual([[1080, 1200]]);
  });
  it('custom intervals feed the same real-minute model', () => {
    expect(times(data([entry('a', [customSlot('14:10', '15:40')])]))).toEqual([[850, 940]]);
  });
});
describe('dated occurrences and next class', () => {
  it('generates only inside inclusive date range and on matching weekday', () => {
    const d = data([entry()]);
    expect(occurrences(d, '2025-12-29', '2026-01-06').map((o) => o.date)).toEqual([monday]);
    expect(occurrences(d, '2026-06-07', '2026-06-15')).toEqual([]);
    expect(times(d, '2026-06-01')).toHaveLength(1);
  });
  it('cancelled date disappears and adjacent weeks remain unchanged', () => {
    const d = data([entry()], [exception('cancelled')]);
    expect(times(d)).toEqual([]);
    expect(times(d, '2026-01-12')).toEqual([[590, 735]]);
    expect(d.entries[0].slots).toEqual([periodSlot(2)]);
  });
  it('override affects only the specified day', () => {
    const d = data([entry()], [exception('override')]);
    expect(times(d)).toEqual([[1080, 1200]]);
    expect(times(d, '2026-01-12')).toEqual([[590, 735]]);
  });
  it('one-off makeup only exists on that Saturday and never duplicates course', () => {
    const d = data([
      entry('makeup', [periodSlot(3)], {
        recurrence: 'once',
        weekday: null,
        start_date: null,
        end_date: null,
        specific_date: '2026-01-10',
      }),
    ]);
    expect(times(d, '2026-01-10')).toHaveLength(1);
    expect(times(d, '2026-01-17')).toHaveLength(0);
    expect(d.courses).toHaveLength(2);
  });
  it('next class skips cancellations', () => {
    expect(
      nextClass('math', data([entry()], [exception('cancelled')]), new Date(2026, 0, 5, 8)),
    ).toEqual(new Date(2026, 0, 12, 9, 50));
  });
  it('next class includes makeup and ignores standalone events', () => {
    const d = data([
      entry(),
      entry('makeup', [customSlot('08:00', '09:00')], {
        recurrence: 'once',
        weekday: null,
        start_date: null,
        end_date: null,
        specific_date: '2026-01-03',
      }),
      entry('event', [customSlot('07:00', '08:00')], {
        course_id: null,
        title: '讨论',
        recurrence: 'once',
        weekday: null,
        start_date: null,
        end_date: null,
        specific_date: '2026-01-02',
      }),
    ]);
    expect(nextClass('math', d, new Date(2026, 0, 1))).toEqual(new Date(2026, 0, 3, 8));
    expect(d.courses.map((c) => c.name)).not.toContain('讨论');
  });
  it('next class respects override time and does not return a later subperiod within an already started merged block', () => {
    expect(
      nextClass('math', data([entry()], [exception('override')]), new Date(2026, 0, 5, 10)),
    ).toEqual(new Date(2026, 0, 5, 18));
    expect(
      nextClass(
        'math',
        data([entry('a', [periodSlot(3)]), entry('b', [periodSlot(4, [1])])]),
        new Date(2026, 0, 5, 14),
      ),
    ).toEqual(new Date(2026, 0, 12, 13, 30));
  });
  it('searches beyond a fixed horizon and returns null after range ends', () => {
    const d = data([
      entry('a', [periodSlot(1)], { start_date: '2028-01-01', end_date: '2028-06-01' }),
    ]);
    expect(nextClass('math', d, new Date(2026, 0, 1))).toEqual(new Date(2028, 0, 3, 8));
    expect(nextClass('math', d, new Date(2029, 0, 1))).toBeNull();
  });
  it('sorts courses using makeup/exception-aware dates', () => {
    const d = data(
      [entry(), entry('p', [periodSlot(1)], { course_id: 'physics', weekday: 2 })],
      [exception('cancelled')],
    );
    expect(sortCourses(d.courses, d, new Date(2026, 0, 5)).map((c) => c.id)).toEqual([
      'physics',
      'math',
    ]);
  });
  it('week navigation changes actual dates and actual instances', () => {
    expect(weekStart('2026-01-11')).toBe(monday);
    expect(weekDays(monday)).toEqual([
      '2026-01-05',
      '2026-01-06',
      '2026-01-07',
      '2026-01-08',
      '2026-01-09',
      '2026-01-10',
      '2026-01-11',
    ]);
    const next = addDays(monday, 7);
    const d = data([entry()], [exception('cancelled')]);
    expect(occurrences(d, monday, addDays(monday, 6))).toHaveLength(0);
    expect(occurrences(d, next, addDays(next, 6))[0].date).toBe(next);
  });
});
describe('general interval collision layout', () => {
  const blocks = (ranges: [string, string][]) =>
    occurrences(
      data(
        ranges.map(([s, e], i) =>
          entry(String(i), [customSlot(s, e)], {
            course_id: i % 2 ? 'physics' : 'math',
            recurrence: 'once',
            weekday: null,
            start_date: null,
            end_date: null,
            specific_date: monday,
          }),
        ),
      ),
      monday,
      monday,
    );
  it('complete overlap uses separate clickable columns', () => {
    const o = layoutDay(
      blocks([
        ['09:00', '10:00'],
        ['09:00', '10:00'],
      ]),
    );
    expect(o.map((o) => o.column)).toEqual([0, 1]);
    expect(o.every((o) => o.columns === 2 && o.conflict)).toBe(true);
  });
  it('partial overlap is a conflict', () => {
    expect(
      layoutDay(
        blocks([
          ['09:00', '10:30'],
          ['10:00', '11:00'],
        ]),
      ).every((o) => o.columns === 2),
    ).toBe(true);
  });
  it('touching endpoints are not a conflict', () => {
    const o = layoutDay(
      blocks([
        ['09:00', '10:00'],
        ['10:00', '11:00'],
      ]),
    );
    expect(o.every((o) => o.columns === 1 && !o.conflict)).toBe(true);
    expect(overlap({ start: 1, end: 2 }, { start: 2, end: 3 })).toBe(false);
  });
  it('handles three or more nested conflicts', () => {
    const o = layoutDay(
      blocks([
        ['09:00', '12:00'],
        ['09:30', '11:00'],
        ['10:00', '10:30'],
        ['10:10', '10:20'],
      ]),
    );
    expect(new Set(o.map((o) => o.column)).size).toBe(4);
    expect(o.every((o) => o.columns === 4)).toBe(true);
  });
  it('reuses lanes in a chain without collision', () => {
    const o = layoutDay(
      blocks([
        ['09:00', '10:00'],
        ['09:30', '10:30'],
        ['10:00', '11:00'],
      ]),
    );
    expect(o.map((o) => o.column)).toEqual([0, 1, 0]);
    expect(o.every((o) => o.columns === 2)).toBe(true);
  });
  it('merges the course first and lays out conflicting event beside it', () => {
    const d = data([
      entry('a', [periodSlot(3), periodSlot(4, [1])]),
      entry('event', [customSlot('14:00', '16:00')], { course_id: null, title: '小组讨论' }),
    ]);
    const o = layoutDay(occurrences(d, monday, monday));
    expect(o).toHaveLength(2);
    expect(o[0].end).toBe(965);
    expect(o.every((o) => o.columns === 2)).toBe(true);
  });
});
