import { expect, test } from '@playwright/test';
import { finishOrder, Lab, planBikes, produceFrames } from './helpers';

test('plan-to-produce: MD61 → MD02 → MD04 → CO02 → 261 → CO11N → 101 → TECO', async ({ page }) => {
  const lab = new Lab(page);
  await lab.start();
  await planBikes(lab);
  const order = await produceFrames(lab);
  await finishOrder(lab, order);
  await lab.expectNoOverflow();
  expect(await lab.done()).toEqual(
    expect.arrayContaining([
      'l10-md61',
      'l10-md02',
      'l11-conv',
      'l11-rel',
      'l11-261',
      'l11-conf',
      'l11-101',
      'l11-teco',
    ]),
  );
  expect(lab.errors).toEqual([]);
});
