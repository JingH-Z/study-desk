import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Run seed, close/reopen the release EXE, then run check. Only this fixture is removed.
const mode = process.argv[2];
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
assert.ok(['seed', 'check'].includes(mode));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9223');
const page = browser.contexts()[0].pages()[0];
await page.waitForSelector('.version');
assert.ok((await page.locator('.version').textContent()).includes(version));
const invoke = (name, args = {}) =>
  page.evaluate(([n, a]) => window.__TAURI_INTERNALS__.invoke(n, a), [name, args]);
const business = ({ courses, tasks, exams, entries, exceptions }) => ({
  courses,
  tasks,
  exams,
  entries,
  exceptions,
});
const file = 'test-results/release-restart-fixture.json';
try {
  if (mode === 'seed') {
    const before = business(await invoke('snapshot'));
    const prefix = `[release-${Date.now()}]`;
    const rule = {
      id: null,
      course_id: null,
      title: '',
      location: '',
      notes: '',
      color: '#6976cf',
      recurrence: 'weekly',
      weekday: 1,
      start_date: '2026-09-21',
      end_date: '2027-01-10',
      specific_date: null,
      slots: [
        {
          time_mode: 'period',
          period_number: 3,
          selected_subperiods: [],
          start_time: null,
          end_time: null,
        },
      ],
    };
    await invoke('save_course_plan', {
      course: { id: null, name: prefix, location: 'A414', color: '#6976cf' },
      rules: [rule, { ...rule, weekday: 3 }],
    });
    let s = await invoke('snapshot');
    const course = s.courses.find((c) => c.name === prefix);
    const entries = s.entries.filter((e) => e.course_id === course.id);
    await invoke('set_exception', {
      entryIds: [entries.find((e) => e.weekday === 1).id],
      day: '2026-09-21',
      kind: 'override',
      segments: [{ start_time: '18:00', end_time: '20:00' }],
      location: 'B202',
    });
    await invoke('save_task', {
      task: {
        id: null,
        course_id: course.id,
        title: prefix + 'task',
        type: 'review',
        due_date: '2026-09-22',
        completed_at: null,
        pinned: true,
      },
    });
    await invoke('save_exam', {
      exam: {
        id: null,
        course_id: course.id,
        name: prefix + 'exam',
        exam_date: '2026-10-01',
        notes: '',
      },
    });
    await invoke('save_entry', {
      entry: {
        ...rule,
        recurrence: 'once',
        weekday: null,
        start_date: null,
        end_date: null,
        specific_date: '2026-09-26',
        title: prefix + 'event',
        location: 'Library',
      },
    });
    s = await invoke('snapshot');
    const eventId = s.entries.find((e) => e.title === prefix + 'event').id;
    writeFileSync(
      file,
      JSON.stringify({ before, expected: business(s), courseId: course.id, eventId }, null, 2),
    );
    console.log(
      'Release seed saved: course, weekly rules, dated override/location, task, exam and standalone event.',
    );
  } else {
    const fixture = JSON.parse(readFileSync(file, 'utf8'));
    const actual = await invoke('snapshot');
    assert.deepEqual(business(actual), fixture.expected);
    assert.equal(actual.backup_warning, null);
    await invoke('delete_item', { kind: 'course', id: fixture.courseId });
    await invoke('delete_item', { kind: 'entry', id: fixture.eventId });
    assert.deepEqual(business(await invoke('snapshot')), fixture.before);
    await page.reload();
    await page.getByRole('button', { name: '课表', exact: true }).click();
    assert.equal(await page.locator('.lesson-label').count(), 14);
    assert.ok(
      await page.locator('.timetable-scroll').evaluate((e) => e.scrollHeight <= e.clientHeight + 1),
    );
    writeFileSync(
      'test-results/release-restart-result.json',
      JSON.stringify(
        {
          version,
          persistence: 'passed',
          backupWarning: actual.backup_warning,
          originalDataPreserved: true,
          fixtureCleaned: true,
          databasePath: actual.database_path,
        },
        null,
        2,
      ),
    );
    console.log(
      'PASS: exact snapshot survived release restart; backup reports no warning; original data restored after fixture-only cleanup.',
    );
  }
} finally {
  await browser.close();
}
