import { test } from '@playwright/test';
import {
  buyBells,
  createBell,
  createBellInfoRecord,
  createBellSupplier,
  finishOrder,
  Lab,
  planBikes,
  produceFrames,
  receive,
} from './helpers';

/** Refreshes the README pictures: `npm run screenshots`. Skipped in normal test runs. */
test.skip(!process.env.SCREENSHOTS, 'only for npm run screenshots');
test.use({ deviceScaleFactor: 2 });

const shot = async (lab: Lab, name: string): Promise<void> => {
  await lab.page.waitForTimeout(500);
  await lab.page.screenshot({ path: `docs/screenshots/${name}.png` });
};

test('purchasing pictures', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop pictures');
  const lab = new Lab(page);
  await lab.start();
  await shot(lab, '1-launchpad');
  await createBell(lab);
  await createBellInfoRecord(lab, await createBellSupplier(lab));
  const po = await buyBells(lab);
  await receive(lab, 'R01', po, 'X');
  await lab.link(/Display material document/);
  await lab.lesson(6);
  await page.mouse.move(640, 5);
  await page.locator('footer.disclaimer').scrollIntoViewIfNeeded();
  await shot(lab, '3-migo-accounting');
  await lab.tx('ME21N');
  await lab.fill('LIFNR', '100005');
  await lab.fill('MATNR', 'RM-BELL');
  await lab.fill('MENGE', '250');
  await lab.lesson(5);
  await shot(lab, '2-me21n');
});

test('production pictures', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop pictures');
  const lab = new Lab(page);
  await lab.start();
  await planBikes(lab);
  await lab.tx('MD04');
  await lab.fill('MATNR', 'FG-BIKE');
  await lab.act('Display list');
  await lab.lesson(10);
  await shot(lab, '4-md04');
  const order = await produceFrames(lab);
  await finishOrder(lab, order);
  await lab.tx('CO03');
  await lab.fill('AUFNR', order);
  await lab.act('Display order');
  await lab.tab('costs');
  await lab.lesson(11);
  await shot(lab, '5-co03-costs');
});

test('phone picture', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone picture');
  const lab = new Lab(page);
  await lab.start();
  await createBell(lab);
  await page.goto('./#/learn');
  await shot(lab, '6-learn-phone');
});
