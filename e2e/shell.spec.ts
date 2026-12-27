import { expect, test } from '@playwright/test';
import { TCODES } from '../src/engine/tcodes';
import { Lab } from './helpers';

const codes = Object.keys(TCODES);
const half = Math.ceil(codes.length / 2);
for (const [name, part] of [
  ['first half', codes.slice(0, half)],
  ['second half', codes.slice(half)],
] as const)
  test(`every transaction opens from the search and from a tile (${name})`, async ({ page }) => {
    const lab = new Lab(page);
    await lab.start();
    for (const code of part) {
      await lab.tx(code);
      await expect(page.locator('.tx-title h1')).not.toBeEmpty();
      await lab.expectNoOverflow();
    }
    const seen = new Set<string>();
    await lab.act('exit');
    for (let i = 0; i < 4; i++) {
      await lab.selectTab('.spaces', i);
      await expect(page.locator('.pages')).toHaveAttribute('data-page', String(i));
      for (const t of await page
        .locator('.tile')
        .evaluateAll((l) => l.map((x) => x.getAttribute('data-tile') ?? '')))
        seen.add(t);
      await lab.expectNoOverflow();
    }
    expect(part.filter((c) => !seen.has(c))).toEqual([]);
    expect(lab.errors).toEqual([]);
  });

test('search, command field, F1, F4, theme and message log', async ({ page, isMobile }) => {
  const lab = new Lab(page);
  await lab.start();
  await lab.tx('/nME21N');
  const ok = page.locator('.okcode input');
  await ok.fill('MIGO');
  await ok.press('Enter');
  await lab.says('Function code cannot be selected – use /nXXXX');
  await ok.fill('/nZZZZ');
  await ok.press('Enter');
  await lab.says('Transaction ZZZZ does not exist');
  await ok.fill('/nxk01');
  await ok.press('Enter');
  await expect(page.locator('.tcode')).toHaveText('BP');
  await lab.says('replaced by BP in S/4HANA');

  await lab.tx('MMBE');
  await page.locator('.tx-body [data-f="MATNR"] .fld-label').click();
  await expect(page.locator('#f1-help')).toContainText('MATNR');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('#f1-help')).toHaveCount(0);
  if (!isMobile) {
    const field = page.locator('.tx-body [data-f="MATNR"] input');
    await field.focus();
    await page.keyboard.press('F1');
    await expect(page.locator('#f1-help')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#f1-help')).toHaveCount(0);
    await field.focus();
    await page.keyboard.press('F4');
  } else await page.locator('.tx-body [data-f="MATNR"] ui5-icon').click();
  await page.locator('#f4-help input').fill('tube');
  await page.locator('#f4-help tbody tr').first().click();
  await expect(page.locator('#f4-help')).toHaveCount(0);
  await page.locator('.tx-body [data-f="MATNR"] input').press('F8');
  await expect(page.locator('#mmbe')).toContainText('120');
  await page.keyboard.press('F3');
  await expect(page.locator('#mmbe')).toHaveCount(0);
  await page.keyboard.press('F3');
  await expect(page.locator('.tile').first()).toBeVisible();
  expect(lab.errors).toEqual([]);
});

test('learning pages open and save progress', async ({ page }) => {
  const lab = new Lab(page);
  await lab.start();
  for (const [path, text] of [
    ['learn', '80/20'],
    ['cheat', 'Cheat sheet'],
    ['interview', 'Interview prep'],
    ['plan', '21-day plan'],
  ]) {
    await page.goto(`./#/${path}`);
    await expect(page.locator('main h1')).toContainText(text);
    await lab.expectNoOverflow();
  }
  await page.locator('ui5-checkbox[data-day="1"]').click();
  await page.reload();
  await expect(page.locator('ui5-checkbox[data-day="1"]')).toHaveJSProperty('checked', true);
  expect(lab.errors).toEqual([]);
});
