import { beforeEach, describe, expect, it } from 'vitest';
import * as e from '../src/engine';
import { addMaterial, checkBooks, day, freshDb, material } from './helpers';

let db: e.Db;
beforeEach(() => {
  db = freshDb();
});
const run = (matnr: string, extra: Partial<e.MrpParams> = {}) =>
  e.runMrp(db, { scope: 'multi', matnr, processing: 'NETCH', createPr: '1', planningMode: '1', ...extra });
const pir = (matnr: string, ...entries: [string, number][]) => {
  const old = db.pirs.some((p) => p.matnr === matnr);
  return e.savePir(
    db,
    matnr,
    'M',
    entries.map(([date, qty]) => ({ date, qty })),
    old ? 'change' : 'create',
  );
};
const plans = (matnr: string) =>
  db.plannedOrders.filter((p) => p.matnr === matnr).map((p) => [p.gsmng, p.psttr, p.pedtr]);
const reqs = (matnr: string) =>
  db.prs
    .flatMap((p) => p.items)
    .filter((i) => i.matnr === matnr)
    .map((i) => [i.menge, i.lfdat]);

describe('MRP', () => {
  it('computes low-level codes', () => {
    const c = e.lowLevelCodes(db);
    expect([c.get('FG-BIKE'), c.get('SFG-FRAME'), c.get('RM-WHEEL'), c.get('RM-TUBE')]).toEqual([0, 1, 1, 2]);
  });
  it('plans all levels with lot-for-lot, fixed lot and reorder point', () => {
    pir('FG-BIKE', ['2026-04-01', 30], ['2026-05-01', 40]);
    const rows = run('FG-BIKE');
    expect(rows.map((r) => r.matnr)).toEqual([
      'FG-BIKE',
      'RM-SEAT',
      'RM-WHEEL',
      'SFG-FRAME',
      'RM-PAINT',
      'RM-TUBE',
    ]);
    expect(plans('FG-BIKE')).toEqual([
      [22, '2026-03-30', '2026-04-01'],
      [40, '2026-04-29', '2026-05-01'],
    ]);
    expect(plans('SFG-FRAME')).toEqual([
      [22, '2026-03-27', '2026-03-30'],
      [40, '2026-04-26', '2026-04-29'],
    ]);
    // Tubes: 120 in stock − 88 − 160 → 128 short on the second date.
    expect(reqs('RM-TUBE')).toEqual([[128, '2026-04-26']]);
    // Paint: 30 − 11 − 20 → 1 L short.
    expect(reqs('RM-PAINT')).toEqual([[1, '2026-04-26']]);
    // Wheels: 40 stock + 100 on order − 44 − 80 = 16 → nothing to do.
    expect(reqs('RM-WHEEL')).toEqual([]);
    // Saddles: reorder point 40, stock 25 → one lot of 100, dated today + 4 + 1 days.
    expect(reqs('RM-SEAT')).toEqual([[100, day(5)]]);
    expect(db.prs.every((p) => p.estkz === 'B')).toBe(true);
    expect(db.prs.find((p) => p.items[0].matnr === 'RM-TUBE')?.items[0].lifnr).toBe('100001');
  });
  it('is repeatable and keeps the numbers in planning mode 1', () => {
    pir('FG-BIKE', ['2026-04-01', 30]);
    run('FG-BIKE');
    const ids = db.plannedOrders.map((p) => p.plnum);
    run('FG-BIKE');
    expect(db.plannedOrders.map((p) => p.plnum)).toEqual(ids);
    run('FG-BIKE', { planningMode: '3' });
    expect(db.plannedOrders.map((p) => p.plnum)).not.toEqual(ids);
    expect(plans('FG-BIKE')).toHaveLength(1);
  });
  it('creates as many fixed lots as needed (FX)', () => {
    pir('FG-BIKE', ['2026-04-01', 158]);
    run('FG-BIKE');
    // 150 bikes × 2 = 300 wheels − 140 = 160 short → 2 lots of 100.
    expect(reqs('RM-WHEEL').map((r) => r[0])).toEqual([100, 100]);
  });
  it('fills up to the maximum stock (HB)', () => {
    addMaterial(db, 'RM-HB', { disls: 'HB', mabst: 500 });
    pir('RM-HB', ['2026-04-01', 30]);
    run('RM-HB');
    expect(reqs('RM-HB')).toEqual([[530, '2026-04-01']]);
    const list = e.stockRequirementsList(db, 'RM-HB');
    expect(list.at(-1)?.avail).toBe(500);
  });
  it('raises exceptions 06, 07 and 96', () => {
    addMaterial(db, 'RM-SAFE', { eisbe: 50 });
    const rows = run('RM-SAFE');
    expect(rows[0].created[0]).toMatchObject({ qty: 50, finish: day(0), start: day(-5), exc: ['06', '96'] });
    expect(e.stockRequirementsList(db, 'RM-SAFE').map((r) => [r.kind, r.avail])).toEqual([
      ['Stock', 0],
      ['SafeSt', -50],
      ['PurRqs', 0],
    ]);
    db.prs[0].items[0].lfdat = day(-1);
    expect(e.stockRequirementsList(db, 'RM-SAFE').at(-1)?.exc).toEqual(['06', '07', '96']);
  });
  it('creates external planned orders with "create PR = 3" and converts them', () => {
    addMaterial(db, 'RM-EXT', {});
    pir('RM-EXT', ['2026-04-01', 30]);
    run('RM-EXT', { createPr: '3' });
    expect(db.plannedOrders[0]).toMatchObject({ paart: 'NB', beskz: 'F', gsmng: 30, psttr: '2026-03-27' });
    expect(() => e.convertPlannedOrder(db, db.plannedOrders[0].plnum)).toThrow(/external procurement/);
    e.convertToPr(db, db.plannedOrders[0].plnum);
    expect(db.plannedOrders).toHaveLength(0);
    expect(e.stockRequirementsList(db, 'RM-EXT').at(-1)?.avail).toBe(0);
  });
  it('plans only changed materials with NETCH and all with NEUPL in the plant run', () => {
    const plant = (processing: 'NETCH' | 'NEUPL') =>
      e.runMrp(db, { scope: 'plant', processing, createPr: '1', planningMode: '1' });
    plant('NEUPL');
    expect(plant('NETCH')).toHaveLength(0);
    pir('FG-BIKE', ['2026-04-01', 30]);
    expect(plant('NETCH').map((r) => r.matnr)).toContain('RM-TUBE');
    expect(plant('NEUPL')).toHaveLength(6);
    expect(() => run('SP-OIL')).toThrow(/MRP type ND/);
  });
  it('ignores finished PIR periods and dates the running period today', () => {
    expect(e.pirDate('M', '2026-02-01')).toBeNull();
    expect(e.pirDate('M', '2026-03-01')).toBe(e.today());
    expect(e.pirBuckets('M')).toHaveLength(6);
    expect(e.pirBuckets('W')).toHaveLength(8);
  });
  it('replaces the planned order by the production order, and TECO removes both sides', () => {
    pir('FG-BIKE', ['2026-04-01', 30]);
    run('FG-BIKE');
    const plan = db.plannedOrders.find((p) => p.matnr === 'SFG-FRAME');
    const { order } = e.convertPlannedOrder(db, plan?.plnum ?? '');
    expect(order).toMatchObject({ gamng: 22, gstrp: '2026-03-27', gltrp: '2026-03-30' });
    run('FG-BIKE');
    expect(plans('SFG-FRAME')).toEqual([]);
    expect(e.mrpElements(db, 'RM-TUBE').map((x) => x.kind)).toEqual(['OrdRes']);
    e.releaseOrder(db, order.aufnr);
    e.tecoOrder(db, order.aufnr);
    expect(e.mrpElements(db, 'RM-TUBE')).toEqual([]);
    expect(e.reservedQty(db, 'RM-TUBE')).toBe(0);
    e.revokeTeco(db, order.aufnr);
    expect(e.mrpElements(db, 'RM-TUBE')).toHaveLength(1);
  });
});

const confirm = (aufnr: string, vornr: string, qty: number, extra: Partial<e.ConfirmInput> = {}) => {
  const o = e.orderOf(db, aufnr);
  const op = o.ops.find((x) => x.vornr === vornr);
  if (!op) throw new Error('operation');
  return e.confirmOperation(db, {
    aufnr,
    vornr,
    type: 'F',
    yield: qty,
    scrap: 0,
    ...e.proposeActivities(op, qty),
    ...extra,
  });
};

describe('production order', () => {
  it('runs from creation to TECO with correct costs and status', () => {
    const { order } = e.createOrder(db, { matnr: 'SFG-FRAME', gamng: 10, gltrp: day(5) });
    expect(order).toMatchObject({ aufnr: '1000001', gstrp: day(2) });
    expect(e.orderStatus(order)).toBe('CRTD PRC MANC');
    // 40 tubes × 180 + 5 L × 400 = 9200; welding (30+400)/60×900 = 6450; paint (15+250)/60×800 = 3533.33
    expect(e.orderCosts(db, order)).toMatchObject({ plan: 19183.33, actual: 0 });
    expect(e.releaseOrder(db, order.aufnr).missing).toEqual([]);
    e.postGoods(db, {}, [{ bwart: '261', matnr: 'RM-TUBE', menge: 40, lgort: '0001', aufnr: order.aufnr }]);
    const c = confirm(order.aufnr, '0010', 10);
    expect(c.confirmation.rueck).toBe('1001');
    expect(c.backflush).not.toBeNull();
    expect(e.stockRow(db, 'RM-PAINT', '0001').labst).toBe(25);
    e.postGoods(db, {}, [{ bwart: '101', matnr: 'SFG-FRAME', menge: 4, lgort: '0001', aufnr: order.aufnr }]);
    expect(e.orderStatus(order)).toBe('REL PCNF PDLV GMPS PRC MACM');
    confirm(order.aufnr, '0020', 10);
    e.postGoods(db, {}, [{ bwart: '101', matnr: 'SFG-FRAME', menge: 6, lgort: '0001', aufnr: order.aufnr }]);
    const costs = e.orderCosts(db, order);
    expect(costs).toMatchObject({ actual: 19183.33, grCredit: 19000, variance: 183.33 });
    e.tecoOrder(db, order.aufnr);
    expect(e.orderStatus(order)).toBe('TECO CNF DLV GMPS PRC MACM');
    checkBooks(db);
  });
  it('sets MSPT for missing parts but still releases', () => {
    const { order } = e.createOrder(db, { matnr: 'SFG-FRAME', gamng: 100, gltrp: day(9) });
    const { missing } = e.releaseOrder(db, order.aufnr);
    expect(missing.map((m) => [m.matnr, m.required, m.available])).toEqual([
      ['RM-TUBE', 400, 120],
      ['RM-PAINT', 50, 30],
    ]);
    expect(e.orderStatus(order)).toBe('REL PRC MSPT');
  });
  it('warns without BOM or routing and creates a default operation', () => {
    addMaterial(db, 'SFG-NEW', { mtart: 'HALB' });
    const { order, warnings } = e.createOrder(db, { matnr: 'SFG-NEW', gamng: 5, gltrp: day(9) });
    expect(warnings.map((w) => w.text).join()).toMatch(/No BOM.*No routing/);
    expect(order.ops).toHaveLength(1);
    expect(() => e.createOrder(db, { matnr: 'RM-TUBE', gamng: 5, gltrp: day(9) })).toThrow(
      /procurement type F/,
    );
  });
  it('checks over-confirmation, final operations and TECO', () => {
    const { order } = e.createOrder(db, { matnr: 'FG-BIKE', gamng: 10, gltrp: day(5) });
    expect(() => confirm(order.aufnr, '0010', 1)).toThrow(/not released/);
    e.releaseOrder(db, order.aufnr);
    expect(() => confirm(order.aufnr, '0010', 11)).toThrow(
      'Total confirmed quantity exceeds order quantity by 1 EA',
    );
    confirm(order.aufnr, '0010', 4, { type: 'P' });
    confirm(order.aufnr, '0010', 5, { type: 'A' });
    expect(order.ops[0].final).toBe(false);
    confirm(order.aufnr, '0010', 1, { type: 'A' });
    expect(order.ops[0].final).toBe(true);
    expect(() => confirm(order.aufnr, '0010', 0)).toThrow(/finally confirmed/);
    e.tecoOrder(db, order.aufnr);
    expect(() => confirm(order.aufnr, '0020', 1)).toThrow(/technically completed/);
  });
  it('sends failed backflush to COGI and reposts it after new stock', () => {
    const { order } = e.createOrder(db, { matnr: 'SFG-FRAME', gamng: 100, gltrp: day(9) });
    e.releaseOrder(db, order.aufnr);
    const r = confirm(order.aufnr, '0010', 70, { scrap: 10, type: 'P' });
    expect(r.failed).toEqual(['Deficit of SL Unrestricted-use 10 L : RM-PAINT 1000 0001']);
    expect(db.confirmations).toHaveLength(1);
    expect(db.cogi[0]).toMatchObject({ matnr: 'RM-PAINT', menge: 40, bwart: '261' });
    expect(() => e.tecoOrder(db, order.aufnr)).toThrow(/COGI/);
    expect(() => e.transact(db, (d) => e.repostCogi(d, db.cogi[0].id))).toThrow(/Deficit/);
    e.postGoods(db, {}, [{ bwart: '501', matnr: 'RM-PAINT', menge: 20, lgort: '0001' }]);
    e.repostCogi(db, db.cogi[0].id);
    expect(db.cogi).toEqual([]);
    expect(order.comps.find((c) => c.matnr === 'RM-PAINT')?.enmng).toBe(40);
    expect(material(db, 'RM-PAINT').lbkum).toBe(10);
    checkBooks(db);
  });
});
