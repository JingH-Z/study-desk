import { test, expect, chromium } from '@playwright/test';

let browser, page;
const prefix = `[任务验收-${Date.now()}]`;
const day = (offset) => {
  const value = new Date();
  value.setDate(value.getDate() + offset);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};
const invoke = (name, args = {}) =>
  page.evaluate(
    ([command, payload]) => window.__TAURI_INTERNALS__.invoke(command, payload),
    [name, args],
  );

test.beforeAll(async () => {
  browser = await chromium.connectOverCDP(process.env.STUDY_DESK_CDP || 'http://127.0.0.1:9222');
  page = browser.contexts()[0].pages()[0];
});

test.afterAll(async () => {
  if (page) {
    const snapshot = await invoke('snapshot');
    for (const task of snapshot.tasks.filter((item) => item.title.includes(prefix))) {
      await invoke('delete_item', { kind: 'task', id: task.id });
    }
    for (const course of snapshot.courses.filter((item) => item.name === prefix)) {
      await invoke('delete_item', { kind: 'course', id: course.id });
    }
    await page.reload();
  }
  await browser?.close();
});

test('课程三类待办、课程外任务、全部时间线与原地逾期列表', async () => {
  const before = await invoke('snapshot');
  await invoke('save_course', {
    course: {
      id: null,
      name: prefix,
      location: 'A101',
      color: '#6976cf',
      created_at: '',
    },
  });
  const course = (await invoke('snapshot')).courses.find((item) => item.name === prefix);
  const courseTasks = [
    ['作业事项', 'homework', 2],
    ['复习事项', 'review', 10],
    ['考试准备事项', 'exam_prep', 45],
    ['逾期事项', 'homework', -2],
  ];
  for (const [title, type, offset] of courseTasks) {
    await invoke('save_task', {
      task: {
        id: null,
        course_id: course.id,
        title: title + prefix,
        type,
        due_date: day(offset),
        completed_at: null,
        pinned: false,
      },
    });
  }
  await invoke('save_task', {
    task: {
      id: null,
      course_id: null,
      title: '课程外事项' + prefix,
      type: 'other',
      due_date: day(20),
      completed_at: null,
      pinned: false,
    },
  });
  await page.reload();

  const dashboard = page.locator('.upcoming-task-panel');
  await expect(dashboard.getByRole('heading', { name: /全部待办/ })).toBeVisible();
  await expect(dashboard).toContainText('考试准备事项');
  await expect(dashboard).toContainText('课程外事项');
  await expect(dashboard).not.toContainText('逾期事项');
  await dashboard.getByRole('button', { name: /逾期任务/ }).click();
  await expect(dashboard).toContainText('逾期事项');
  expect(
    await dashboard
      .locator('.dashboard-task-scroll')
      .evaluate((element) => getComputedStyle(element).overflowY),
  ).toBe('auto');

  await page
    .locator('.sidebar nav')
    .getByRole('button', { name: /任务清单/ })
    .click();
  await expect(page.getByRole('heading', { name: /任务清单/ })).toBeVisible();
  for (const title of ['课程外任务', '作业', '课后复习', '考试准备']) {
    await expect(
      page.locator('.task-lane').getByRole('heading', { name: new RegExp(title) }),
    ).toBeVisible();
  }
  await expect(page.locator('.task-lane').filter({ hasText: '课程外任务' })).toContainText(
    '课程外事项',
  );
  await page
    .locator('.overdue-panel')
    .getByRole('button', { name: /逾期任务/ })
    .click();
  await expect(page.locator('.overdue-panel')).toContainText('逾期事项');
  const laneOverflow = await page
    .locator('.task-lane .task-scroll-list')
    .first()
    .evaluate((element) => getComputedStyle(element).overflowY);
  expect(laneOverflow).toBe('auto');

  await page.getByRole('button', { name: /我的课程/ }).click();
  const card = page.locator('.course-card').filter({ hasText: prefix });
  await card.locator('.course-toggle').click();
  for (const title of ['作业', '课后复习', '考试准备']) {
    await expect(card.locator('.course-task-lane').filter({ hasText: title })).toBeVisible();
  }
  await expect(card.locator('.course-task-lane').filter({ hasText: '作业' })).toContainText(
    '作业事项',
  );
  await expect(card.locator('.course-task-lane').filter({ hasText: '课后复习' })).toContainText(
    '复习事项',
  );
  await expect(card.locator('.course-task-lane').filter({ hasText: '考试准备' })).toContainText(
    '考试准备事项',
  );

  const saved = await invoke('snapshot');
  const standalone = saved.tasks.find((item) => item.title === '课程外事项' + prefix);
  expect(standalone.course_id).toBeNull();
  expect(standalone.due_date).toBe(day(20));

  for (const task of saved.tasks.filter((item) => item.title.includes(prefix))) {
    await invoke('delete_item', { kind: 'task', id: task.id });
  }
  await invoke('delete_item', { kind: 'course', id: course.id });
  const after = await invoke('snapshot');
  for (const field of ['courses', 'tasks', 'exams', 'entries', 'exceptions']) {
    expect(after[field]).toEqual(before[field]);
  }
});
