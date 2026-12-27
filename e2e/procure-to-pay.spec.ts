import { expect, test } from '@playwright/test';
import {
  buyBells,
  createBell,
  createBellInfoRecord,
  createBellSupplier,
  invoice,
  Lab,
  receive,
  transferOrIssue,
} from './helpers';

test('procure-to-pay: MM01 → BP → ME11 → ME51N → ME21N → MIGO → 321 → MIRO → FB03', async ({ page }) => {
  const lab = new Lab(page);
  await lab.start();
  await createBell(lab);
  await createBellInfoRecord(lab, await createBellSupplier(lab));
  const po = await buyBells(lab);
  await receive(lab, 'R01', po, 'X');

  await lab.link(/Display material document/);
  await expect(page.locator('#acc-lines')).toContainText('BSX');
  await expect(page.locator('#acc-lines')).toContainText('WRX');
  await transferOrIssue(lab, 'A08', '321', { matnr: 'RM-BELL', menge: '100', lgort: '0001' });
  await invoice(lab, po, 'TB-1001', '12000');

  await lab.link(/Display accounting document/);
  await expect(page.locator('.tcode')).toHaveText('FB03');
  await expect(page.locator('#acc-lines tfoot')).toContainText('12,000.00');
  await lab.expectNoOverflow();

  await lab.tx('MMBE');
  await lab.fill('MATNR', 'RM-BELL');
  await lab.act('exec');
  await expect(page.locator('#mmbe tbody tr').first()).toContainText('100');

  // Data survives a reload.
  await page.reload();
  expect(await lab.done()).toEqual(
    expect.arrayContaining([
      'l3-create',
      'l4-bp',
      'l4-me11',
      'l5-pr',
      'l5-po',
      'l6-101',
      'l6-321',
      'l7-miro',
      'l7-re',
    ]),
  );
  expect(lab.errors).toEqual([]);
});
