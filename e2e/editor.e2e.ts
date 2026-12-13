import { readFile } from 'node:fs/promises';
import { expect, Page, test } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
async function saved(page: Page) {
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible();
}
async function fill(page: Page, name: string, value: string) {
  await field(page, name).fill(value);
  await field(page, name).press('Tab');
  await saved(page);
}
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await saved(page);
});

test('keeps the minus during typing and restores an active field after reload', async ({
  page,
}) => {
  await button(page, 'Add image').click();
  for (const name of ['X', 'Y', 'Rotate']) {
    await field(page, name).fill('');
    await field(page, name).pressSequentially('-25', { delay: 100 });
    await expect(field(page, name)).toHaveValue('-25');
    await field(page, name).press('ArrowUp');
    await expect(field(page, name)).toHaveValue('-24');
    await field(page, name).press('Tab');
  }
  await saved(page);
  await button(page, 'Add text').click();
  await field(page, 'Text').fill('Recovered while focused');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('html-template-editor:v1')))
    .toContain('Recovered while focused');
  await saved(page);
  await page.reload();
  await saved(page);
  await expect(page.locator('.text-layer')).toHaveText('Recovered while focused');
  await button(page, 'Undo').click();
  await expect(page.locator('.text-layer')).toHaveText('New text');
});

test('keeps text height fixed until manually resized and leaves lower layers clickable', async ({
  page,
}) => {
  const add = page.locator('.toolbar').getByRole('button', { name: 'Add text' });
  await add.click();
  await expect(field(page, 'Text')).toBeFocused();
  await expect(field(page, 'Text')).toHaveValue('New text');
  await fill(page, 'Text', 'Buy now');
  await fill(page, 'Y', '220');
  await add.click();
  await expect(field(page, 'Text')).toBeFocused();
  await expect(field(page, 'Text')).toHaveValue('New text');
  await fill(page, 'Text', 'Summer Sale');
  await field(page, 'Width').fill('');
  await field(page, 'Width').pressSequentially('200');
  await field(page, 'Width').press('Enter');
  await expect(field(page, 'Width')).toHaveValue('200');
  await expect(field(page, 'Height')).toHaveValue('40');
  const lower = page.locator('.text-layer').first();
  const upper = page.locator('.text-layer').nth(1);
  await lower.click();
  await expect(field(page, 'Text')).toHaveValue('Buy now');
  await upper.click();
  await expect(field(page, 'Text')).toHaveValue('Summer Sale');
  await fill(page, 'Font size', '64');
  await field(page, 'Font family').selectOption('Georgia');
  await button(page, 'Bold').click();
  await expect(upper).toHaveCSS('height', '40px');
  await expect(upper).toHaveCSS('overflow', 'hidden');
  await button(page, 'Hide Summer Sale').click();
  await fill(page, 'Text', 'Hidden text\nwith several\nlines');
  await button(page, 'Show Hidden text with several lines').click();
  await expect(upper).toHaveCSS('height', '40px');
  await fill(page, 'Height', '123');
  await expect(upper).toHaveCSS('height', '123px');
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('html-template-editor:v1')!).components[1]?.height,
      ),
    )
    .toBe(123);
  await page.reload();
  await saved(page);
  await expect(upper).toHaveCSS('height', '123px');
  await expect(upper).toHaveText('Hidden text with several lines');
});

test('discards invalid prefixes and cancels a numeric edit with Escape', async ({ page }) => {
  await button(page, 'Add text').click();
  await fill(page, 'Rotate', '-360');
  const rotate = field(page, 'Rotate');
  await rotate.fill('');
  await rotate.pressSequentially('361');
  await expect(rotate).toHaveAttribute('aria-invalid', 'true');
  await rotate.press('Enter');
  await expect(rotate).toHaveValue('-360');
  await rotate.fill('90');
  await rotate.press('Escape');
  await expect(rotate).toHaveValue('-360');
  await fill(page, 'Font size', '121');
  await expect(field(page, 'Font size')).toHaveValue('24');
  await button(page, 'Undo').click();
  await expect(rotate).toHaveValue('0');
});

test('writes the journal and backup once for a 30-step drag', async ({ page }) => {
  await button(page, 'Add image').click();
  await fill(page, 'Y', '100');
  const box = await page.locator('.template img').boundingBox();
  await page.evaluate(() => {
    const counts = { journal: 0, backup: 0 };
    Object.assign(window, { counts });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'journal') counts.journal++;
      return put.apply(this, args);
    };
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'html-template-editor:v1') counts.backup++;
      setItem.call(this, key, value);
    };
  });
  const writes = () =>
    page.evaluate(
      () => (window as Window & { counts: { journal: number; backup: number } }).counts,
    );
  await page.mouse.move(box!.x + 50, box!.y + 50);
  await page.mouse.down();
  await page.mouse.move(box!.x + 100, box!.y + 140, { steps: 30 });
  await expect(field(page, 'Y')).toHaveValue('190');
  expect(await writes()).toEqual({ journal: 0, backup: 0 });
  await page.mouse.up();
  await saved(page);
  expect(await writes()).toEqual({ journal: 1, backup: 1 });
});

test('recovers the backup when the journal is missing', async ({ page }) => {
  await button(page, 'Add text').click();
  await fill(page, 'Text', 'Keep this backup');
  await page.reload();
  await saved(page);
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase('html-template-editor-history');
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      }),
  );
  await page.reload();
  await expect(button(page, 'Restore backup')).toBeVisible();
  await button(page, 'Restore backup').click();
  await expect(page.locator('.text-layer')).toHaveText('Keep this backup');
  await expect(page.getByText('Saved document · history reset')).toBeVisible();
});

test('excludes a second writer and allows Retry after the first tab closes', async ({
  page,
  context,
}) => {
  await button(page, 'Add text').click();
  await fill(page, 'Text', 'One writer');
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByRole('alert')).toContainText('another tab');
  await expect(button(second, 'Restore backup')).toHaveCount(0);
  await page.close();
  await button(second, 'Retry').click();
  await saved(second);
  await expect(second.locator('.text-layer')).toHaveText('One writer');
});

test('requires confirmation before replacing a document and round trips export', async ({
  page,
}) => {
  await button(page, 'Add text').click();
  await fill(page, 'Text', 'Keep until confirmed');
  page.once('dialog', (dialog) => dialog.dismiss());
  await button(page, 'New blank').click();
  await expect(page.locator('.text-layer')).toHaveText('Keep until confirmed');
  const download = page.waitForEvent('download');
  await button(page, 'Export JSON').click();
  const path = await (await download).path();
  page.once('dialog', (dialog) => dialog.accept());
  await button(page, 'New blank').click();
  await expect(page.locator('.layer')).toHaveCount(0);
  await field(page, 'Import JSON file').setInputFiles({
    name: 'template.json',
    mimeType: 'application/json',
    buffer: await readFile(path!),
  });
  await expect(page.locator('.text-layer')).toHaveText('Keep until confirmed');
});

test('uses a smaller PNG preview after upload and reload while exporting the original', async ({
  page,
}) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('NG0913')) warnings.push(message.text().slice(0, 100));
  });
  const original = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1170;
    canvas.height = 2532;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#1555e8';
    context.fillRect(0, 0, 1170, 1266);
    return canvas.toDataURL('image/png');
  });
  await button(page, 'Add image').click();
  await page.locator('input[type=file][accept*="image/png"]').setInputFiles({
    name: 'portrait.png',
    mimeType: 'image/png',
    buffer: Buffer.from(original.split(',')[1], 'base64'),
  });
  const image = page.locator('.template img');
  const dimensions = () =>
    image.evaluate((node: HTMLImageElement) => [node.naturalWidth, node.naturalHeight]);
  await expect.poll(dimensions).toEqual([555, 1200]);
  await saved(page);
  await page.reload();
  await saved(page);
  await expect.poll(dimensions).toEqual([555, 1200]);
  const download = page.waitForEvent('download');
  await button(page, 'Export JSON').click();
  const path = await (await download).path();
  const json = JSON.parse(await readFile(path!, 'utf8'));
  expect(json.components[0].src === original).toBe(true);
  expect(warnings).toEqual([]);
});

test('replays both images from a common start with independent delays', async ({ page }) => {
  const replay = button(page, 'Replay all animations');
  const add = page.locator('.toolbar').getByRole('button', { name: 'Add image' });
  await expect(replay).toBeDisabled();
  for (const delay of [0, 500]) {
    await add.click();
    await expect(field(page, 'Image URL')).toBeFocused();
    await field(page, 'Animation effect').selectOption('fade-in');
    await fill(page, 'Y', delay === 0 ? '20' : '200');
    await fill(page, 'Delay', String(delay));
  }
  const images = page.locator('.template img');
  const historyCount = await page.locator('.history-entry').count();
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await page.evaluate(() => Number(document.timeline.currentTime));
    await replay.click();
    await expect
      .poll(() =>
        images.evaluateAll((nodes, previous) => {
          const animations = nodes.flatMap((node) => node.getAnimations());
          const start = animations[0]?.startTime;
          return (
            animations.length === 2 &&
            Number(start) > previous &&
            animations.every((animation) => animation.startTime === start)
          );
        }, before),
      )
      .toBe(true);
    const opacity = await images.evaluateAll((nodes) =>
      nodes.map((node) => {
        const animation = node.getAnimations()[0];
        animation.pause();
        animation.currentTime = 400;
        return Number(getComputedStyle(node).opacity);
      }),
    );
    expect(opacity).toEqual([0.5, 0]);
  }
  await expect(page.locator('.history-entry')).toHaveCount(historyCount);
});

test('rotates continuously past 360 degrees', async ({ page }) => {
  await button(page, 'Add image').click();
  await fill(page, 'Rotate', '350');
  await fill(page, 'Y', '150');
  const image = await page.locator('.template img').boundingBox();
  const handle = await page.locator('.rotate-handle').boundingBox();
  const center = { x: image!.x + image!.width / 2, y: image!.y + image!.height / 2 };
  await page.mouse.move(handle!.x + handle!.width / 2, handle!.y + handle!.height / 2);
  await page.mouse.down();
  for (const angle of [0, 30, 60, 90, 160, 180, 200]) {
    await page.mouse.move(
      center.x + 96 * Math.sin((angle * Math.PI) / 180),
      center.y - 96 * Math.cos((angle * Math.PI) / 180),
      { steps: 5 },
    );
  }
  await page.mouse.up();
  await expect
    .poll(async () => Math.round(Number(await field(page, 'Rotate').inputValue())))
    .toBe(200);
  await button(page, 'Undo').click();
  await expect(field(page, 'Rotate')).toHaveValue('350');
});

test('keeps long panel lists and scrollbars inside rounded edges', async ({ page }) => {
  const addText = page.locator('.toolbar').getByRole('button', { name: 'Add text' });
  for (let index = 0; index < 12; index++) await addText.click();
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const name of ['Layers', 'History', 'Properties']) {
    const content = page.getByLabel(`${name} content`);
    await expect(content).toBeVisible();
    const metrics = await content.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const panel = node.closest('.panel')!.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        inset: panel.right - box.right,
        marginRight: style.marginRight,
        scrollable: node.scrollHeight > node.clientHeight,
      };
    });
    expect(metrics.inset).toBeGreaterThanOrEqual(8);
    expect(metrics.marginRight).toBe('8px');
    expect(metrics.scrollable).toBe(true);
    await content.evaluate((node) => (node.scrollTop = node.scrollHeight));
    await expect.poll(() => content.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  }
});

test('clips oversized layers to the fixed banner without scrolling the stage', async ({ page }) => {
  await button(page, 'Add image').click();
  await fill(page, 'Width', '641');
  await fill(page, 'Height', '961');
  await fill(page, 'X', '-39');
  await fill(page, 'Y', '-142');
  const stage = page.locator('.stage');
  const template = page.locator('.template');
  await expect(template).toHaveCSS('width', '300px');
  await expect(template).toHaveCSS('height', '600px');
  await expect(stage).toHaveCSS('overflow', 'hidden');
  await expect(button(page, 'Replay all animations')).toBeVisible();
  await expect(page.getByText('Backup unavailable', { exact: true })).toHaveCount(0);
});
