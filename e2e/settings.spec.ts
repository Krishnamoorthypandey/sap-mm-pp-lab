import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createBell, Lab } from './helpers';

test('avatar menu: dark theme, export, reset and import', async ({ page }) => {
  const lab = new Lab(page);
  const menu = async (text: string): Promise<void> => {
    await page.locator('ui5-shellbar ui5-avatar').click();
    await page.locator(`ui5-menu-item[text^="${text}"]`).click();
  };
  const dialog = page.locator('ui5-dialog[open]');
  await lab.start();
  await expect(page.locator('ui5-shellbar img.logo')).toBeVisible();
  await createBell(lab);

  await menu('Settings');
  await dialog.locator('ui5-select').click();
  await dialog.locator('ui5-option[value="sap_horizon_dark"]').click();
  const brightness = (): Promise<number> =>
    page.evaluate(() => {
      const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? [];
      return rgb.slice(0, 3).reduce((sum, c) => sum + Number(c), 0) / 3;
    });
  await expect.poll(brightness).toBeLessThan(80);
  const download = page.waitForEvent('download');
  await dialog.locator('ui5-button').filter({ hasText: 'Export data' }).click();
  const file = await (await download).path();
  expect(JSON.parse(readFileSync(file, 'utf8'))).toHaveProperty('db');

  await dialog.locator('ui5-button').filter({ hasText: 'Reset practice data' }).click();
  await expect(dialog).toContainText('Reset practice data');
  await dialog.locator('ui5-button[design="Negative"]').filter({ hasText: 'Reset practice data' }).click();
  await expect(dialog).toHaveCount(0);
  await lab.tx('MMBE');
  await lab.fill('MATNR', 'RM-BELL');
  await lab.act('exec');
  await lab.says('RM-BELL');
  await expect(page.locator('#mmbe')).toHaveCount(0);

  await menu('Settings');
  const chooser = page.waitForEvent('filechooser');
  await dialog.locator('ui5-button').filter({ hasText: 'Import data' }).click();
  await (await chooser).setFiles(file);
  await expect
    .poll(() => page.evaluate(() => (localStorage.getItem('mmpp_lab_v2') ?? '').includes('RM-BELL')))
    .toBe(true);
  expect(lab.errors).toEqual([]);
});
