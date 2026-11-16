import { test, expect, chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

// Connects to a REAL Tauri WebView2, never an in-memory database substitute.
// Start the app with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222.
const prefix = `[验收-${Date.now()}]`;
const key = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const now = new Date();
const day = (n) => {
  const d = new Date(now);
  d.setDate(d.getDate() + n);
  return key(d);
};
let browser, page;
const invoke = (command, args = {}) =>
  page.evaluate(
    ([name, payload]) => window.__TAURI_INTERNALS__.invoke(name, payload),
    [command, args],
  );
test.beforeAll(async () => {
  browser = await chromium.connectOverCDP(process.env.STUDY_DESK_CDP || 'http://127.0.0.1:9222');
  page = browser.contexts()[0].pages()[0];
});
test.afterAll(async () => {
  if (page && !process.env.STUDY_DESK_KEEP_TEST_DATA) {
    const s = await invoke('snapshot');
    for (const c of s.courses.filter((c) => c.name.startsWith(prefix)))
      await invoke('delete_item', { kind: 'course', id: c.id });
    await page.reload();
  }
  await browser?.close();
});
test('真实桌面：课程、任务、考试、主题与数据库闭环', async () => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.reload();
  await expect(page.getByRole('heading', { name: '学习概览', exact: true })).toBeVisible();
  const before = await page.locator('.clock').textContent();
  await expect.poll(() => page.locator('.clock').textContent()).not.toBe(before);
  await expect(page.locator('.calendar-day.today')).toHaveCount(1);
  await page.getByRole('button', { name: '下个月', exact: true }).click();
  await page.getByRole('button', { name: '今天', exact: true }).click();
  await page.getByRole('button', { name: '我的课程' }).click();
  async function addCourse(name) {
    await page.getByRole('button', { name: '添加课程', exact: true }).click();
    await page.getByLabel('课程名称').fill(name);
    await page.getByLabel('上课地点').fill('STUDY 101');
    await page.getByRole('button', { name: '保存课程', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: '我的课程' }).click();
  }
  const math = prefix + '线性代数',
    cs = prefix + '数据结构',
    free = prefix + '自主阅读';
  await addCourse(free);
  await addCourse(cs);
  await addCourse(math);
  const card = page
    .locator('.course-card')
    .filter({ has: page.getByRole('button', { name: `编辑课程 ${math}`, exact: true }) });
  await page.getByRole('button', { name: `编辑课程 ${math}`, exact: true }).click();
  await page.getByLabel('上课地点').fill('MATH 201');
  await page.getByRole('dialog').locator('button[type=submit], button.primary').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await card.locator('.course-toggle').click();
  async function addTask(title, date, type = 'review') {
    const addLabels = {
      review: '添加课后复习',
      homework: '添加作业',
      exam_prep: '添加考试准备',
    };
    await card.getByRole('button', { name: addLabels[type], exact: true }).click();
    await page.getByLabel('任务名称').fill(title);
    await page.getByLabel('任务类型').selectOption(type);
    if (date) await page.getByLabel('截止日期（可选）').fill(date);
    await page.getByRole('button', { name: '保存任务', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await addTask('整理课堂笔记', day(0));
  await addTask('完成习题', day(-1), 'homework');
  await addTask('拓展阅读', null, 'exam_prep');
  await expect(card.locator('.task-title').first()).toHaveText('完成习题');
  await expect(card.locator('.overdue')).toContainText('已逾期');
  await card.getByRole('button', { name: '编辑任务 整理课堂笔记', exact: true }).click();
  await page.getByLabel('任务名称').fill('复习矩阵运算');
  await page.getByRole('button', { name: '保存任务', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: '学习概览', exact: true }).click();
  await expect(page.getByText('复习矩阵运算', { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: '完成任务 复习矩阵运算', exact: true }).click();
  await expect(page.getByText('复习矩阵运算', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '我的课程' }).click();
  await card.locator('.course-toggle').click();
  await expect(card.getByText('复习矩阵运算', { exact: true })).toHaveCount(0);
  await card.getByRole('button', { name: /查看已完成任务/ }).click();
  await card.getByRole('checkbox', { name: '恢复任务 复习矩阵运算', exact: true }).click();
  await expect(
    card.getByRole('checkbox', { name: '完成任务 复习矩阵运算', exact: true }),
  ).toBeVisible();
  await card.getByRole('button', { name: '删除任务 拓展阅读', exact: true }).click();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(card.getByText('拓展阅读', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: '删除任务 拓展阅读', exact: true }).click();
  await page.getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(card.getByText('拓展阅读', { exact: true })).toHaveCount(0);
  async function addExam(name, offset) {
    await card.getByRole('button', { name: '添加考试', exact: true }).click();
    await page.getByLabel('考试名称').fill(name);
    await page.getByLabel('考试日期').fill(day(offset));
    await page.getByLabel('备注').fill('教学楼 A201 · 携带学生证');
    await page.getByRole('button', { name: '保存考试', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await addExam('期末考试', 25);
  await addExam('随堂测验', 3);
  await addExam('临时考试', 8);
  await card.getByRole('button', { name: '编辑考试 随堂测验', exact: true }).click();
  await page.getByLabel('考试名称').fill('期中测验');
  await page.getByLabel('考试日期').fill(day(2));
  await page.getByRole('button', { name: '保存考试', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await card.getByRole('button', { name: '删除考试 临时考试', exact: true }).click();
  await page.getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(card.getByText('临时考试', { exact: true })).toHaveCount(0);
  await card.locator('.course-toggle').click();
  await expect(card.locator('.course-content')).toHaveCount(0);
  await card.locator('.course-toggle').click();
  await page.getByRole('button', { name: `删除课程 ${free}`, exact: true }).click();
  await page.getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(page.getByRole('button', { name: `编辑课程 ${free}`, exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '浅色', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.screenshot({ path: 'test-results/courses-light.png', fullPage: true });
  await page.getByRole('button', { name: '深色', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.screenshot({ path: 'test-results/courses-dark.png', fullPage: true });
  await page.getByRole('button', { name: '学习概览', exact: true }).click();
  const examNames = await page.locator('.exam-row h3').allTextContents();
  expect(examNames.indexOf('期中测验')).toBeLessThan(examNames.indexOf('期末考试'));
  await page.screenshot({ path: 'test-results/dashboard-dark.png', fullPage: true });
  await page.getByRole('button', { name: '浅色', exact: true }).click();
  await page.screenshot({ path: 'test-results/dashboard-light.png', fullPage: true });
  const s = await invoke('snapshot');
  const c = s.courses.find((c) => c.name === math);
  expect(c.location).toBe('MATH 201');
  expect(s.tasks.filter((t) => t.course_id === c.id)).toHaveLength(2);
  expect(s.exams.filter((e) => e.course_id === c.id)).toHaveLength(2);
  expect(s.database_path).toMatch(/com\.studydesk\.app.*study-desk\.sqlite3/);
  mkdirSync('test-results', { recursive: true });
  writeFileSync(
    'test-results/desktop-fixture.json',
    JSON.stringify({ prefix, course: c, snapshot: s }, null, 2),
  );
  await page.getByRole('button', { name: '数据保存在本机' }).click();
  await expect(page.getByRole('dialog')).toContainText('backups');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errors).toEqual([]);
});
