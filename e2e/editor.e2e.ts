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
  await saved(page);
  await page.reload();
  await saved(page);
  await expect(page.locator('.text-layer')).toHaveText('Recovered while focused');
  await button(page, 'Undo').click();
  await expect(page.locator('.text-layer')).toHaveText('New text');
});

test('fits text after changing width, typography and hidden text', async ({ page }) => {
  await button(page, 'Add text').click();
  await fill(page, 'Text', 'Summer Sale');
  const text = page.locator('.text-layer');
  async function fits() {
    await expect
      .poll(() => text.evaluate((node) => node.scrollHeight <= node.clientHeight))
      .toBe(true);
  }
  await fill(page, 'Font size', '64');
  await fits();
  await page.screenshot({ path: test.info().outputPath('text-layout.png') });
  await fill(page, 'Width', '90');
  await fits();
  await field(page, 'Font family').selectOption('Georgia');
  await button(page, 'Bold').click();
  await fits();
  await button(page, 'Hide Summer Sale').click();
  await fill(page, 'Text', 'Hidden text\nwith several\nlines');
  await button(page, 'Show Hidden text with several lines').click();
  await fits();
  await page.reload();
  await saved(page);
  await fits();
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
