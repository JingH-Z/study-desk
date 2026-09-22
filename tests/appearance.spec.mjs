import { test, expect, chromium } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { readFile, rename, writeFile } from 'node:fs/promises';
const exec = promisify(execFile);
let browser, page, before, theme;
const invoke = (n, a = {}) =>
  page.evaluate(([n, a]) => window.__TAURI_INTERNALS__.invoke(n, a), [n, a]);
async function settings() {
  await page.getByRole('button', { name: '设置 / 外观', exact: true }).click();
}
async function choose(kind, file) {
  const button =
    kind === 'font'
      ? page.getByRole('button', { name: '导入自定义字体', exact: true })
      : page.getByRole('button', { name: /^(选择|更换)背景图片$/ });
  await button.click();
  await exec(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      resolve('tests/native-file-dialog.ps1'),
      '-Title',
      kind === 'font' ? '导入自定义字体' : '选择背景图片',
      '-FilePath',
      resolve('.tools/appearance-fixtures/' + file),
    ],
    { windowsHide: true, timeout: 30000 },
  ).catch((e) => {
    console.log(e.stdout);
    throw e;
  });
  await expect(page.getByText('已自动保存', { exact: true })).toBeVisible();
  await expect(page.locator('.error-banner')).toHaveCount(0);
}
test.beforeAll(async () => {
  await exec('python', ['tests/appearance-state.py', 'backup']);
  browser = await chromium.connectOverCDP(process.env.STUDY_DESK_CDP || 'http://127.0.0.1:9222');
  page = browser.contexts()[0].pages()[0];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  before = await invoke('snapshot');
  theme = await page.evaluate(() => localStorage.getItem('study-desk-theme'));
});
test.afterAll(async () => {
  await invoke('reset_appearance');
  await exec('python', ['tests/appearance-state.py', 'restore']);
  await page.evaluate((t) => {
    if (t === null) localStorage.removeItem('study-desk-theme');
    else localStorage.setItem('study-desk-theme', t);
  }, theme);
  await page.reload();
  expect(await invoke('snapshot')).toEqual(before);
  await browser?.close();
});
test('native picker, assets, live preview, fonts, fallback and safe reset', async () => {
  test.setTimeout(180000);
  await settings();
  for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
    await choose('background', 'wallpaper.' + ext);
    await expect
      .poll(() => page.locator('.app-background img').evaluate((i) => i.naturalWidth))
      .toBe(1280);
  }
  const original = resolve('.tools/appearance-fixtures/wallpaper.webp');
  await rename(original, original + '.moved');
  try {
    await page.reload();
    await expect
      .poll(() => page.locator('.app-background img').evaluate((i) => i.naturalWidth))
      .toBe(1280);
  } finally {
    await rename(original + '.moved', original);
  }
  await settings();
  for (const value of [0, 50, 100]) {
    await page.getByRole('slider', { name: '背景可见度' }).fill(String(value));
    await expect
      .poll(async () => (await invoke('get_appearance')).background_visibility)
      .toBe(value);
    await expect(page.locator('.app-background img')).toHaveCSS('opacity', String(value / 100));
    await expect(page.locator('.app-shell')).toHaveCSS('opacity', '1');
  }
  for (const value of [20, 60, 100]) {
    await page.getByRole('slider', { name: '卡片不透明度' }).fill(String(value));
    await expect.poll(async () => (await invoke('get_appearance')).card_opacity).toBe(value);
    await expect(page.locator('main')).toHaveCSS('opacity', '1');
    await expect(page.locator('.sidebar')).toHaveCSS('opacity', '1');
    await expect(page.locator('.panel').first()).toHaveCSS('opacity', '1');
    await expect(page.locator('.panel h2').first()).toHaveCSS('opacity', '1');
    await expect
      .poll(() =>
        page
          .locator('.panel')
          .first()
          .evaluate((node) => {
            const color = getComputedStyle(node).backgroundColor;
            const modern = color.match(/\/\s*([\d.]+)\s*\)/);
            if (modern) return Number(modern[1]);
            const legacy = color.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/);
            return legacy ? Number(legacy[1]) : color === 'transparent' ? 0 : 1;
          }),
      )
      .toBe(value / 100);
    await expect(page.locator('.app-background img')).toHaveCSS('opacity', '1');
  }
  for (const [fit, css] of [
    ['cover', 'cover'],
    ['contain', 'contain'],
    ['stretch', 'fill'],
    ['center', 'none'],
  ]) {
    await page.getByLabel('背景显示方式').selectOption(fit);
    await expect(page.locator('.app-background img')).toHaveCSS('object-fit', css);
  }
  await page.getByLabel('背景显示方式').selectOption('cover');
  for (const font of ['Segoe UI', 'Arial', 'Georgia', 'Cascadia Code', 'Consolas', 'system']) {
    await page.getByLabel('界面字体', { exact: true }).selectOption(font);
    await expect.poll(async () => (await invoke('get_appearance')).font_family).toBe(font);
  }
  for (const ext of ['ttf', 'woff']) {
    await choose('font', 'study-font.' + ext);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document.fonts.check('16px "Study Desk Custom"') &&
            document.documentElement.style
              .getPropertyValue('--app-font')
              .startsWith('"Study Desk Custom"'),
        ),
      )
      .toBe(true);
  }
  await page.reload();
  await settings();
  await expect(page.getByLabel('界面字体', { exact: true })).toHaveValue('custom');
  const custom = await invoke('get_appearance');
  const fontBytes = await readFile(custom.font_file);
  await writeFile(custom.font_file, 'invalid font');
  await page.reload();
  await settings();
  await expect(page.locator('.appearance-notice')).toContainText('回退');
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.documentElement.style.getPropertyValue('--app-font').includes('Study Desk Custom'),
      ),
    )
    .toBe(false);
  await writeFile(custom.font_file, fontBytes);
  await page.reload();
  await settings();
  for (const mode of ['light', 'dark']) {
    await page.getByLabel('界面主题').selectOption(mode);
    await page.screenshot({ path: 'test-results/appearance-' + mode + '.png', fullPage: true });
    await page.getByRole('button', { name: '课表', exact: true }).click();
    await page.screenshot({
      path: 'test-results/appearance-timetable-' + mode + '.png',
      fullPage: true,
    });
    await settings();
  }
  await page.getByRole('button', { name: '移除背景图片', exact: true }).click();
  await expect(page.locator('.app-background')).toHaveCount(0);
  await page.getByRole('button', { name: '恢复默认外观', exact: true }).click();
  await expect.poll(async () => (await invoke('get_appearance')).font_mode).toBe('system');
  expect(await invoke('snapshot')).toEqual(before);
});
