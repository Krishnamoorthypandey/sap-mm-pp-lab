import { beforeEach, describe, expect, it } from 'vitest';
import * as e from '../src/engine';
import { addMaterial, checkBooks, day, freshDb, lines, material } from './helpers';

let db: e.Db;
beforeEach(() => {
  db = freshDb();
});
const tubePo = (menge: number, netpr = 180) =>
  e.createPo(db, { lifnr: '100001', items: [{ matnr: 'RM-TUBE', menge, netpr }] });
const receive = (ebeln: string, menge: number, matnr = 'RM-TUBE') =>
  e.postGoods(db, {}, [{ bwart: '101', matnr, menge, lgort: '0001', ebeln, ebelp: '00010' }]);
const invoice = (ebeln: string, menge: number, wrbtr: number, xblnr = 'INV-1', gross = wrbtr) =>
  e.postInvoice(db, { bldat: e.today(), xblnr, gross, items: [{ ebeln, ebelp: '00010', menge, wrbtr }] });

describe('purchase requisition and order', () => {
  it('defaults date, price and purchasing group in the requisition', () => {
    const pr = e.createPr(db, [{ matnr: 'RM-TUBE', menge: 100 }]);
    expect(pr).toMatchObject({ banfn: '10000001', estkz: 'R' });
    expect(pr.items[0]).toMatchObject({ lfdat: day(6), preis: 180, ekgrp: '001', lgort: '0001' });
    expect(() => e.createPr(db, [{ matnr: 'SP-OIL', menge: 1, knttp: 'K' }])).toThrow('Enter a cost center');
    expect(() => e.createPr(db, [{ matnr: 'NOPE', menge: 1 }])).toThrow(/does not exist/);
  });
  it('orders a requisition item only once', () => {
    const pr = e.createPr(db, [{ matnr: 'RM-TUBE', menge: 100 }]);
    const item = { matnr: 'RM-TUBE', menge: 100, banfn: pr.banfn, bnfpo: '00010' };
    const po = e.createPo(db, { lifnr: '100001', items: [item] });
    expect(po).toMatchObject({ ebeln: '4500000002', frgke: '' });
    expect(po.items[0].netpr).toBe(180);
    expect(e.openPrItems(db)).toHaveLength(0);
    expect(() => e.createPo(db, { lifnr: '100001', items: [item] })).toThrow(/already been ordered/);
  });
  it('needs a price from the info record or from the user', () => {
    expect(() => e.createPo(db, { lifnr: '100003', items: [{ matnr: 'RM-TUBE', menge: 1 }] })).toThrow(
      /Net price/,
    );
  });
});

describe('release strategy', () => {
  it('blocks orders of 50,000 or more until ME29N', () => {
    const po = tubePo(300);
    expect(po.frgke).toBe('B');
    expect(() => receive(po.ebeln, 10)).toThrow(/not yet released/);
    e.releasePo(db, po.ebeln);
    expect(() => e.releasePo(db, po.ebeln)).toThrow(/already released/);
    e.cancelRelease(db, po.ebeln);
    e.releasePo(db, po.ebeln);
    receive(po.ebeln, 10);
    expect(() => e.cancelRelease(db, po.ebeln)).toThrow(/goods receipts/);
    expect(() => e.releasePo(db, tubePo(10).ebeln)).toThrow(/not subject to release/);
  });
  it('resets the release when the value goes up, not when it goes down', () => {
    const po = tubePo(300);
    e.releasePo(db, po.ebeln);
    const change = (menge: number) =>
      e.changePo(db, po.ebeln, [{ ebelp: '00010', menge, netpr: 180, eindt: po.items[0].eindt }]);
    expect(change(290).releaseReset).toBe(false);
    expect(po.frgke).toBe('R');
    expect(change(310).releaseReset).toBe(true);
    expect(po.frgke).toBe('B');
    change(100);
    expect(po.frgke).toBe('');
    change(400);
    expect(po.frgke).toBe('B');
  });
  it('protects quantity after the GR and price after the invoice', () => {
    const po = tubePo(100);
    receive(po.ebeln, 60);
    const base = { ebelp: '00010', eindt: po.items[0].eindt };
    expect(() => e.changePo(db, po.ebeln, [{ ...base, menge: 50, netpr: 180 }])).toThrow(
      /smaller than goods receipt/,
    );
    invoice(po.ebeln, 60, 10800);
    expect(() => e.changePo(db, po.ebeln, [{ ...base, menge: 100, netpr: 190 }])).toThrow(
      /invoices already exist/,
    );
  });
});

describe('account assignment K', () => {
  it('posts consumption instead of stock and can be reversed', () => {
    const po = e.createPo(db, {
      lifnr: '100004',
      items: [{ matnr: 'SP-OIL', menge: 6, knttp: 'K', kostl: '4200' }],
    });
    const before = material(db, 'SP-OIL').lbkum;
    const r = e.postGoods(db, {}, [
      { bwart: '101', matnr: 'SP-OIL', menge: 6, ebeln: po.ebeln, ebelp: '00010' },
    ]);
    expect(lines(db, r.belnr)).toEqual(['81 400000 KBS S 1500', '96 191100 WRX H 1500']);
    expect(db.accDocs.at(-1)?.lines[0].kostl).toBe('4200');
    expect(material(db, 'SP-OIL').lbkum).toBe(before);
    e.cancelMatDoc(db, r.mblnr);
    expect(po.items[0].wemng).toBe(0);
    checkBooks(db);
  });
});

describe('invoice verification', () => {
  it('clears GR/IR against the vendor', () => {
    const po = tubePo(100);
    expect(() => e.proposeInvoice(db, po.ebeln)).toThrow(/goods receipt first/);
    receive(po.ebeln, 60);
    expect(e.proposeInvoice(db, po.ebeln)[0]).toMatchObject({ menge: 60, wrbtr: 10800 });
    const inv = invoice(po.ebeln, 60, 10800);
    expect(inv).toMatchObject({ belnr: '5105600001', zlspr: '' });
    expect(lines(db, inv.fiBelnr)).toEqual(['31 160000 H 10800', '86 191100 WRX S 10800']);
    expect(() => e.proposeInvoice(db, po.ebeln)).toThrow(/already invoiced/);
    checkBooks(db);
  });
  it('posts only with balance 0 and refuses a duplicate reference', () => {
    const po = tubePo(100);
    receive(po.ebeln, 100);
    expect(() => invoice(po.ebeln, 50, 9000, 'A1', 9500)).toThrow('Balance not zero: 500.00 INR');
    invoice(po.ebeln, 50, 9000, 'a1');
    expect(() => invoice(po.ebeln, 50, 9000, 'A1')).toThrow(/Check if invoice already entered/);
    expect(() => invoice(po.ebeln, 60, 10800, 'A2')).toThrow(/exceeds the quantity to be invoiced by 10 EA/);
    expect(() => invoice(po.ebeln, 50, 9000, '')).toThrow(/Reference/);
  });
  it('sets payment block R above 5 % price variance and releases it', () => {
    const po = tubePo(100);
    receive(po.ebeln, 100);
    expect(invoice(po.ebeln, 50, 9450, 'OK5').zlspr).toBe('');
    const blocked = invoice(po.ebeln, 50, 9900, 'HIGH');
    expect(blocked.zlspr).toBe('R');
    expect(lines(db, blocked.fiBelnr)).toEqual([
      '31 160000 H 9900',
      '86 191100 WRX S 9000',
      '83 231000 PRD S 900',
    ]);
    e.releaseInvoice(db, blocked.belnr);
    expect(blocked).toMatchObject({ zlspr: '', wasBlocked: true });
    expect(() => e.releaseInvoice(db, blocked.belnr)).toThrow(/not blocked/);
    checkBooks(db);
  });
  it('does not allow cancelling a goods receipt that is already invoiced', () => {
    const po = tubePo(100);
    const r = receive(po.ebeln, 100);
    invoice(po.ebeln, 100, 18000);
    expect(() => e.cancelMatDoc(db, r.mblnr)).toThrow(
      /Invoiced quantity 100 EA is greater than goods receipt quantity 0 EA/,
    );
  });
  it('clears the original GR value after a price change, so GR/IR ends at zero', () => {
    const po = tubePo(100);
    receive(po.ebeln, 100);
    e.changePo(db, po.ebeln, [{ ebelp: '00010', menge: 100, netpr: 200, eindt: po.items[0].eindt }]);
    invoice(po.ebeln, 100, 20000);
    const grir = db.accDocs.flatMap((d) => d.lines).filter((l) => l.hkont === '191100');
    expect(e.balanceOf(grir)).toBe(0);
  });
});

describe('master data', () => {
  it('checks the valuation class and the lot-size fields', () => {
    expect(() => addMaterial(db, 'X1', { bklas: '7920' })).toThrow(
      'Valuation class 7920 not allowed for material type ROH',
    );
    expect(() => addMaterial(db, 'X1', { disls: 'FX' })).toThrow(/fixed lot size/);
    expect(() => addMaterial(db, 'X1', { disls: 'HB' })).toThrow(/maximum stock/);
    expect(() => addMaterial(db, 'X1', { dismm: 'VB' })).toThrow(/reorder point/);
    expect(() => addMaterial(db, 'X1', { maktx: '' })).toThrow(/Fill in all required entry fields/);
  });
  it('extends an existing material with missing views only', () => {
    const m = addMaterial(db, 'rm-bell', { verpr: 120 }, ['K', 'E']);
    expect(m.matnr).toBe('RM-BELL');
    const full = { ...m, dismm: 'PD', disls: 'EX', dispo: '002', plifz: 3 } as const;
    const r = e.createMaterial(db, full, ['K', 'E', 'D1', 'D2', 'B']);
    expect(r).toMatchObject({ extended: true });
    expect(material(db, 'RM-BELL').views).toEqual(['K', 'E', 'D1', 'D2', 'B']);
    expect(() => e.createMaterial(db, full, ['K'])).toThrow(
      'The material is already maintained for this transaction/event',
    );
    expect(() => e.changeMaterial(db, { ...material(db, 'RM-TUBE'), verpr: 1 })).toThrow(/MR21/);
  });
  it('checks business partners and info records', () => {
    const bp = {
      name: 'Bell Co',
      street: '',
      city: 'Pune',
      country: 'IN',
      roles: ['FLVN00', 'FLVN01'],
      akont: '160000',
      zterm: 'NT30',
      webre: true,
    };
    expect(() => e.createSupplier(db, { ...bp, akont: '300000' })).toThrow(/reconciliation account/);
    expect(e.createSupplier(db, bp).lifnr).toBe('100005');
    const ir = {
      matnr: 'RM-TUBE',
      lifnr: '100001',
      netpr: 1,
      aplfz: 1,
      norbm: 1,
      ekorg: '1000',
      werks: '1000',
    };
    expect(() => e.createInfoRecord(db, ir)).toThrow(/already exists/);
  });
  it('blocks recursive BOMs and explodes multi-level', () => {
    expect(() => e.saveBom(db, 'SFG-FRAME', 1, [{ idnrk: 'SFG-FRAME', menge: 1 }], 'change')).toThrow(
      /recursive/,
    );
    expect(() => e.saveBom(db, 'SFG-FRAME', 1, [{ idnrk: 'FG-BIKE', menge: 1 }], 'change')).toThrow(
      /recursive/,
    );
    const rows = e.explodeBom(db, 'FG-BIKE', 40);
    expect(rows.map((r) => [r.level, r.matnr, r.menge, r.shortage])).toEqual([
      [1, 'SFG-FRAME', 40, 40],
      [2, 'RM-TUBE', 160, 40],
      [2, 'RM-PAINT', 20, 0],
      [1, 'RM-WHEEL', 80, 40],
      [1, 'RM-SEAT', 40, 15],
    ]);
  });
  it('computes work center capacity', () => {
    expect(e.capacityHours(db.workCenters[0])).toBe(6.8);
  });
  it('resolves T-codes, redirects and OK codes', () => {
    expect(e.resolveTcode('/nme21n')).toEqual({ kind: 'open', tcode: 'ME21N' });
    expect(e.resolveTcode('migo')).toEqual({ kind: 'open', tcode: 'MIGO' });
    expect(e.resolveTcode('XK01')).toMatchObject({
      tcode: 'BP',
      note: expect.stringContaining('replaced by BP in S/4HANA'),
    });
    expect(e.resolveTcode('ZZZ9')).toEqual({ kind: 'error', text: 'Transaction ZZZ9 does not exist' });
    expect(e.resolveOkCode('MIGO')).toEqual({
      kind: 'error',
      text: 'Function code cannot be selected – use /nXXXX',
    });
    expect(e.resolveOkCode('/n')).toEqual({ kind: 'home' });
  });
});
