import { beforeEach, describe, expect, it } from 'vitest';
import * as e from '../src/engine';
import { checkBooks, day, freshDb, lines, material } from './helpers';

let db: e.Db;
beforeEach(() => {
  db = freshDb();
});
const stock = (matnr: string, lgort = '0001') => e.stockRow(db, matnr, lgort);
const snapshot = () =>
  JSON.stringify([
    db.stock.filter((s) => s.labst || s.insme || s.speme),
    db.materials.map((m) => [m.lbkum, m.salk3]),
  ]);

describe('seed data', () => {
  it('is consistent and matches the practice company', () => {
    checkBooks(db);
    expect(stock('RM-TUBE').labst).toBe(120);
    expect(stock('FG-BIKE', '0002').labst).toBe(8);
    expect(db.pos[0]).toMatchObject({ ebeln: '4500000001', frgke: 'R', lifnr: '100002' });
    expect(db.matDocs[0]).toMatchObject({ mblnr: '4900000001', budat: day(-30) });
    expect(db.infoRecords.map((r) => r.infnr)).toEqual([
      '5300000001',
      '5300000002',
      '5300000003',
      '5300000004',
      '5300000005',
    ]);
  });
});

describe('valuation', () => {
  it('recalculates the moving average price from a PO receipt', () => {
    const po = e.createPo(db, { lifnr: '100001', items: [{ matnr: 'RM-TUBE', menge: 80, netpr: 230 }] });
    const r = e.postGoods(db, {}, [
      { bwart: '101', matnr: 'RM-TUBE', menge: 80, lgort: '0001', ebeln: po.ebeln, ebelp: '00010' },
    ]);
    // (120 × 180 + 80 × 230) / 200 = 200
    expect(material(db, 'RM-TUBE')).toMatchObject({ verpr: 200, lbkum: 200, salk3: 40000 });
    expect(lines(db, r.belnr)).toEqual(['89 300000 BSX S 18400', '96 191100 WRX H 18400']);
    checkBooks(db);
  });
  it('values issues at the current moving average and clears the value with the last piece', () => {
    e.createInfoRecord(db, {
      matnr: 'SP-OIL',
      lifnr: '100003',
      netpr: 1,
      aplfz: 1,
      norbm: 1,
      ekorg: '1000',
      werks: '1000',
    });
    const po = e.createPo(db, { lifnr: '100003', items: [{ matnr: 'SP-OIL', menge: 3, netpr: 333.33 }] });
    e.postGoods(db, {}, [
      { bwart: '101', matnr: 'SP-OIL', menge: 3, lgort: '0003', ebeln: po.ebeln, ebelp: '00010' },
    ]);
    e.postGoods(db, {}, [{ bwart: '201', matnr: 'SP-OIL', menge: 7, lgort: '0003', kostl: '4200' }]);
    e.postGoods(db, {}, [{ bwart: '201', matnr: 'SP-OIL', menge: 6, lgort: '0003', kostl: '4200' }]);
    expect(material(db, 'SP-OIL')).toMatchObject({ lbkum: 0, salk3: 0 });
    checkBooks(db);
  });
  it('posts the difference to PRD for price control S', () => {
    e.createInfoRecord(db, {
      matnr: 'FG-BIKE',
      lifnr: '100001',
      netpr: 4200,
      aplfz: 1,
      norbm: 1,
      ekorg: '1000',
      werks: '1000',
    });
    const po = e.createPo(db, { lifnr: '100001', items: [{ matnr: 'FG-BIKE', menge: 2 }] });
    const r = e.postGoods(db, {}, [
      { bwart: '101', matnr: 'FG-BIKE', menge: 2, lgort: '0002', ebeln: po.ebeln, ebelp: '00010' },
    ]);
    expect(lines(db, r.belnr)).toEqual([
      '89 792000 BSX S 8000',
      '83 231000 PRD S 400',
      '96 191100 WRX H 8400',
    ]);
    expect(material(db, 'FG-BIKE')).toMatchObject({ stprs: 4000, salk3: 40000 });
    const c = e.cancelMatDoc(db, r.mblnr);
    expect(lines(db, c.belnr)).toEqual([
      '99 792000 BSX H 8000',
      '93 231000 PRD H 400',
      '86 191100 WRX S 8400',
    ]);
    checkBooks(db);
  });
});

describe('every movement type and its reversal', () => {
  const cases: { mv: string; item: Omit<e.GmItem, 'bwart'>; acc: string[] }[] = [
    {
      mv: '201',
      item: { matnr: 'SP-OIL', menge: 4, lgort: '0003', kostl: '4200' },
      acc: ['99 304000 BSX H 1000', '81 400000 GBB-VBR S 1000'],
    },
    {
      mv: '501',
      item: { matnr: 'RM-SEAT', menge: 5, lgort: '0001' },
      acc: ['89 300000 BSX S 1500', '91 399999 GBB-ZOB H 1500'],
    },
    {
      mv: '551',
      item: { matnr: 'RM-SEAT', menge: 5, lgort: '0001' },
      acc: ['99 300000 BSX H 1500', '81 410100 GBB-VNG S 1500'],
    },
    {
      mv: '561',
      item: { matnr: 'RM-SEAT', menge: 5, lgort: '0001' },
      acc: ['89 300000 BSX S 1500', '91 399999 GBB-BSA H 1500'],
    },
    { mv: '311', item: { matnr: 'RM-SEAT', menge: 5, lgort: '0001', umlgo: '0003' }, acc: [] },
    { mv: '344', item: { matnr: 'RM-SEAT', menge: 5, lgort: '0001' }, acc: [] },
  ];
  it.each(cases)('$mv', ({ mv, item, acc }) => {
    const before = snapshot();
    const r = e.postGoods(db, {}, [{ bwart: mv, ...item }]);
    expect(snapshot()).not.toBe(before);
    expect(r.belnr ? lines(db, r.belnr) : []).toEqual(acc);
    const c = e.cancelMatDoc(db, r.mblnr);
    expect(db.matDocs.at(-1)?.items[0].bwart).toBe(e.MOVEMENTS[mv].reversal);
    expect(snapshot()).toBe(before);
    expect(() => e.cancelMatDoc(db, r.mblnr)).toThrow(/already been cancelled/);
    expect(() => e.cancelMatDoc(db, c.mblnr)).toThrow(/itself a cancellation/);
    checkBooks(db);
  });
  it('261 / 262 update the reservation and the order', () => {
    const { order } = e.createOrder(db, { matnr: 'SFG-FRAME', gamng: 10, gltrp: day(5) });
    const issue = { bwart: '261', matnr: 'RM-TUBE', menge: 40, lgort: '0001', aufnr: order.aufnr };
    expect(() => e.postGoods(db, {}, [issue])).toThrow(/not released/);
    e.releaseOrder(db, order.aufnr);
    const r = e.postGoods(db, {}, [issue]);
    expect(lines(db, r.belnr)).toEqual(['99 300000 BSX H 7200', '81 400000 GBB-VBR S 7200']);
    expect(order.comps[0].enmng).toBe(40);
    e.cancelMatDoc(db, r.mblnr);
    expect(order.comps[0].enmng).toBe(0);
    e.postGoods(db, {}, [issue]);
    e.tecoOrder(db, order.aufnr);
    expect(() => e.postGoods(db, {}, [{ ...issue, menge: 1 }])).toThrow(/technically completed/);
    checkBooks(db);
  });
  it('101 / 102 for an order uses the standard price and GBB-AUF', () => {
    const { order } = e.createOrder(db, { matnr: 'SFG-FRAME', gamng: 10, gltrp: day(5) });
    e.releaseOrder(db, order.aufnr);
    const gr = { bwart: '101', matnr: 'SFG-FRAME', menge: 6, lgort: '0001', aufnr: order.aufnr };
    const r = e.postGoods(db, {}, [gr]);
    expect(lines(db, r.belnr)).toEqual(['89 790000 BSX S 11400', '91 895000 GBB-AUF H 11400']);
    expect(() => e.postGoods(db, {}, [gr])).toThrow('Order quantity exceeded by 2 EA');
    e.cancelMatDoc(db, r.mblnr);
    expect(order.wemng).toBe(0);
    checkBooks(db);
  });
  it('321 / 322 and 343 / 344 move stock types without an accounting document', () => {
    const r = e.postGoods(db, {}, [
      {
        bwart: '101',
        matnr: 'RM-WHEEL',
        menge: 60,
        lgort: '0001',
        insmk: 'X',
        ebeln: '4500000001',
        ebelp: '00010',
      },
    ]);
    expect(stock('RM-WHEEL')).toMatchObject({ labst: 40, insme: 60 });
    const release = e.postGoods(db, {}, [{ bwart: '321', matnr: 'RM-WHEEL', menge: 50, lgort: '0001' }]);
    expect(release.belnr).toBe('');
    expect(stock('RM-WHEEL')).toMatchObject({ labst: 90, insme: 10 });
    expect(() => e.cancelMatDoc(db, r.mblnr)).toThrow(
      'Deficit of SL Quality inspection 50 EA : RM-WHEEL 1000 0001',
    );
    e.cancelMatDoc(db, release.mblnr);
    e.postGoods(db, {}, [
      {
        bwart: '101',
        matnr: 'RM-WHEEL',
        menge: 40,
        lgort: '0001',
        insmk: 'S',
        ebeln: '4500000001',
        ebelp: '00010',
      },
    ]);
    e.postGoods(db, {}, [{ bwart: '343', matnr: 'RM-WHEEL', menge: 40, lgort: '0001' }]);
    expect(stock('RM-WHEEL')).toMatchObject({ labst: 80, insme: 60, speme: 0 });
    checkBooks(db);
  });
  it('122 returns part of a PO receipt, 123 reverses the return', () => {
    const r = e.postGoods(db, {}, [
      { bwart: '101', matnr: 'RM-WHEEL', menge: 100, lgort: '0001', ebeln: '4500000001', ebelp: '00010' },
    ]);
    const ret = e.returnDelivery(db, r.mblnr, [{ zeile: '0001', menge: 30 }]);
    expect(lines(db, ret.belnr)).toEqual(['99 300000 BSX H 19500', '86 191100 WRX S 19500']);
    expect(db.pos[0].items[0].wemng).toBe(70);
    expect(() => e.returnDelivery(db, r.mblnr, [{ zeile: '0001', menge: 71 }])).toThrow(
      'Return quantity exceeded by 1 EA',
    );
    expect(() => e.cancelMatDoc(db, r.mblnr)).toThrow(/Return deliveries exist/);
    e.cancelMatDoc(db, ret.mblnr);
    expect(db.pos[0].items[0].wemng).toBe(100);
    expect(() => e.returnDelivery(db, '4900000001', [{ zeile: '0001', menge: 1 }])).toThrow(
      /only possible for a goods receipt 101/,
    );
    expect(() => e.postGoods(db, {}, [{ bwart: '122', matnr: 'RM-WHEEL', menge: 1 }])).toThrow(/A02/);
    checkBooks(db);
  });
});

describe('checks', () => {
  it('reports a stock deficit like SAP', () => {
    expect(() =>
      e.postGoods(db, {}, [{ bwart: '551', matnr: 'RM-TUBE', menge: 140, lgort: '0001' }]),
    ).toThrow('Deficit of SL Unrestricted-use 20 EA : RM-TUBE 1000 0001');
  });
  it('checks required fields, dates and over-delivery', () => {
    const oil = { bwart: '201', matnr: 'SP-OIL', menge: 1, lgort: '0003' };
    expect(() => e.postGoods(db, {}, [oil])).toThrow('Enter a cost center');
    expect(() => e.postGoods(db, {}, [{ ...oil, kostl: '9999' }])).toThrow(/Cost center/);
    expect(() => e.postGoods(db, {}, [])).toThrow(/Item OK/);
    expect(() => e.postGoods(db, { budat: day(1) }, [{ ...oil, kostl: '4200' }])).toThrow(/future/);
    expect(() => e.postGoods(db, {}, [{ bwart: '311', matnr: 'RM-SEAT', menge: 1, lgort: '0001' }])).toThrow(
      /receiving/,
    );
    expect(() =>
      e.postGoods(db, {}, [
        { bwart: '101', matnr: 'RM-WHEEL', menge: 110, lgort: '0001', ebeln: '4500000001', ebelp: '00010' },
      ]),
    ).toThrow('PO quantity exceeded by 10 EA');
    expect(() =>
      e.postGoods(db, {}, [{ bwart: '501', matnr: 'RM-TUBE', menge: 1.5, lgort: '0001' }]),
    ).toThrow(/no decimal/);
  });
  it('leaves the data untouched when a multi-item posting fails', () => {
    const before = JSON.stringify(db);
    expect(() =>
      e.transact(db, (d) =>
        e.postGoods(d, {}, [
          { bwart: '551', matnr: 'RM-SEAT', menge: 1, lgort: '0001' },
          { bwart: '551', matnr: 'RM-TUBE', menge: 999, lgort: '0001' },
        ]),
      ),
    ).toThrow(/Deficit/);
    expect(JSON.stringify(db)).toBe(before);
  });
  it('keeps every table readable with matching column counts', () => {
    for (const [name, t] of Object.entries(e.TABLES))
      for (const row of t.rows(db)) expect(row.length, name).toBe(t.cols.length);
  });
});
