import { chromium } from 'playwright';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { readFile, writeFile, rename } from 'node:fs/promises';
import assert from 'node:assert/strict';
const exec = promisify(execFile),
  mode = process.argv[2];
assert.ok(['seed', 'check'].includes(mode));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9223');
const page = browser.contexts()[0].pages()[0];
const invoke = (n, a = {}) =>
  page.evaluate(([n, a]) => window.__TAURI_INTERNALS__.invoke(n, a), [n, a]);
const record = 'test-results/appearance-restart.json';
const source = resolve('.tools/appearance-fixtures/study-font.ttf');
try {
  if (mode === 'seed') {
    await exec('python', ['tests/appearance-state.py', 'backup']);
    await page.getByRole('button', { name: '设置 / 外观', exact: true }).click();
    await page.getByRole('button', { name: '导入自定义字体', exact: true }).click();
    await exec(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        resolve('tests/native-file-dialog.ps1'),
        '-Title',
        '导入自定义字体',
        '-FilePath',
        source,
      ],
      { windowsHide: true },
    );
    await page.waitForFunction(() =>
      document.documentElement.style.getPropertyValue('--app-font').includes('Study Desk Custom'),
    );
    const imported = await invoke('get_appearance');
    const appearance = await invoke('save_appearance', {
      options: {
        background_visibility: imported.background_visibility,
        card_opacity: 60,
        background_fit: imported.background_fit,
        font_mode: imported.font_mode,
        font_family: imported.font_family,
      },
    });
    assert.equal(appearance.font_mode, 'custom');
    assert.equal(appearance.card_opacity, 60);
    assert.ok(appearance.background_file);
    await writeFile(record, JSON.stringify({ appearance, business: await invoke('snapshot') }));
    await rename(source, source + '.moved');
    console.log('Appearance restart fixture ready; original font moved.');
  } else {
    const before = JSON.parse(await readFile(record, 'utf8'));
    await page.waitForFunction(
      () =>
        document.querySelector('.app-background img')?.naturalWidth > 0 &&
        document.documentElement.style.getPropertyValue('--app-font').includes('Study Desk Custom'),
    );
    assert.deepEqual(await invoke('get_appearance'), before.appearance);
    await page.waitForFunction(() => {
      const color = getComputedStyle(document.querySelector('.panel')).backgroundColor;
      const modern = color.match(/\/\s*([\d.]+)\s*\)/);
      if (modern) return Math.abs(Number(modern[1]) - 0.6) < 0.001;
      const legacy = color.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/);
      return legacy ? Math.abs(Number(legacy[1]) - 0.6) < 0.001 : false;
    });
    assert.equal(
      await page.locator('.sidebar').evaluate((node) => getComputedStyle(node).opacity),
      '1',
    );
    assert.equal(await page.locator('main').evaluate((node) => getComputedStyle(node).opacity), '1');
    assert.deepEqual(await invoke('snapshot'), before.business);
    await invoke('remove_appearance_asset', { kind: 'font' });
    await exec('python', ['tests/appearance-state.py', 'restore']);
    await rename(source + '.moved', source);
    await page.reload();
    console.log(
      'PASS: release restart keeps background/card opacity/custom font and business data; original appearance restored.',
    );
  }
} finally {
  await browser.close();
}
