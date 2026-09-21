import { test, expect, chromium } from '@playwright/test';
let browser, page;
const prefix = `[任务验收-${Date.now()}]`;
const day = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const invoke = (name, args = {}) =>
  page.evaluate(([n, a]) => window.__TAURI_INTERNALS__.invoke(n, a), [name, args]);
test.beforeAll(async () => {
  browser = await chromium.connectOverCDP(process.env.STUDY_DESK_CDP || 'http://127.0.0.1:9222');
  page = browser.contexts()[0].pages()[0];
});
test.afterAll(async () => {
  if (page) {
    const s = await invoke('snapshot');
    for (const c of s.courses.filter((c) => c.name === prefix))
      await invoke('delete_item', { kind: 'course', id: c.id });
    await page.reload();
  }
  await browser?.close();
});
test('近7天边界、长期任务置顶、完成恢复和加大面板', async () => {
  const before = await invoke('snapshot');
  await invoke('save_course_plan', {
    course: { id: null, name: prefix, location: 'A101', color: '#6976cf' },
    rules: [
      {
        id: null,
        course_id: null,
        title: '',
        location: '',
        notes: '',
        color: '#6976cf',
        recurrence: 'weekly',
        weekday: 1,
        start_date: day(0),
        end_date: day(120),
        specific_date: null,
        slots: [
          {
            time_mode: 'period',
            period_number: 1,
            selected_subperiods: [],
            start_time: null,
            end_time: null,
          },
        ],
      },
    ],
  });
  const course = (await invoke('snapshot')).courses.find((c) => c.name === prefix);
  for (const [title, offset] of [
    ['今天的练习', 0],
    ['第7天复习', 6],
    ['第8天作业', 7],
    ['逾期练习', -1],
    ['论文长期规划', 45],
    ['无期限阅读', null],
  ]) {
    await invoke('save_task', {
      task: {
        id: null,
        course_id: course.id,
        title: title + prefix,
        type: 'review',
        due_date: offset === null ? null : day(offset),
        completed_at: null,
        pinned: false,
      },
    });
  }
  await page.reload();
  const panel = page.locator('.upcoming-task-panel');
  await expect(panel.getByRole('heading', { name: /近 7 天任务/ })).toBeVisible();
  await expect(panel.locator('.task-row').filter({ hasText: prefix })).toHaveCount(2);
  await expect(panel).toContainText('今天的练习');
  await expect(panel).toContainText('第7天复习');
  await expect(panel).not.toContainText('第8天作业');
  await expect(panel).not.toContainText('论文长期规划');
  await expect(panel.locator('.overdue-note')).toBeVisible();
  const longTitle = '论文长期规划' + prefix;
  const card = page
    .locator('.course-card')
    .filter({ has: page.getByRole('button', { name: `编辑课程 ${prefix}`, exact: true }) });
  const openCourse = async () => {
    await page.getByRole('button', { name: '我的课程' }).click();
    await card.locator('.course-toggle').click();
  };
  await openCourse();
  await card.getByRole('button', { name: `置顶任务 ${longTitle}`, exact: true }).click();
  await expect(
    card.getByRole('button', { name: `取消置顶任务 ${longTitle}`, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '学习概览', exact: true }).click();
  await expect(panel.locator('.task-row').filter({ hasText: prefix }).first()).toContainText(
    '论文长期规划',
  );
  await panel.getByRole('checkbox', { name: `完成任务 ${longTitle}`, exact: true }).click();
  await expect(panel).not.toContainText('论文长期规划');
  await openCourse();
  await card.getByRole('button', { name: /查看已完成任务/ }).click();
  await card.getByRole('checkbox', { name: `恢复任务 ${longTitle}`, exact: true }).click();
  await card.getByRole('button', { name: `编辑任务 ${longTitle}`, exact: true }).click();
  await expect(page.getByLabel('置顶任务', { exact: true })).toBeChecked();
  await page.getByLabel('截止日期（可选）').fill(day(60));
  await page.getByRole('button', { name: '保存任务', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await card.getByRole('button', { name: '添加任务', exact: true }).click();
  await page.getByLabel('任务名称').fill('持续阅读计划' + prefix);
  await page.getByLabel('置顶任务', { exact: true }).check();
  await page.getByRole('button', { name: '保存任务', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(panel.locator('.task-row').filter({ hasText: prefix })).toHaveCount(4);
  const saved = (await invoke('snapshot')).tasks.find((t) => t.title === longTitle);
  expect(saved.pinned).toBe(true);
  expect(saved.completed).toBe(false);
  expect(saved.due_date).toBe(day(60));
  await panel.getByRole('button', { name: `取消置顶任务 ${longTitle}`, exact: true }).click();
  await expect(panel).not.toContainText('论文长期规划');
  await expect(panel).toContainText('持续阅读计划');
  const geometry = await panel.evaluate((el) => {
    const r = el.getBoundingClientRect(),
      parent = el.parentElement.parentElement;
    return {
      height: r.height,
      width: r.width,
      right: parent.lastElementChild.getBoundingClientRect().width,
      first: el.parentElement.firstElementChild === el,
      row: el.querySelector('.task-row').getBoundingClientRect().height,
    };
  });
  expect(geometry.height).toBeGreaterThanOrEqual(360);
  expect(geometry.width / geometry.right).toBeGreaterThan(1.5);
  expect(geometry.first).toBe(true);
  expect(geometry.row).toBeGreaterThanOrEqual(76);
  for (const [theme, name] of [
    ['浅色', 'light'],
    ['深色', 'dark'],
  ]) {
    await page.getByRole('button', { name: theme, exact: true }).click();
    await panel.screenshot({ path: `test-results/upcoming-tasks-${name}.png` });
  }
  await page.getByRole('button', { name: '浅色', exact: true }).click();
  await invoke('delete_item', { kind: 'course', id: course.id });
  const after = await invoke('snapshot');
  for (const field of ['courses', 'tasks', 'exams', 'entries', 'exceptions'])
    expect(after[field]).toEqual(before[field]);
});
