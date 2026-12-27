import { expect, type Page } from '@playwright/test';

/** Drives the practice lab like a user: T-codes, fields by technical name, toolbar buttons. */
export class Lab {
  readonly errors: string[] = [];
  constructor(readonly page: Page) {
    page.on('console', (m) => {
      if (m.type() === 'error') this.errors.push(m.text());
    });
    page.on('pageerror', (e) => this.errors.push(e.message));
  }
  async start(): Promise<void> {
    await this.page.goto('./');
    await expect(this.page.locator('.tile').first()).toBeVisible();
  }
  /** Opens a transaction with the shell search. */
  async tx(code: string): Promise<void> {
    const input = this.page.locator('#tcode-search input');
    const shell = this.page.locator('ui5-shellbar');
    // On wide screens the shell opens the search by itself shortly after loading.
    await expect(async () => {
      if (!(await input.isVisible())) {
        await this.page.waitForTimeout(150);
        if (!(await input.isVisible()))
          await shell.locator('.ui5-shellbar-search-toggle').click({ timeout: 1_000 });
      }
      await expect(input).toBeVisible({ timeout: 700 });
    }).toPass({ timeout: 10_000 });
    await input.fill(code);
    // Reopening the current transaction also starts a new screen: wait until the old one is gone.
    await this.page.evaluate(() => document.querySelector('.tx-body')?.setAttribute('data-old', ''));
    await input.press('Enter');
    await expect(this.page.locator('.tx-body[data-old]')).toHaveCount(0);
    await expect(this.page.locator('.tcode')).toHaveText(code.replace(/^\/n/i, '').toUpperCase());
  }
  /** Shows the tasks of a lesson in the guide panel. */
  async lesson(no: number): Promise<void> {
    await this.page.locator('.guide ui5-select').click();
    await this.page
      .locator('.guide ui5-option')
      .nth(no - 1)
      .click();
  }
  private control(field: string, nth = 0) {
    return this.page.locator(`.tx-body [data-f="${field}"]:visible`).nth(nth);
  }
  async fill(field: string, value: string, nth = 0): Promise<void> {
    const input = this.control(field, nth).locator('input').first();
    await input.fill(value);
    await expect(input).toHaveValue(value);
  }
  async date(field: string, value: string, nth = 0): Promise<void> {
    await this.control(field, nth).locator('input').first().fill(value);
    await this.control(field, nth).locator('input').first().press('Tab');
  }
  async select(field: string, key: string, nth = 0): Promise<void> {
    const box = this.control(field, nth);
    await box.locator('ui5-select').click();
    await box.locator(`ui5-option[data-key="${key}"]`).click();
    await expect(box.locator('ui5-select')).toHaveJSProperty('value', key);
  }
  async check(field: string, nth = 0): Promise<void> {
    const box = this.control(field, nth).locator('ui5-checkbox');
    await box.click();
    await expect(box).toHaveJSProperty('checked', true);
  }
  async act(name: string): Promise<void> {
    await this.page.locator(`[data-act="${name}"]`).click();
  }
  async tab(key: string): Promise<void> {
    const keys = await this.page
      .locator('.tx-body ui5-tab')
      .evaluateAll((l) => l.map((t) => t.getAttribute('data-tab')));
    await this.selectTab('.tx-body ui5-tabcontainer', keys.indexOf(key));
  }
  /** Selects a tab by position, through the overflow list ("More") when the strip is too narrow. */
  async selectTab(container: string, index: number): Promise<void> {
    const box = this.page.locator(container);
    const tab = box.locator('ui5-tab').nth(index);
    const strip = box.locator('[role="tab"]').nth(index);
    const list = box.locator('ui5-responsive-popover[open]');
    // The strip sorts its tabs into visible and "More" after the first paint.
    const more = box.locator('.ui5-tc__overflow--end');
    await expect(box.locator('[role="tab"]:visible').first()).toBeVisible();
    await expect(strip.or(more).filter({ visible: true }).first()).toBeVisible();
    if (await strip.isVisible()) await strip.click();
    else {
      const text = (await tab.getAttribute('text')) ?? '';
      await more.click();
      await list.locator('ui5-li-custom').filter({ hasText: text }).first().click();
      await expect(list).toHaveCount(0);
    }
    await expect(tab).toHaveJSProperty('selected', true);
  }
  status() {
    return this.page.locator('#status-text');
  }
  async says(text: string | RegExp): Promise<void> {
    await expect(this.status()).toContainText(text);
  }
  /** Last number (document) in the status bar. */
  async number(pattern: RegExp): Promise<string> {
    const match = pattern.exec((await this.status().textContent()) ?? '');
    if (!match) throw new Error(`No ${pattern} in status bar`);
    return match[0];
  }
  async link(text: string | RegExp, nth = 0): Promise<void> {
    await this.page.locator('.tx-body').getByRole('button', { name: text }).nth(nth).click();
  }
  async expectNoOverflow(): Promise<void> {
    const extra = await this.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(extra, 'page must not scroll sideways').toBeLessThanOrEqual(0);
  }
  async done(): Promise<string[]> {
    return this.page.evaluate(
      () => JSON.parse(localStorage.getItem('mmpp_lab_v2') ?? '{}').learn.done as string[],
    );
  }
}

// ---------- reusable process steps ----------
export async function createBell(lab: Lab): Promise<void> {
  await lab.tx('MM01');
  await lab.fill('MATNR', 'RM-BELL');
  await lab.act('Select views');
  await lab.act('Continue');
  await lab.fill('MAKTX', 'Bicycle bell');
  await lab.fill('MATKL', '002');
  await lab.tab('E');
  await lab.fill('EKGRP', '001');
  await lab.tab('D1');
  await lab.select('DISMM', 'PD');
  await lab.fill('DISPO', '002');
  await lab.select('DISLS', 'EX');
  await lab.tab('D2');
  await lab.fill('PLIFZ', '4');
  await lab.tab('B');
  await lab.fill('VERPR', '120');
  await lab.act('save');
  await lab.says('Material RM-BELL created');
}
export async function createBellSupplier(lab: Lab): Promise<string> {
  await lab.tx('BP');
  await lab.act('Create organization');
  await lab.fill('NAME1', 'Tring Bells');
  await lab.fill('ORT01', 'Pune');
  await lab.fill('AKONT', '160000');
  await lab.act('save');
  await lab.says('Business partner 100005 created');
  return '100005';
}
export async function createBellInfoRecord(lab: Lab, supplier: string): Promise<void> {
  await lab.tx('ME11');
  await lab.fill('LIFNR', supplier);
  await lab.fill('MATNR', 'RM-BELL');
  await lab.act('Continue');
  await lab.fill('NETPR', '120');
  await lab.act('save');
  await lab.says(/Purchasing info record 53\d+ 1000 created/);
}
/** ME51N → ME21N with reference. Returns the PO number. */
export async function buyBells(lab: Lab): Promise<string> {
  await lab.tx('ME51N');
  await lab.fill('MATNR', 'RM-BELL');
  await lab.fill('MENGE', '100');
  await lab.act('save');
  await lab.says(/Purchase requisition number \d+ created/);
  await lab.tx('ME21N');
  await lab.act('Document overview / adopt PR');
  await lab.page.locator('#pr-overview ui5-checkbox').last().click();
  await lab.link('Adopt selected items');
  await lab.says('1 requisition item(s) adopted');
  await lab.act('save');
  await lab.says('Standard PO created under the number 45');
  return lab.number(/45\d{8}/);
}
export async function receive(lab: Lab, ref: 'R01' | 'R08', doc: string, stockType = ''): Promise<string> {
  await lab.tx('MIGO');
  if (ref !== 'R01') await lab.select('REFDOC', ref);
  await lab.fill(ref === 'R01' ? 'EBELN' : 'AUFNR', doc);
  await lab.act('Load document');
  if (stockType) await lab.select('INSMK', stockType);
  await lab.check('ITEMOK');
  await lab.act('Post');
  await lab.says(/Material document 49\d+ posted/);
  return lab.number(/49\d{8}/);
}
export async function transferOrIssue(
  lab: Lab,
  action: 'A07' | 'A08' | 'A01',
  bwart: string,
  item: { matnr: string; menge: string; lgort: string; umlgo?: string; kostl?: string },
): Promise<string> {
  await lab.tx('MIGO');
  if (action !== 'A01') await lab.select('ACTION', action);
  if (action !== 'A08') await lab.select('REFDOC', 'R10');
  const first = { A01: '501', A07: '201', A08: '311' }[action];
  if (bwart !== first) await lab.select('BWART', bwart);
  await lab.fill('MATNR', item.matnr);
  await lab.fill('MENGE', item.menge);
  await lab.fill('LGORT', item.lgort);
  if (item.umlgo) await lab.fill('UMLGO', item.umlgo);
  if (item.kostl) await lab.fill('KOSTL', item.kostl);
  await lab.check('ITEMOK');
  await lab.act('Post');
  await lab.says(/Material document 49\d+ posted/);
  return lab.number(/49\d{8}/);
}
export async function invoice(
  lab: Lab,
  po: string,
  reference: string,
  amount: string,
  itemAmount = '',
): Promise<void> {
  await lab.tx('MIRO');
  await lab.fill('XBLNR', reference);
  await lab.fill('RMWWR', amount);
  await lab.fill('EBELN', po);
  await lab.act('Load PO');
  if (itemAmount) await lab.fill('WRBTR', itemAmount);
  await expect(lab.page.locator('#miro-balance')).toContainText('Balance 0.00');
  await lab.act('Simulate');
  await expect(lab.page.locator('#acc-lines tbody tr').first()).toContainText('160000');
  await lab.act('Post');
  await lab.says(/Document no. 51\d+ created/);
}
export async function planBikes(lab: Lab): Promise<void> {
  await lab.tx('MD61');
  await lab.fill('MATNR', 'FG-BIKE');
  await lab.act('Continue');
  await lab.fill('PLNMG', '30', 1);
  await lab.fill('PLNMG', '40', 2);
  await lab.act('save');
  await lab.says('Planned independent requirements for FG-BIKE saved');
  await lab.tx('MD02');
  await lab.fill('MATNR', 'FG-BIKE');
  await lab.act('exec');
  await lab.says('MRP finished: 6 material(s) planned');
}
export async function confirm(lab: Lab, order: string, expected: string | RegExp): Promise<void> {
  await lab.tx('CO11N');
  await lab.fill('AUFNR', order);
  await lab.act('Load order');
  await lab.act('save');
  await lab.says(expected);
}
/** MD04 convert → release → 261 → confirm twice → 101. Returns the order number. */
export async function produceFrames(lab: Lab): Promise<string> {
  await lab.tx('MD04');
  await lab.fill('MATNR', 'SFG-FRAME');
  await lab.act('Display list');
  await lab.link('→ Production order');
  await lab.says(/Order number 1\d+ saved/);
  const order = await lab.number(/10\d{5}/);
  await lab.tx('CO02');
  await lab.fill('AUFNR', order);
  await lab.act('Display order');
  await lab.act('Release');
  await lab.says('All components are available');
  await lab.tx('MIGO');
  await lab.select('ACTION', 'A07');
  await lab.fill('AUFNR', order);
  await lab.act('Load document');
  await lab.check('ITEMOK');
  await lab.act('Post');
  await lab.says(/Material document 49\d+ posted/);
  await confirm(lab, order, /Confirmation 10\d+ saved.*goods movements: 1, failed: 0/);
  await confirm(lab, order, /Confirmation 10\d+ saved.*goods movements: 0, failed: 0/);
  await receive(lab, 'R08', order);
  return order;
}
export async function finishOrder(lab: Lab, order: string): Promise<void> {
  await lab.tx('CO02');
  await lab.fill('AUFNR', order);
  await lab.act('Display order');
  await lab.act('TECO');
  await lab.says('technically completed (TECO)');
  await expect(lab.page.locator('#order-status')).toContainText(/TECO\s*CNF\s*DLV\s*GMPS\s*PRC\s*MACM/);
  await lab.tab('costs');
  await expect(lab.page.locator('#order-costs')).toContainText('Variance');
}
