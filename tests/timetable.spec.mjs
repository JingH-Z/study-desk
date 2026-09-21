import { test, expect, chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
let browser, page;
const prefix = `[紧凑验收-${Date.now()}]`;
const invoke = (name, args = {}) =>
  page.evaluate(([n, a]) => window.__TAURI_INTERNALS__.invoke(n, a), [name, args]);
test.beforeAll(async () => {
  browser = await chromium.connectOverCDP(process.env.STUDY_DESK_CDP || 'http://127.0.0.1:9222');
  page = browser.contexts()[0].pages()[0];
});
test.afterAll(async () => {
  if (page) {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.clearDeviceMetricsOverride');
    if (!process.env.STUDY_DESK_KEEP_TEST_DATA) {
      const snapshot = await invoke('snapshot');
      for (const c of snapshot.courses.filter((c) => c.name.startsWith(prefix)))
        await invoke('delete_item', { kind: 'course', id: c.id });
      for (const e of snapshot.entries.filter((e) => !e.course_id && e.title.startsWith(prefix)))
        await invoke('delete_item', { kind: 'entry', id: e.id });
    }
    await page.reload();
  }
  await browser?.close();
});

test('课程一次录入、长期编辑保留单日例外、紧凑高度和全部既有课表行为', async () => {
  test.setTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.reload();
  const before = await invoke('snapshot');
  await page.getByRole('button', { name: '我的课程' }).click();
  await page.getByRole('button', { name: '添加课程', exact: true }).click();
  const name = prefix + '大学物理';
  await page.getByLabel('课程名称').fill(name);
  await page.getByLabel('上课地点', { exact: true }).fill('六教6A414');
  await page.getByLabel('开始日期', { exact: true }).fill('2026-09-21');
  await page.getByLabel('结束日期', { exact: true }).fill('2027-01-10');
  const rule = (n) => page.getByRole('group', { name: `每周安排 ${n}`, exact: true });
  await rule(1).getByLabel('时间段 1 大节', { exact: true }).selectOption('3');
  await page.getByRole('button', { name: '添加另一条每周安排' }).click();
  await rule(2).getByLabel('时间段 1 大节', { exact: true }).selectOption('4');
  await rule(2).getByLabel('时间段 1 小节 1', { exact: true }).check();
  await page.getByRole('button', { name: '添加另一条每周安排' }).click();
  await rule(3).getByLabel('星期', { exact: true }).selectOption('3');
  await rule(3).getByLabel('时间段 1 大节', { exact: true }).selectOption('2');
  await rule(3).getByLabel('时间段 1 小节 1', { exact: true }).check();
  await rule(3).getByLabel('时间段 1 小节 3', { exact: true }).check();
  await page.getByRole('button', { name: '添加另一条每周安排' }).click();
  await rule(4).getByLabel('星期', { exact: true }).selectOption('5');
  await rule(4).getByLabel('时间段 1 大节', { exact: true }).selectOption('6');
  await page.getByRole('button', { name: '添加另一条每周安排' }).click();
  await rule(5).getByLabel('星期', { exact: true }).selectOption('4');
  await rule(5).getByLabel('时间段 1 录入方式').selectOption('custom');
  await rule(5).getByLabel('时间段 1 开始时间').fill('14:10');
  await rule(5).getByLabel('时间段 1 结束时间').fill('15:40');
  await page.getByRole('button', { name: '保存课程', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: '我的课表' })).toBeVisible();
  const course = (await invoke('snapshot')).courses.find((c) => c.name === name);
  expect(course).toBeTruthy();
  const blocks = (day) =>
    page.locator(`.day-column[data-date="${day}"] .timetable-block[data-course-id="${course.id}"]`);
  await expect(blocks('2026-09-21')).toHaveCount(1);
  await expect(blocks('2026-09-21')).toHaveAttribute('data-start', '13:30');
  await expect(blocks('2026-09-21')).toHaveAttribute('data-end', '16:05');
  await expect(blocks('2026-09-23')).toHaveCount(2);
  await expect(blocks('2026-09-25')).toHaveAttribute('data-end', '21:45');
  await expect(blocks('2026-09-24')).toHaveAttribute('data-start', '14:10');
  // Cancel the complete merged instance, then restore it.
  await blocks('2026-09-21').click();
  await page.getByRole('button', { name: '删除仅当天', exact: true }).click();
  await page.getByRole('button', { name: '确认删除仅当天', exact: true }).click();
  await expect(blocks('2026-09-21')).toHaveCount(0);
  await page.getByRole('button', { name: '下一周', exact: true }).click();
  await expect(blocks('2026-09-28')).toHaveCount(1);
  await page.getByRole('button', { name: '上一周', exact: true }).click();
  await page.getByRole('button', { name: /本周调整/ }).click();
  await page.getByRole('button', { name: '恢复当天', exact: true }).click();
  await page.getByRole('button', { name: '关闭对话框' }).click();
  await expect(blocks('2026-09-21')).toHaveCount(1);
  // Dated time/location override survives editing long-term rules through Courses.
  await blocks('2026-09-21').click();
  await page.getByLabel('当天开始时间').fill('18:00');
  await page.getByLabel('当天结束时间').fill('20:00');
  await page.getByLabel('仅当天地点').fill('临时教室B202');
  await page.getByRole('button', { name: '调整仅当天时间' }).click();
  await expect(blocks('2026-09-21')).toHaveAttribute('data-origin', 'override');
  await blocks('2026-09-21').click();
  await page.getByRole('button', { name: '编辑课程长期安排', exact: true }).click();
  await expect(page.getByRole('heading', { name: /我的课程/ })).toBeVisible();
  await rule(1).getByLabel('时间段 1 大节', { exact: true }).selectOption('4');
  await page.getByRole('button', { name: '保存课程', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const card = page
    .locator('.course-card')
    .filter({ has: page.getByRole('button', { name: `编辑课程 ${name}`, exact: true }) });
  await expect(card.locator('.course-regular')).toContainText('第4大节');
  let snapshot = await invoke('snapshot');
  const ids = snapshot.entries.filter((e) => e.course_id === course.id).map((e) => e.id);
  expect(snapshot.exceptions.filter((e) => ids.includes(e.entry_id))).toHaveLength(2);
  await page.getByRole('button', { name: '课表', exact: true }).click();
  await page.getByLabel('跳转日期').fill('2026-09-21');
  await expect(blocks('2026-09-21')).toHaveAttribute('data-start', '18:00');
  await expect(blocks('2026-09-21')).toContainText('临时教室B202');
  await page.getByRole('button', { name: '下一周', exact: true }).click();
  await expect(blocks('2026-09-28')).toHaveAttribute('data-start', '15:20');
  await expect(blocks('2026-09-28')).toHaveAttribute('data-end', '16:55');
  // All 14 blank cells prefill their exact global-to-local period mapping.
  const mappings = [
    [1, 1],
    [1, 2],
    [2, 1],
    [2, 2],
    [2, 3],
    [3, 1],
    [3, 2],
    [4, 1],
    [4, 2],
    [5, 1],
    [5, 2],
    [6, 1],
    [6, 2],
    [6, 3],
  ];
  for (const [i, [period, sub]] of mappings.entries()) {
    await page
      .locator(`.day-column[data-date="2026-10-04"] .empty-time[data-period="${i + 1}"]`)
      .click();
    await expect(page.getByLabel('安排日期')).toHaveValue('2026-10-04');
    await expect(page.getByLabel('时间段 1 大节', { exact: true })).toHaveValue(String(period));
    await expect(page.getByLabel(`时间段 1 小节 ${sub}`, { exact: true })).toBeChecked();
    await page.getByRole('button', { name: '取消', exact: true }).click();
  }
  await page.locator('.day-column[data-date="2026-10-03"] .empty-time[data-period="8"]').click();
  await page.getByLabel('选择课程').selectOption(course.id);
  await page.getByRole('button', { name: '保存安排' }).click();
  await expect(blocks('2026-10-03')).toHaveAttribute('data-origin', 'once');
  await expect(blocks('2026-10-03')).toHaveAttribute('data-start', '15:20');
  // Two ordinary events overlap the course: all three remain separately clickable.
  for (const [i, start, end] of [
    [1, '15:30', '16:20'],
    [2, '15:35', '16:30'],
  ]) {
    await page.getByRole('button', { name: '加课 / 加安排', exact: true }).click();
    await page.getByRole('button', { name: '新日程', exact: true }).click();
    await page.getByLabel('日程名称').fill(prefix + `小组讨论${i}`);
    await page.getByLabel('安排日期').fill('2026-09-28');
    await page.getByLabel('时间段 1 录入方式').selectOption('custom');
    await page.getByLabel('时间段 1 开始时间').fill(start);
    await page.getByLabel('时间段 1 结束时间').fill(end);
    await page.getByLabel('日程地点（可选）').fill('图书馆');
    await page.getByRole('button', { name: '保存安排' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  const conflicts = page
    .locator('.day-column[data-date="2026-09-28"] .timetable-block.has-conflict')
    .filter({ hasText: prefix });
  await expect(conflicts).toHaveCount(3);
  const bounds = await conflicts.evaluateAll((els) =>
    els.map((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width };
    }),
  );
  bounds.sort((a, b) => a.left - b.left);
  expect(bounds.every((r) => r.width >= 65)).toBe(true);
  expect(bounds[0].right).toBeLessThanOrEqual(bounds[1].left);
  expect(bounds[1].right).toBeLessThanOrEqual(bounds[2].left);
  for (let i = 0; i < 3; i++) {
    await conflicts.nth(i).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button', { name: '关闭对话框' }).click();
  }
  expect((await invoke('snapshot')).courses.length).toBe(before.courses.length + 1);
  // Real WebView2 rendering, with measured viewport sizes and screenshots.
  mkdirSync('test-results', { recursive: true });
  const session = await page.context().newCDPSession(page),
    sizes = [];
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1240, 768],
  ]) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    for (const theme of ['浅色', '深色']) {
      await page.getByRole('button', { name: theme, exact: true }).click();
      await expect
        .poll(() =>
          page.locator('.timetable-scroll').evaluate((e) => e.scrollHeight - e.clientHeight),
        )
        .toBeLessThanOrEqual(1);
      const metrics = await page.evaluate(() => {
        const e = document.querySelector('.timetable-scroll');
        const last = document
          .querySelector('.lesson-label[data-period="14"]')
          .getBoundingClientRect();
        return {
          width: innerWidth,
          height: innerHeight,
          scrollHeight: e.scrollHeight,
          clientHeight: e.clientHeight,
          documentHeight: document.documentElement.scrollHeight,
          lastBottom: last.bottom,
        };
      });
      expect(metrics.documentHeight).toBeLessThanOrEqual(height);
      expect(metrics.lastBottom).toBeLessThan(height);
      expect(await page.locator('.lesson-label').count()).toBe(14);
      await page.screenshot({
        path: `test-results/compact-${height}-${theme === '浅色' ? 'light' : 'dark'}.png`,
      });
      sizes.push({ ...metrics, theme });
    }
  }
  writeFileSync('test-results/compact-heights.json', JSON.stringify(sizes, null, 2));
  await session.send('Emulation.clearDeviceMetricsOverride');
  await page.getByRole('button', { name: '浅色', exact: true }).click();
  await page.reload();
  snapshot = await invoke('snapshot');
  expect(snapshot.courses.find((c) => c.id === course.id)?.location).toBe('六教6A414');
  expect(snapshot.entries.filter((e) => e.course_id === course.id)).toHaveLength(6);
  expect(
    snapshot.exceptions
      .filter((e) => ids.includes(e.entry_id))
      .every((e) => e.location === '临时教室B202'),
  ).toBe(true);
  expect(errors).toEqual([]);
});
