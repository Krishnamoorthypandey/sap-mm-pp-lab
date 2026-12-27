import { postGoods } from './goods';
import { createInfoRecord, emptyMaterial, saveBom, saveRouting, VIEWS } from './masterdata';
import { createPo, releasePo } from './purchasing';
import type { Db, Material, View } from './types';
import { addDays, today } from './util';

const mat = (matnr: string, mtart: string, maktx: string, rest: Partial<Material>): Material => ({
  ...emptyMaterial(matnr, mtart),
  maktx,
  webaz: 1,
  dismm: 'PD',
  disls: 'EX',
  dispo: mtart === 'FERT' || mtart === 'HALB' ? '001' : '002',
  ekgrp: '001',
  views: (Object.keys(VIEWS) as View[]).filter((v) => v !== 'A' || mtart === 'FERT' || mtart === 'HALB'),
  ...rest,
});

/** Builds the start data of the practice company with the engine itself, so all documents are consistent. */
export function seedDb(): Db {
  const db: Db = {
    nr: {
      PR: 10000001,
      PO: 4500000001,
      MATDOC: 4900000001,
      ACC: 5000000001,
      INV: 5105600001,
      INFO: 5300000001,
      ORDER: 1000001,
      PLANORD: 10001,
      BP: 100005,
      ROUTING: 50000001,
      CONF: 1001,
      BOM: 1,
      COGI: 1,
    },
    materials: [
      mat('FG-BIKE', 'FERT', 'City bicycle 26"', { matkl: '005', dzeit: 2, stprs: 4000, fevor: '002' }),
      mat('SFG-FRAME', 'HALB', 'Bicycle frame, painted', {
        matkl: '005',
        dzeit: 3,
        stprs: 1900,
        fevor: '001',
      }),
      mat('RM-TUBE', 'ROH', 'Steel tube 1 m', { matkl: '001', plifz: 5, verpr: 180 }),
      mat('RM-WHEEL', 'ROH', 'Wheel assembly 26"', {
        matkl: '002',
        disls: 'FX',
        bstfe: 100,
        plifz: 7,
        verpr: 650,
      }),
      mat('RM-SEAT', 'ROH', 'Saddle', {
        matkl: '002',
        dismm: 'VB',
        minbe: 40,
        disls: 'FX',
        bstfe: 100,
        plifz: 4,
        verpr: 300,
      }),
      mat('RM-PAINT', 'ROH', 'Enamel paint, red', {
        matkl: '003',
        meins: 'L',
        plifz: 3,
        verpr: 400,
        rgekz: true,
      }),
      mat('SP-OIL', 'ERSA', 'Machine oil 1 L', {
        matkl: '004',
        meins: 'L',
        dismm: 'ND',
        disls: '',
        dispo: '',
        ekgrp: '002',
        plifz: 2,
        verpr: 250,
      }),
    ],
    stock: [],
    suppliers: [
      ['100001', 'Shakti Steel Tubes', 'Chakan Industrial Area', 'Pune'],
      ['100002', 'Deccan Wheels and Components', 'Focal Point Phase 5', 'Ludhiana'],
      ['100003', 'Rangoli Industrial Paints', 'Andheri East', 'Mumbai'],
      ['100004', 'Kaveri Lubricants and MRO', 'Ambattur Estate', 'Chennai'],
    ].map(([lifnr, name, street, city]) => ({
      lifnr,
      name,
      street,
      city,
      country: 'IN',
      roles: ['FLVN00', 'FLVN01'],
      akont: '160000',
      zterm: 'NT30',
      webre: true,
    })),
    infoRecords: [],
    prs: [],
    pos: [],
    matDocs: [],
    accDocs: [],
    invoices: [],
    boms: [],
    workCenters: [
      ['WELD01', 'Welding cell', 900],
      ['PAINT01', 'Paint booth', 800],
      ['ASSY01', 'Assembly line 1', 700],
    ].map(([arbpl, ktext, rate]) => ({
      arbpl: String(arbpl),
      ktext: String(ktext),
      verwe: '0009',
      werks: '1000',
      vgwts: 'SAP1',
      steus: 'PP01',
      begin: '08:00',
      end: '16:00',
      ngrad: 85,
      count: 1,
      kostl: '4100',
      rate: Number(rate),
    })),
    routings: [],
    pirs: [],
    plannedOrders: [],
    prodOrders: [],
    confirmations: [],
    cogi: [],
    planFile: [],
  };
  const info: [string, string, number, number][] = [
    ['RM-TUBE', '100001', 180, 5],
    ['RM-WHEEL', '100002', 650, 7],
    ['RM-SEAT', '100002', 300, 4],
    ['RM-PAINT', '100003', 400, 3],
    ['SP-OIL', '100004', 250, 2],
  ];
  for (const [matnr, lifnr, netpr, aplfz] of info)
    createInfoRecord(db, { matnr, lifnr, netpr, aplfz, norbm: 1, ekorg: '1000', werks: '1000' });
  saveBom(
    db,
    'SFG-FRAME',
    1,
    [
      { idnrk: 'RM-TUBE', menge: 4 },
      { idnrk: 'RM-PAINT', menge: 0.5 },
    ],
    'create',
  );
  saveBom(
    db,
    'FG-BIKE',
    1,
    [
      { idnrk: 'SFG-FRAME', menge: 1 },
      { idnrk: 'RM-WHEEL', menge: 2 },
      { idnrk: 'RM-SEAT', menge: 1 },
    ],
    'create',
  );
  const op = (vornr: string, arbpl: string, ltxa1: string, vgw01: number, vgw02: number, vgw03: number) =>
    ({ vornr, arbpl, ltxa1, steus: 'PP01', bmsch: 1, vgw01, vgw02, vgw03 }) as const;
  saveRouting(
    db,
    'SFG-FRAME',
    [op('0010', 'WELD01', 'Cut and weld', 30, 20, 20), op('0020', 'PAINT01', 'Paint and cure', 15, 15, 10)],
    'create',
  );
  saveRouting(
    db,
    'FG-BIKE',
    [op('0010', 'ASSY01', 'Assemble', 10, 0, 30), op('0020', 'ASSY01', 'Final inspection', 0, 0, 10)],
    'create',
  );
  const opening: [string, number, string][] = [
    ['RM-TUBE', 120, '0001'],
    ['RM-WHEEL', 40, '0001'],
    ['RM-SEAT', 25, '0001'],
    ['RM-PAINT', 30, '0001'],
    ['SP-OIL', 10, '0003'],
    ['FG-BIKE', 8, '0002'],
  ];
  postGoods(
    db,
    { budat: addDays(today(), -30), bktxt: 'Opening stock' },
    opening.map(([matnr, menge, lgort]) => ({ bwart: '561', matnr, menge, lgort })),
  );
  const po = createPo(db, {
    lifnr: '100002',
    ekgrp: '001',
    items: [{ matnr: 'RM-WHEEL', menge: 100, netpr: 650, eindt: addDays(today(), 5), lgort: '0001' }],
  });
  releasePo(db, po.ebeln);
  return db;
}
