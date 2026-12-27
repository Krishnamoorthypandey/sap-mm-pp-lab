/** Goods movements, valuation and the accounting document (MIGO). */
import { checkCostCenter, checkPlant, checkSloc, GL, PLANT, SLOCS, VALUATION_CLASSES } from './org';
import { checkOrderForGoods, orderOf } from './orderutil';
import type {
  AccDoc,
  AccLine,
  Db,
  MatDoc,
  MatDocItem,
  Material,
  PoItem,
  PurchaseOrder,
  StockRow,
  StockType,
} from './types';
import {
  fail,
  fmtQty,
  getMaterial,
  isDate,
  nextNumber,
  round2,
  round3,
  sum,
  today,
  touch,
  year,
} from './util';

export interface MovementType {
  text: string;
  /** Movement type that reverses this one. */
  reversal: string;
}
export const MOVEMENTS: Record<string, MovementType> = {
  '101': { text: 'Goods receipt (purchase order / order)', reversal: '102' },
  '102': { text: 'Goods receipt – reversal', reversal: '' },
  '122': { text: 'Return delivery to supplier', reversal: '123' },
  '123': { text: 'Return delivery – reversal', reversal: '' },
  '201': { text: 'Goods issue for cost center', reversal: '202' },
  '202': { text: 'Goods issue for cost center – reversal', reversal: '' },
  '261': { text: 'Goods issue for order', reversal: '262' },
  '262': { text: 'Goods issue for order – reversal', reversal: '' },
  '311': { text: 'Transfer storage location', reversal: '312' },
  '312': { text: 'Transfer storage location – reversal', reversal: '' },
  '321': { text: 'Quality inspection to unrestricted', reversal: '322' },
  '322': { text: 'Quality inspection to unrestricted – reversal', reversal: '' },
  '343': { text: 'Blocked to unrestricted', reversal: '344' },
  '344': { text: 'Unrestricted to blocked', reversal: '343' },
  '501': { text: 'Receipt without purchase order', reversal: '502' },
  '502': { text: 'Receipt without purchase order – reversal', reversal: '' },
  '551': { text: 'Goods issue for scrapping', reversal: '552' },
  '552': { text: 'Goods issue for scrapping – reversal', reversal: '' },
  '561': { text: 'Initial entry of stock balances', reversal: '562' },
  '562': { text: 'Initial entry of stock balances – reversal', reversal: '' },
};

export const STOCK_TYPES: Record<StockType, string> = {
  '': 'Unrestricted-use',
  X: 'Quality inspection',
  S: 'Blocked',
};
const STOCK_FIELD: Record<StockType, 'labst' | 'insme' | 'speme'> = { '': 'labst', X: 'insme', S: 'speme' };

export interface GmHeader {
  budat?: string;
  bldat?: string;
  bktxt?: string;
  xblnr?: string;
  tcode?: string;
}
export interface GmItem {
  bwart: string;
  matnr: string;
  menge: number;
  werks?: string;
  lgort?: string;
  umlgo?: string;
  insmk?: StockType;
  kostl?: string;
  ebeln?: string;
  ebelp?: string;
  aufnr?: string;
}
export interface GmResult {
  mblnr: string;
  belnr: string;
}

// ---------- stock ----------
export function stockRow(db: Db, matnr: string, lgort: string): StockRow {
  let row = db.stock.find((s) => s.matnr === matnr && s.lgort === lgort);
  if (!row) {
    row = { matnr, lgort, labst: 0, insme: 0, speme: 0 };
    db.stock.push(row);
  }
  return row;
}
export function totalStock(db: Db, matnr: string): { labst: number; insme: number; speme: number } {
  const rows = db.stock.filter((s) => s.matnr === matnr);
  return {
    labst: round3(sum(rows.map((r) => r.labst))),
    insme: round3(sum(rows.map((r) => r.insme))),
    speme: round3(sum(rows.map((r) => r.speme))),
  };
}
export function deficitText(m: Material, type: StockType, missing: number, lgort: string): string {
  return `Deficit of SL ${STOCK_TYPES[type]} ${fmtQty(missing)} ${m.meins} : ${m.matnr} ${PLANT.werks} ${lgort}`;
}
function moveStock(db: Db, m: Material, lgort: string, type: StockType, delta: number): void {
  const row = stockRow(db, m.matnr, lgort);
  const next = round3(row[STOCK_FIELD[type]] + delta);
  if (next < 0) fail(deficitText(m, type, -next, lgort));
  row[STOCK_FIELD[type]] = next;
}

// ---------- valuation ----------
/** Current valuation price: standard price, or moving average = value / quantity. */
export const currentPrice = (m: Material): number =>
  m.vprsv === 'S' ? m.stprs : m.lbkum > 0 ? m.salk3 / m.lbkum : m.verpr;

/**
 * Changes valuated stock and returns the amount posted to the inventory account.
 * `external` is the value from outside (PO value or value of the document being reversed).
 */
function valuate(m: Material, qty: number, sign: 1 | -1, external?: number): number {
  let value: number;
  if (m.vprsv === 'S') value = round2(qty * m.stprs);
  else {
    value = round2(external ?? qty * currentPrice(m));
    if (sign < 0) {
      const left = round3(m.lbkum - qty);
      if (left <= 0) value = m.salk3;
      else if (value >= m.salk3) value = round2(qty * currentPrice(m));
    }
  }
  m.lbkum = round3(m.lbkum + sign * qty);
  m.salk3 = round2(m.salk3 + sign * value);
  if (m.vprsv === 'V' && m.lbkum > 0) m.verpr = round2(m.salk3 / m.lbkum);
  return value;
}

// ---------- accounting document ----------
const POSTING_KEYS: Record<string, [string, string]> = {
  BSX: ['89', '99'],
  WRX: ['86', '96'],
  GBB: ['81', '91'],
  KBS: ['81', '91'],
  PRD: ['83', '93'],
};
export function accLine(ktosl: string, hkont: string, debit: number, extra: Partial<AccLine> = {}): AccLine {
  const side = debit >= 0 ? 'S' : 'H';
  const keys = POSTING_KEYS[ktosl.split('-')[0]] ?? ['40', '31'];
  return {
    buzei: '',
    bschl: side === 'S' ? keys[0] : keys[1],
    hkont,
    sgtxt: GL[hkont],
    ktosl,
    shkzg: side,
    dmbtr: round2(Math.abs(debit)),
    zuonr: '',
    matnr: '',
    kostl: '',
    aufnr: '',
    lifnr: '',
    ...extra,
  };
}
export const balanceOf = (lines: AccLine[]): number =>
  round2(sum(lines.map((l) => (l.shkzg === 'S' ? l.dmbtr : -l.dmbtr))));

export function postAccDoc(
  db: Db,
  head: Omit<AccDoc, 'belnr' | 'gjahr' | 'lines'>,
  lines: AccLine[],
): string {
  const used = lines.filter((l) => l.dmbtr !== 0);
  if (!used.length) return '';
  const balance = balanceOf(used);
  if (balance !== 0) fail(`Balance not zero: ${balance.toFixed(2)}`);
  const belnr = nextNumber(db, 'ACC');
  db.accDocs.push({
    ...head,
    belnr,
    gjahr: year(head.budat),
    lines: used.map((l, i) => ({ ...l, buzei: String(i + 1).padStart(3, '0') })),
  });
  return belnr;
}

// ---------- purchase order side ----------
export function findPo(db: Db, ebeln: string): PurchaseOrder {
  if (!ebeln) fail('Fill in all required entry fields: Purchase order');
  return db.pos.find((p) => p.ebeln === ebeln) ?? fail(`Purchasing document ${ebeln} does not exist`);
}
export function findPoItem(po: PurchaseOrder, ebelp: string): PoItem {
  return (
    po.items.find((i) => i.ebelp === ebelp) ?? fail(`Item ${ebelp} does not exist in document ${po.ebeln}`)
  );
}
export function checkReleased(po: PurchaseOrder): void {
  if (po.frgke === 'B') fail(`Purchasing document ${po.ebeln} not yet released (release in ME29N)`);
}

interface Ctx {
  mblnr: string;
  budat: string;
  lines: AccLine[];
}
interface ItemRef {
  value: number;
  smbln: string;
  smblp: string;
}

function applyItem(db: Db, ctx: Ctx, input: GmItem, index: number, ref?: ItemRef): MatDocItem {
  const mv = MOVEMENTS[input.bwart] ?? fail(`Movement type ${input.bwart || '___'} does not exist`);
  const m = getMaterial(db, input.matnr);
  const bwart = input.bwart;
  const qty = round3(input.menge);
  checkPlant(input.werks ?? PLANT.werks);
  if (!(qty > 0)) fail(`Enter a quantity for item ${index + 1} (${m.matnr})`);
  if (m.meins === 'EA' && !Number.isInteger(qty)) fail(`Unit EA allows no decimal places: ${m.matnr}`);

  const item: MatDocItem = {
    zeile: String(index + 1).padStart(4, '0'),
    bwart,
    matnr: m.matnr,
    werks: PLANT.werks,
    lgort: input.lgort ?? '',
    umlgo: '',
    insmk: input.insmk ?? '',
    menge: qty,
    meins: m.meins,
    dmbtr: 0,
    shkzg: 'S',
    lifnr: '',
    ebeln: input.ebeln ?? '',
    ebelp: input.ebelp ?? '',
    aufnr: input.aufnr ?? '',
    kostl: input.kostl ?? '',
    smbln: ref?.smbln ?? '',
    smblp: ref?.smblp ?? '',
  };
  const isReturn = ['102', '122'].includes(bwart);
  const isReceipt = ['101', '123'].includes(bwart);
  const consumptionPo =
    (isReturn || isReceipt) &&
    item.ebeln !== '' &&
    findPoItem(findPo(db, item.ebeln), item.ebelp).knttp === 'K';

  if (!consumptionPo) {
    checkSloc(item.lgort);
    if (!m.views.includes('B'))
      fail(`Accounting data not yet maintained for material ${m.matnr} in plant ${PLANT.werks}`);
  }
  const info = { matnr: m.matnr };
  const bsx = VALUATION_CLASSES[m.bklas]?.hkont ?? '';
  const post = (ktosl: string, hkont: string, debit: number, extra: Partial<AccLine> = {}): void => {
    ctx.lines.push(accLine(ktosl, hkont, round2(debit), { ...info, ...extra }));
  };

  if (isReturn || isReceipt) {
    const sign: 1 | -1 = isReceipt ? 1 : -1;
    item.shkzg = sign > 0 ? 'S' : 'H';
    if (item.ebeln) {
      const po = findPo(db, item.ebeln);
      const poItem = findPoItem(po, item.ebelp);
      checkReleased(po);
      if (poItem.matnr !== m.matnr)
        fail(`Material ${m.matnr} does not match PO item ${po.ebeln} ${poItem.ebelp}`);
      const next = round3(poItem.wemng + sign * qty);
      if (next > poItem.menge)
        fail(
          `PO quantity exceeded by ${fmtQty(round3(next - poItem.menge))} ${m.meins} : ${m.matnr} ${PLANT.werks} ${item.lgort}`.trim(),
        );
      if (next < 0)
        fail(`Quantity to be reversed is greater than the goods receipt quantity (item ${poItem.ebelp})`);
      if (sign < 0 && poItem.webre && next < poItem.remng)
        fail(
          `Invoiced quantity ${fmtQty(poItem.remng)} ${m.meins} is greater than goods receipt quantity ${fmtQty(next)} ${m.meins}`,
        );
      const external = ref ? ref.value : round2(qty * poItem.netpr);
      item.lifnr = po.lifnr;
      const assign = { zuonr: `${po.ebeln}${poItem.ebelp}` };
      if (poItem.knttp === 'K') {
        item.kostl = poItem.kostl;
        item.lgort = '';
        item.insmk = '';
        post('KBS', '400000', sign * external, { kostl: poItem.kostl, ...assign });
      } else {
        moveStock(db, m, item.lgort, item.insmk, sign * qty);
        const stockValue = valuate(m, qty, sign, external);
        post('BSX', bsx, sign * stockValue, assign);
        post('PRD', '231000', sign * (external - stockValue), assign);
      }
      post('WRX', '191100', -sign * external, assign);
      item.dmbtr = external;
      poItem.wemng = next;
      poItem.history.push({
        vgabe: '1',
        bwart,
        belnr: ctx.mblnr,
        buzei: item.zeile,
        budat: ctx.budat,
        menge: sign * qty,
        dmbtr: sign * external,
        arewr: 0,
      });
    } else if (item.aufnr && ['101', '102'].includes(bwart)) {
      const o = orderOf(db, item.aufnr);
      checkOrderForGoods(o);
      if (o.matnr !== m.matnr) fail(`Material ${m.matnr} does not match order ${o.aufnr}`);
      const next = round3(o.wemng + sign * qty);
      if (next > o.gamng)
        fail(`Order quantity exceeded by ${fmtQty(round3(next - o.gamng))} ${m.meins} : order ${o.aufnr}`);
      if (next < 0)
        fail(`Quantity to be reversed is greater than the goods receipt quantity (order ${o.aufnr})`);
      moveStock(db, m, item.lgort, item.insmk, sign * qty);
      const value = valuate(m, qty, sign, ref?.value);
      post('BSX', bsx, sign * value, { aufnr: o.aufnr });
      post('GBB-AUF', '895000', -sign * value, { aufnr: o.aufnr });
      item.dmbtr = value;
      o.wemng = next;
      o.gmps = true;
    } else fail(`Movement type ${bwart} requires a purchase order or an order`);
  } else if (['201', '261', '551', '202', '262', '552'].includes(bwart)) {
    const sign: 1 | -1 = ['201', '261', '551'].includes(bwart) ? -1 : 1;
    item.shkzg = sign > 0 ? 'S' : 'H';
    if (bwart === '201' || bwart === '202') checkCostCenter(item.kostl);
    if (bwart === '261' || bwart === '262') {
      if (!item.aufnr) fail('Enter an order');
      const o = orderOf(db, item.aufnr);
      checkOrderForGoods(o);
      const comp = o.comps.find((c) => c.matnr === m.matnr);
      if (comp) comp.enmng = round3(comp.enmng - sign * qty);
      if (comp && comp.enmng < 0)
        fail(`Quantity returned is greater than the quantity withdrawn : ${m.matnr}`);
      o.gmps = true;
    }
    moveStock(db, m, item.lgort, '', sign * qty);
    item.insmk = '';
    const value = valuate(m, qty, sign, ref?.value);
    post('BSX', bsx, sign * value);
    const scrap = bwart.startsWith('55');
    post(scrap ? 'GBB-VNG' : 'GBB-VBR', scrap ? '410100' : '400000', -sign * value, {
      kostl: item.kostl,
      aufnr: item.aufnr,
    });
    item.dmbtr = value;
  } else if (['501', '502', '561', '562'].includes(bwart)) {
    const sign: 1 | -1 = ['501', '561'].includes(bwart) ? 1 : -1;
    item.shkzg = sign > 0 ? 'S' : 'H';
    moveStock(db, m, item.lgort, item.insmk, sign * qty);
    const value = valuate(m, qty, sign, ref?.value);
    post('BSX', bsx, sign * value);
    post(bwart.startsWith('56') ? 'GBB-BSA' : 'GBB-ZOB', '399999', -sign * value);
    item.dmbtr = value;
  } else if (['311', '312'].includes(bwart)) {
    item.umlgo = input.umlgo ?? '';
    if (!item.umlgo) fail('Enter the receiving storage location');
    checkSloc(item.umlgo);
    if (item.umlgo === item.lgort) fail('Issuing and receiving storage location are the same');
    const [from, to] = bwart === '311' ? [item.lgort, item.umlgo] : [item.umlgo, item.lgort];
    moveStock(db, m, from, '', -qty);
    moveStock(db, m, to, '', qty);
  } else {
    const route: Record<string, [StockType, StockType]> = {
      '321': ['X', ''],
      '322': ['', 'X'],
      '343': ['S', ''],
      '344': ['', 'S'],
    };
    const [from, to] = route[bwart] ?? fail(`Movement type ${bwart} (${mv.text}) is not supported here`);
    moveStock(db, m, item.lgort, from, -qty);
    moveStock(db, m, item.lgort, to, qty);
    item.insmk = from;
  }
  touch(db, m.matnr);
  return item;
}

function post(db: Db, header: GmHeader, items: GmItem[], refs: ItemRef[] = [], cancels = ''): GmResult {
  if (!items.length) fail('No item was selected. Set the "Item OK" indicator');
  const budat = header.budat ?? today();
  if (!isDate(budat)) fail('Enter a valid posting date');
  if (budat > today()) fail('Posting date is in the future: posting only possible in the current period');
  const mblnr = nextNumber(db, 'MATDOC');
  const ctx: Ctx = { mblnr, budat, lines: [] };
  const docItems = items.map((it, i) => applyItem(db, ctx, it, i, refs[i]));
  const first = docItems[0];
  const receipt = ['101', '102', '122', '123'].includes(first.bwart);
  const blart = receipt && first.ebeln ? 'WE' : 'WA';
  const bldat = header.bldat || budat;
  const doc: MatDoc = {
    mblnr,
    mjahr: year(budat),
    blart,
    budat,
    bldat,
    cpudt: today(),
    bktxt: header.bktxt ?? '',
    xblnr: header.xblnr ?? '',
    tcode: header.tcode ?? 'MIGO',
    belnr: '',
    cancelledBy: '',
    cancels,
    items: docItems,
  };
  doc.belnr = postAccDoc(
    db,
    { blart, budat, bldat, awtyp: 'MKPF', awkey: mblnr, bktxt: doc.bktxt, xblnr: doc.xblnr },
    ctx.lines,
  );
  db.matDocs.push(doc);
  return { mblnr, belnr: doc.belnr };
}

/** Posts a goods movement: material document plus accounting document when the value changes. */
export function postGoods(db: Db, header: GmHeader, items: GmItem[]): GmResult {
  for (const it of items)
    if (['122', '123'].includes(it.bwart))
      fail('Post a return delivery with action A02 and reference to a material document');
  return post(db, header, items);
}

export function findMatDoc(db: Db, mblnr: string): MatDoc {
  if (!mblnr) fail('Fill in all required entry fields: Material document');
  return db.matDocs.find((d) => d.mblnr === mblnr) ?? fail(`Material document ${mblnr} does not exist`);
}
const refOf = (doc: MatDoc, it: MatDocItem, menge = it.menge): ItemRef => ({
  value: round2((it.dmbtr * menge) / it.menge),
  smbln: doc.mblnr,
  smblp: it.zeile,
});

/** A03: reverses a whole material document, once. */
export function cancelMatDoc(db: Db, mblnr: string, header: GmHeader = {}): GmResult {
  const doc = findMatDoc(db, mblnr);
  if (doc.cancelledBy)
    fail(`Material document ${mblnr} has already been cancelled with document ${doc.cancelledBy}`);
  if (doc.cancels) fail(`Material document ${mblnr} is itself a cancellation and cannot be cancelled`);
  const items = doc.items.map((it): GmItem => {
    const reversal = MOVEMENTS[it.bwart].reversal || fail(`Movement type ${it.bwart} cannot be cancelled`);
    return { ...it, bwart: reversal };
  });
  if (doc.items.some((it) => it.bwart === '101' && returnedQty(db, mblnr, it.zeile) > 0))
    fail(`Return deliveries exist for material document ${mblnr}: cancellation not possible`);
  const result = post(
    db,
    header,
    items,
    doc.items.map((it) => refOf(doc, it)),
    mblnr,
  );
  doc.cancelledBy = result.mblnr;
  return result;
}

/** Quantity already returned with 122 (net of 123) against an item of a goods receipt. */
export function returnedQty(db: Db, mblnr: string, zeile: string): number {
  return round3(
    sum(
      db.matDocs
        .filter((d) => !d.cancelledBy && !d.cancels)
        .flatMap((d) => d.items)
        .filter((i) => i.bwart === '122' && i.smbln === mblnr && i.smblp === zeile)
        .map((i) => i.menge),
    ),
  );
}

/** A02: return delivery 122 for a goods receipt 101 against a purchase order (partial quantity possible). */
export function returnDelivery(
  db: Db,
  mblnr: string,
  quantities: { zeile: string; menge: number }[],
  header: GmHeader = {},
): GmResult {
  const doc = findMatDoc(db, mblnr);
  if (doc.cancelledBy)
    fail(`Material document ${mblnr} has already been cancelled with document ${doc.cancelledBy}`);
  const refs: ItemRef[] = [];
  const items = quantities.map(({ zeile, menge }): GmItem => {
    const it =
      doc.items.find((i) => i.zeile === zeile) ?? fail(`Item ${zeile} does not exist in document ${mblnr}`);
    if (it.bwart !== '101' || !it.ebeln)
      fail('Return delivery is only possible for a goods receipt 101 against a purchase order');
    const open = round3(it.menge - returnedQty(db, mblnr, zeile));
    if (menge > open)
      fail(`Return quantity exceeded by ${fmtQty(round3(menge - open))} ${it.meins} : ${it.matnr}`);
    refs.push(refOf(doc, it, menge > 0 ? menge : it.menge));
    return { ...it, bwart: '122', menge };
  });
  return post(db, header, items, refs);
}

// ---------- defaults for MIGO ----------
export interface GmProposal extends GmItem {
  ok: boolean;
  open: number;
  text: string;
  meins: string;
}
export function proposeFromPo(db: Db, ebeln: string): GmProposal[] {
  const po = findPo(db, ebeln);
  checkReleased(po);
  const open = po.items.map((i) => ({ i, rest: round3(i.menge - i.wemng) })).filter(({ rest }) => rest > 0);
  if (!open.length) fail(`Purchase order ${ebeln} contains no items with an open goods receipt quantity`);
  return open.map(({ i, rest }) => ({
    bwart: '101',
    matnr: i.matnr,
    text: i.txz01,
    menge: rest,
    open: rest,
    meins: i.meins,
    lgort: i.lgort,
    insmk: '',
    kostl: i.kostl,
    ebeln,
    ebelp: i.ebelp,
    ok: false,
  }));
}
export function proposeFromOrder(db: Db, aufnr: string, bwart: '101' | '261'): GmProposal[] {
  const o = orderOf(db, aufnr);
  checkOrderForGoods(o);
  const base = { aufnr, insmk: '' as const, ok: false };
  if (bwart === '101') {
    const rest = round3(o.gamng - o.wemng);
    if (rest <= 0) fail(`Order ${aufnr} is already completely delivered`);
    const m = getMaterial(db, o.matnr);
    return [
      {
        ...base,
        bwart,
        matnr: o.matnr,
        text: m.maktx,
        menge: rest,
        open: rest,
        meins: m.meins,
        lgort: o.lgort,
      },
    ];
  }
  const comps = o.comps.filter((c) => c.postp === 'L' && c.bdmng > c.enmng);
  if (!comps.length) fail(`Order ${aufnr} has no open components`);
  return comps.map((c) => {
    const rest = round3(c.bdmng - c.enmng);
    return {
      ...base,
      bwart,
      matnr: c.matnr,
      text: `${getMaterial(db, c.matnr).maktx}${c.rgekz ? ' (backflush at confirmation)' : ''}`,
      menge: rest,
      open: rest,
      meins: c.meins,
      lgort: c.lgort,
    };
  });
}

// ---------- reports ----------
/** Open quantities per material: on order (POs) and reserved (production orders). */
export function onOrderQty(db: Db, matnr: string): number {
  return round3(
    sum(
      db.pos
        .flatMap((p) => p.items)
        .filter((i) => i.matnr === matnr && !i.knttp)
        .map((i) => Math.max(0, i.menge - i.wemng)),
    ),
  );
}
export function reservedQty(db: Db, matnr: string): number {
  return round3(
    sum(
      db.prodOrders
        .filter((o) => !o.teco)
        .flatMap((o) => o.comps)
        .filter((c) => c.matnr === matnr)
        .map((c) => Math.max(0, c.bdmng - c.enmng)),
    ),
  );
}
export interface WarehouseRow extends StockRow {
  text: string;
  sloc: string;
  meins: string;
  value: number;
}
/** MB52: stock per storage location, valued at the current price. */
export function warehouseStock(db: Db, matnr = '', lgort = ''): WarehouseRow[] {
  return db.stock
    .filter((s) => (!matnr || s.matnr === matnr) && (!lgort || s.lgort === lgort))
    .filter((s) => s.labst || s.insme || s.speme)
    .map((s) => {
      const m = getMaterial(db, s.matnr);
      return {
        ...s,
        text: m.maktx,
        sloc: SLOCS.find((l) => l.lgort === s.lgort)?.lgobe ?? '',
        meins: m.meins,
        value: round2((s.labst + s.insme + s.speme) * currentPrice(m)),
      };
    })
    .sort((a, b) => a.matnr.localeCompare(b.matnr) || a.lgort.localeCompare(b.lgort));
}
export const stockValue = (db: Db): number => round2(sum(db.materials.map((m) => m.salk3)));
