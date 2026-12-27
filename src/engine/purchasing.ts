/** Purchase requisitions, purchase orders and the release strategy. */
import { checkReleased, findPo, findPoItem } from './goods';
import { checkCostCenter, checkPlant, checkPurchGroup, checkSloc, RELEASE_LIMIT } from './org';
import type { Db, InfoRecord, PoItem, PrItem, PurchaseOrder, PurchaseReq, Supplier } from './types';
import {
  addDays,
  fail,
  fmtQty,
  getMaterial,
  isDate,
  itemNo,
  nextNumber,
  round2,
  sum,
  today,
  touch,
} from './util';

export function findSupplier(db: Db, lifnr: string): Supplier {
  if (!lifnr) fail('Fill in all required entry fields: Supplier');
  return db.suppliers.find((s) => s.lifnr === lifnr) ?? fail(`Supplier ${lifnr} does not exist`);
}
export function purchasingSupplier(db: Db, lifnr: string): Supplier {
  const s = findSupplier(db, lifnr);
  if (!s.roles.includes('FLVN01'))
    fail(`Supplier ${lifnr} has not been created for purchasing organization 1000 (BP role FLVN01 missing)`);
  return s;
}
export const findInfoRecord = (db: Db, matnr: string, lifnr: string): InfoRecord | undefined =>
  db.infoRecords.find((r) => r.matnr === matnr && r.lifnr === lifnr);
export const infoRecordsFor = (db: Db, matnr: string): InfoRecord[] =>
  db.infoRecords.filter((r) => r.matnr === matnr);

function purchasingMaterial(db: Db, matnr: string) {
  const m = getMaterial(db, matnr);
  if (!m.views.includes('E')) fail(`Material ${matnr} not maintained by Purchasing`);
  return m;
}
export const defaultDelivery = (db: Db, matnr: string): string => {
  const m = db.materials.find((x) => x.matnr === matnr);
  return addDays(today(), m ? m.plifz + m.webaz : 0);
};
const checkQty = (qty: number, unit: string, pos: string): void => {
  if (!(qty > 0)) fail(`Enter a quantity (item ${pos})`);
  if (unit === 'EA' && !Number.isInteger(qty)) fail(`Unit EA allows no decimal places (item ${pos})`);
};

// ---------- purchase requisition ----------
export interface PrItemInput {
  matnr: string;
  menge: number;
  knttp?: '' | 'K';
  lfdat?: string;
  werks?: string;
  lgort?: string;
  ekgrp?: string;
  preis?: number;
  kostl?: string;
  lifnr?: string;
}
export function createPr(
  db: Db,
  items: PrItemInput[],
  mrp?: { banfn?: string; frgdt: string; exc96: boolean },
): PurchaseReq {
  if (!items.length) fail('No items: enter at least one item');
  const prItems = items.map((it, i): PrItem => {
    const bnfpo = itemNo(i);
    const m = purchasingMaterial(db, it.matnr);
    checkQty(it.menge, m.meins, bnfpo);
    checkPlant(it.werks ?? '1000');
    const knttp = it.knttp ?? '';
    if (knttp === 'K') checkCostCenter(it.kostl ?? '');
    const lgort = knttp === 'K' ? '' : it.lgort || m.lgpro;
    if (!knttp) checkSloc(lgort);
    const ekgrp = it.ekgrp || m.ekgrp;
    checkPurchGroup(ekgrp);
    const lfdat = it.lfdat || defaultDelivery(db, m.matnr);
    if (!isDate(lfdat)) fail(`Enter a valid delivery date (item ${bnfpo})`);
    if (!mrp && lfdat < today()) fail(`Delivery date is in the past (item ${bnfpo})`);
    if (it.lifnr) purchasingSupplier(db, it.lifnr);
    const sources = infoRecordsFor(db, m.matnr);
    const preis =
      it.preis ||
      (it.lifnr ? findInfoRecord(db, m.matnr, it.lifnr) : sources[0])?.netpr ||
      m.verpr ||
      m.stprs;
    return {
      bnfpo,
      knttp,
      matnr: m.matnr,
      menge: it.menge,
      lfdat,
      werks: '1000',
      lgort,
      ekgrp,
      preis,
      kostl: knttp === 'K' ? (it.kostl ?? '') : '',
      lifnr: it.lifnr ?? '',
      ebeln: '',
      ebelp: '',
    };
  });
  const pr: PurchaseReq = {
    banfn: mrp?.banfn ?? nextNumber(db, 'PR'),
    estkz: mrp ? 'B' : 'R',
    badat: today(),
    frgdt: mrp?.frgdt ?? today(),
    items: prItems,
    ...(mrp?.exc96 ? { exc96: true } : {}),
  };
  db.prs.push(pr);
  if (!mrp) prItems.forEach((i) => touch(db, i.matnr));
  return pr;
}
export function findPr(db: Db, banfn: string): PurchaseReq {
  if (!banfn) fail('Fill in all required entry fields: Purchase requisition');
  return db.prs.find((p) => p.banfn === banfn) ?? fail(`Purchase requisition ${banfn} does not exist`);
}
export interface OpenPrItem extends PrItem {
  banfn: string;
  estkz: 'R' | 'B';
}
export const prItems = (db: Db): OpenPrItem[] =>
  db.prs.flatMap((p) => p.items.map((i) => ({ ...i, banfn: p.banfn, estkz: p.estkz })));
export const openPrItems = (db: Db): OpenPrItem[] => prItems(db).filter((i) => !i.ebeln);

// ---------- purchase order ----------
export interface PoItemInput {
  matnr: string;
  menge: number;
  netpr?: number;
  eindt?: string;
  werks?: string;
  lgort?: string;
  knttp?: '' | 'K';
  kostl?: string;
  banfn?: string;
  bnfpo?: string;
}
export interface PoInput {
  bsart?: string;
  lifnr: string;
  ekorg?: string;
  ekgrp?: string;
  bukrs?: string;
  bedat?: string;
  items: PoItemInput[];
}
export const poValue = (po: { items: { menge: number; netpr: number }[] }): number =>
  round2(sum(po.items.map((i) => i.menge * i.netpr)));

export function createPo(db: Db, input: PoInput): PurchaseOrder {
  if ((input.bsart ?? 'NB') !== 'NB') fail(`Document type ${input.bsart} not allowed with doc. category F`);
  const supplier = purchasingSupplier(db, input.lifnr);
  if ((input.ekorg ?? '1000') !== '1000') fail(`Purchasing organization ${input.ekorg} does not exist`);
  if ((input.bukrs ?? '1000') !== '1000') fail(`Company code ${input.bukrs} does not exist`);
  if (!input.items.length) fail('Document contains no items');
  const ebeln = nextNumber(db, 'PO');
  const items = input.items.map((it, i): PoItem => {
    const ebelp = itemNo(i);
    const m = purchasingMaterial(db, it.matnr);
    checkQty(it.menge, m.meins, ebelp);
    checkPlant(it.werks ?? '1000');
    const knttp = it.knttp ?? '';
    if (knttp === 'K') checkCostCenter(it.kostl ?? '');
    const lgort = knttp === 'K' ? '' : it.lgort || m.lgpro;
    if (!knttp) checkSloc(lgort);
    const netpr = round2(it.netpr || findInfoRecord(db, m.matnr, supplier.lifnr)?.netpr || 0);
    if (!(netpr > 0))
      fail(
        `Net price must be greater than 0 (item ${ebelp}): no info record for ${m.matnr} / ${supplier.lifnr}`,
      );
    const eindt = it.eindt || defaultDelivery(db, m.matnr);
    if (!isDate(eindt)) fail(`Enter a valid delivery date (item ${ebelp})`);
    if (it.banfn) {
      const pr = findPr(db, it.banfn);
      const prItem =
        pr.items.find((p) => p.bnfpo === it.bnfpo) ??
        fail(`Item ${it.bnfpo} of requisition ${it.banfn} does not exist`);
      if (prItem.ebeln)
        fail(
          `Purchase requisition ${it.banfn} item ${it.bnfpo} has already been ordered (PO ${prItem.ebeln})`,
        );
      if (prItem.matnr !== m.matnr)
        fail(`Material differs from purchase requisition ${it.banfn} item ${it.bnfpo}`);
      prItem.ebeln = ebeln;
      prItem.ebelp = ebelp;
    }
    touch(db, m.matnr);
    return {
      ebelp,
      knttp,
      matnr: m.matnr,
      txz01: m.maktx,
      menge: it.menge,
      meins: m.meins,
      netpr,
      eindt,
      werks: '1000',
      lgort,
      kostl: knttp === 'K' ? (it.kostl ?? '') : '',
      banfn: it.banfn ?? '',
      bnfpo: it.bnfpo ?? '',
      webre: supplier.webre,
      wemng: 0,
      remng: 0,
      history: [],
    };
  });
  const ekgrp = input.ekgrp || getMaterial(db, items[0].matnr).ekgrp;
  checkPurchGroup(ekgrp);
  const po: PurchaseOrder = {
    ebeln,
    bsart: 'NB',
    bukrs: '1000',
    ekorg: '1000',
    ekgrp,
    lifnr: supplier.lifnr,
    bedat: input.bedat || today(),
    frgke: '',
    items,
  };
  if (poValue(po) >= RELEASE_LIMIT) po.frgke = 'B';
  db.pos.push(po);
  return po;
}

export interface PoChange {
  ebelp: string;
  menge: number;
  netpr: number;
  eindt: string;
}
/** ME22N. Returns true when the change reset the release. */
export function changePo(
  db: Db,
  ebeln: string,
  changes: PoChange[],
): { po: PurchaseOrder; releaseReset: boolean } {
  const po = findPo(db, ebeln);
  const before = poValue(po);
  let changed = false;
  for (const c of changes) {
    const it = findPoItem(po, c.ebelp);
    if (c.menge === it.menge && c.netpr === it.netpr && c.eindt === it.eindt) continue;
    changed = true;
    checkQty(c.menge, it.meins, it.ebelp);
    if (c.menge < it.wemng)
      fail(
        `PO quantity cannot be smaller than goods receipt quantity ${fmtQty(it.wemng)} ${it.meins} (item ${it.ebelp})`,
      );
    if (c.netpr !== it.netpr) {
      if (it.remng > 0) fail(`Price change not possible: invoices already exist for item ${it.ebelp}`);
      if (!(c.netpr > 0)) fail(`Net price must be greater than 0 (item ${it.ebelp})`);
    }
    if (!isDate(c.eindt)) fail(`Enter a valid delivery date (item ${it.ebelp})`);
    it.menge = c.menge;
    it.netpr = round2(c.netpr);
    it.eindt = c.eindt;
    touch(db, it.matnr);
  }
  if (!changed) fail('No data changed');
  const after = poValue(po);
  const wasReleased = po.frgke === 'R';
  if (after < RELEASE_LIMIT) po.frgke = '';
  else if (po.frgke === '' || after > before) po.frgke = 'B';
  return { po, releaseReset: wasReleased && po.frgke === 'B' };
}

export function releasePo(db: Db, ebeln: string): PurchaseOrder {
  const po = findPo(db, ebeln);
  if (po.frgke === '') fail(`Purchase order ${ebeln} is not subject to release (value below 50,000 INR)`);
  if (po.frgke === 'R') fail(`Purchase order ${ebeln} is already released`);
  po.frgke = 'R';
  return po;
}
export function cancelRelease(db: Db, ebeln: string): PurchaseOrder {
  const po = findPo(db, ebeln);
  if (po.frgke !== 'R') fail(`Purchase order ${ebeln} has not been released with release code 01`);
  if (po.items.some((i) => i.wemng > 0)) fail('Release cannot be cancelled: goods receipts already exist');
  po.frgke = 'B';
  return po;
}
export { checkReleased, findPo };
export const releaseText = (po: PurchaseOrder): string =>
  ({
    '': 'No release required',
    B: 'Blocked – release code 01 outstanding',
    R: 'Released – strategy S1, code 01',
  })[po.frgke];
