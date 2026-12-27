import { expect, test } from '@playwright/test';
import {
  buyBells,
  confirm,
  createBell,
  createBellInfoRecord,
  createBellSupplier,
  finishOrder,
  invoice,
  Lab,
  planBikes,
  produceFrames,
  receive,
  transferOrIssue,
} from './helpers';

/** Does the whole learning path by hand and expects every one of the 48 tasks to tick itself. */
test('all 48 lab tasks can be completed', async ({ page, isMobile }) => {
  test.skip(isMobile || (page.viewportSize()?.width ?? 0) < 700, 'one pass on desktop is enough');
  test.setTimeout(180_000);
  const lab = new Lab(page);
  const report = async (code: string): Promise<void> => {
    await lab.tx(code);
    await lab.act('exec');
  };
  const show = async (code: string, field: string, value: string, button: string): Promise<void> => {
    await lab.tx(code);
    await lab.fill(field, value);
    await lab.act(button);
  };
  const po = async (matnr: string, menge: string, supplier: string): Promise<string> => {
    await lab.tx('ME21N');
    await lab.fill('LIFNR', supplier);
    await lab.fill('MATNR', matnr);
    await lab.fill('MENGE', menge);
    await lab.act('save');
    await lab.says('Standard PO created under the number');
    return lab.number(/45\d{8}/);
  };
  await lab.start();

  // 1–2 navigation and organisation
  await show('MMBE', 'MATNR', 'RM-TUBE', 'exec');
  await page.locator('.tx-body .fld-label').first().click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.locator('.okcode input').fill('/nMB52');
  await page.locator('.okcode input').press('Enter');
  await expect(page.locator('.tcode')).toHaveText('MB52');
  await lab.act('exec');
  const display = async (matnr: string): Promise<void> => {
    await show('MM03', 'MATNR', matnr, 'Select views');
    await lab.act('Continue');
    await lab.tab('B');
  };
  await display('FG-BIKE');
  for (const t of ['T001W', 'T001L']) await show('SE16N', 'TABNAME', t, 'exec');

  // 3–7 procure to pay
  await createBell(lab);
  await display('RM-BELL');
  const supplier = await createBellSupplier(lab);
  await createBellInfoRecord(lab, supplier);
  await lab.tx('ME13');
  await lab.fill('LIFNR', supplier);
  await lab.fill('MATNR', 'RM-BELL');
  await lab.act('Continue');
  const bells = await buyBells(lab);
  await show('ME23N', 'EBELN', bells, 'Other purchase order');
  await report('ME5A');
  await receive(lab, 'R01', bells, 'X');
  await transferOrIssue(lab, 'A08', '321', { matnr: 'RM-BELL', menge: '100', lgort: '0001' });
  await transferOrIssue(lab, 'A07', '201', { matnr: 'SP-OIL', menge: '2', lgort: '0003', kostl: '4200' });
  const transfer = await transferOrIssue(lab, 'A08', '311', {
    matnr: 'RM-SEAT',
    menge: '5',
    lgort: '0001',
    umlgo: '0003',
  });
  await report('MB51');
  await invoice(lab, bells, 'TB-1001', '12000');
  await lab.link(/Display accounting document/);
  await lab.tx('FB03');
  await page.locator('.tx-body tbody tr', { hasText: 'WE' }).first().getByRole('button').click();
  const tubes = await po('RM-TUBE', '10', '100001');
  await receive(lab, 'R01', tubes);
  await invoice(lab, tubes, 'ST-77', '2000', '2000');
  await lab.says('blocked for payment');
  await lab.link(/Display invoice/);
  await lab.act('Release payment block');
  await lab.says('Payment block');

  // 8 release strategy and tables
  const big = await po('RM-TUBE', '300', '100001');
  await show('ME29N', 'EBELN', big, 'Other purchase order');
  await lab.act('Release');
  await lab.says(`Purchase order ${big} released`);
  await report('ME2N');
  for (const t of ['EKPO', 'EKBE']) await show('SE16N', 'TABNAME', t, 'exec');

  // 9 PP master data
  await lab.tx('MM01');
  await lab.fill('MATNR', 'FG-KIDBIKE');
  await lab.select('MTART', 'FERT');
  await lab.fill('REFMAT', 'FG-BIKE');
  await lab.act('Select views');
  await lab.act('Continue');
  await lab.fill('MAKTX', 'Kids bicycle 20"');
  await lab.tab('B');
  await lab.fill('STPRS', '3900');
  await lab.act('save');
  await lab.says('Material FG-KIDBIKE created');
  await lab.tx('CS01');
  await lab.fill('MATNR', 'FG-KIDBIKE');
  await lab.act('Continue');
  for (const [i, [comp, n]] of [
    ['SFG-FRAME', '1'],
    ['RM-WHEEL', '2'],
    ['RM-SEAT', '1'],
    ['RM-BELL', '1'],
  ].entries()) {
    await lab.fill('IDNRK', comp, i);
    await lab.fill('MENGE', n, i);
  }
  await lab.act('save');
  await lab.says('Creating BOM for material FG-KIDBIKE');
  await lab.tx('CA01');
  await lab.fill('MATNR', 'FG-KIDBIKE');
  await lab.act('Continue');
  await lab.fill('ARBPL', 'ASSY01');
  await lab.fill('VGW01', '10');
  await lab.fill('VGW03', '25');
  await lab.act('save');
  await lab.says('Routing was saved with group 50000003');
  await lab.tx('CS11');
  await lab.fill('MATNR', 'FG-BIKE');
  await lab.fill('EMENG', '40');
  await lab.act('exec');

  // 10–11 plan to produce
  await planBikes(lab);
  await show('MD04', 'MATNR', 'FG-BIKE', 'Display list');
  await show('MD04', 'MATNR', 'RM-TUBE', 'Display list');
  await finishOrder(lab, await produceFrames(lab));

  // 12 integration
  await report('ME5A');
  await lab.link('→ PO');
  await lab.says('requisition item(s) adopted');
  await lab.act('save');
  await lab.says('Standard PO created under the number');
  await lab.tx('CO01');
  await lab.fill('MATNR', 'SFG-FRAME');
  await lab.fill('GAMNG', '100');
  await lab.act('save');
  await lab.says(/Order number \d+ saved/);
  const order = await lab.number(/10\d{5}/);
  await lab.act('Release');
  await lab.says('MSPT');
  await confirm(lab, order, 'Process COGI');
  await lab.tx('COGI');
  await lab.link('Repost');
  await lab.says('Deficit of SL Unrestricted-use');
  await transferOrIssue(lab, 'A01', '501', { matnr: 'RM-PAINT', menge: '50', lgort: '0001' });
  await lab.tx('COGI');
  await lab.link('Repost');
  await lab.says('reposted');
  await lab.tx('MIGO');
  await lab.select('ACTION', 'A03');
  await lab.fill('MBLNR', transfer);
  await lab.act('Load document');
  await lab.act('Post');
  await lab.says('posted');
  for (const t of ['RESB', 'AFRU']) await show('SE16N', 'TABNAME', t, 'exec');

  await expect(page.locator('#lab-progress')).toContainText('48/48');
  expect(new Set(await lab.done()).size).toBe(48);
  expect(lab.errors).toEqual([]);
});
