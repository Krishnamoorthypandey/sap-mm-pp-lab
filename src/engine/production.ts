/** Production orders, confirmations, backflush and order costs. */
import { currentPrice, deficitText, postGoods, stockRow, totalStock, type GmResult } from './goods';
import { findBom, findRouting, findWorkCenter } from './masterdata';
import { findPlannedOrder } from './mrp';
import { checkOrderForGoods, orderOf } from './orderutil';
import type { Confirmation, Db, Msg, OrderOp, ProdOrder, Reservation, RoutingOp } from './types';
import {
  addDays,
  fail,
  fmtQty,
  getMaterial,
  isDate,
  nextNumber,
  round2,
  round3,
  roundQty,
  sum,
  today,
  touch,
} from './util';

const touchOrder = (db: Db, o: ProdOrder): void => {
  touch(db, o.matnr);
  o.comps.forEach((c) => touch(db, c.matnr));
};

function orderComponents(db: Db, matnr: string, qty: number): Reservation[] {
  const bom = findBom(db, matnr);
  if (!bom) return [];
  return bom.items.map((i, n) => {
    const m = getMaterial(db, i.idnrk);
    return {
      rspos: String(n + 1).padStart(4, '0'),
      matnr: i.idnrk,
      bdmng: roundQty((qty * i.menge) / bom.bmeng, i.meins),
      enmng: 0,
      meins: i.meins,
      lgort: m.lgpro,
      postp: i.postp,
      rgekz: m.rgekz,
      price: round2(currentPrice(m)),
    };
  });
}
const DEFAULT_OP: RoutingOp = {
  vornr: '0010',
  arbpl: '',
  steus: 'PP01',
  ltxa1: 'Default operation',
  bmsch: 1,
  vgw01: 0,
  vgw02: 0,
  vgw03: 0,
};

export interface OrderInput {
  matnr: string;
  gamng: number;
  gltrp: string;
  auart?: string;
  plnum?: string;
}
export function createOrder(db: Db, input: OrderInput): { order: ProdOrder; warnings: Msg[] } {
  if ((input.auart ?? 'PP01') !== 'PP01') fail(`Order type ${input.auart} does not exist`);
  const m = getMaterial(db, input.matnr);
  if (m.beskz === 'F')
    fail(`Material ${m.matnr} is procured externally (procurement type F): no production order possible`);
  if (!m.views.includes('B'))
    fail(`Accounting data not yet maintained for material ${m.matnr} in plant 1000`);
  if (!(input.gamng > 0)) fail('Fill in all required entry fields: Total quantity');
  if (m.meins === 'EA' && !Number.isInteger(input.gamng)) fail('Unit EA allows no decimal places');
  if (!isDate(input.gltrp)) fail('Enter a valid basic finish date');
  const warnings: Msg[] = [];
  const comps = orderComponents(db, m.matnr, input.gamng);
  if (!comps.length)
    warnings.push({ type: 'W', text: `No BOM found for material ${m.matnr}: order has no components` });
  const routing = findRouting(db, m.matnr);
  if (!routing)
    warnings.push({
      type: 'W',
      text: `No routing found for material ${m.matnr}: default operation generated`,
    });
  const ops = (routing?.ops ?? [DEFAULT_OP]).map((op): OrderOp => ({
    ...op,
    rate: op.arbpl ? findWorkCenter(db, op.arbpl).rate : 0,
    lmnga: 0,
    xmnga: 0,
    ism01: 0,
    ism02: 0,
    ism03: 0,
    final: false,
  }));
  const gstrp = addDays(input.gltrp, -m.dzeit);
  if (gstrp < today()) warnings.push({ type: 'W', text: 'Basic start date is in the past' });
  const order: ProdOrder = {
    aufnr: nextNumber(db, 'ORDER'),
    auart: 'PP01',
    matnr: m.matnr,
    werks: '1000',
    lgort: m.lgpro,
    gamng: input.gamng,
    gmein: m.meins,
    gstrp,
    gltrp: input.gltrp,
    erdat: today(),
    plnum: input.plnum ?? '',
    released: false,
    teco: false,
    gmps: false,
    matCheck: 'MANC',
    wemng: 0,
    comps,
    ops,
  };
  db.prodOrders.push(order);
  touchOrder(db, order);
  return { order, warnings };
}

/** CO40: converts an in-house planned order; it disappears from the MRP proposals. */
export function convertPlannedOrder(db: Db, plnum: string): { order: ProdOrder; warnings: Msg[] } {
  const p = findPlannedOrder(db, plnum);
  if (p.paart !== 'LA')
    fail(`Planned order ${plnum} is for external procurement: convert it into a purchase requisition`);
  const result = createOrder(db, { matnr: p.matnr, gamng: p.gsmng, gltrp: p.pedtr, plnum });
  db.plannedOrders = db.plannedOrders.filter((x) => x !== p);
  return result;
}

export function changeOrder(db: Db, aufnr: string, change: { gamng: number; gltrp: string }): ProdOrder {
  const o = orderOf(db, aufnr);
  if (o.teco) fail(`Order ${aufnr} is technically completed: change not possible`);
  if (!isDate(change.gltrp)) fail('Enter a valid basic finish date');
  if (change.gamng === o.gamng && change.gltrp === o.gltrp) fail('No changes made');
  if (change.gamng !== o.gamng) {
    if (o.gmps || o.ops.some((x) => x.lmnga + x.xmnga > 0))
      fail('Quantity cannot be changed: goods movements or confirmations exist');
    if (!(change.gamng > 0) || (o.gmein === 'EA' && !Number.isInteger(change.gamng)))
      fail('Enter a valid total quantity');
    o.gamng = change.gamng;
    o.comps = orderComponents(db, o.matnr, change.gamng);
    o.matCheck = 'MANC';
  }
  o.gltrp = change.gltrp;
  o.gstrp = addDays(change.gltrp, -getMaterial(db, o.matnr).dzeit);
  touchOrder(db, o);
  return o;
}

export interface MissingPart {
  matnr: string;
  required: number;
  available: number;
  meins: string;
}
/** Compares open component quantities with unrestricted stock and sets MACM or MSPT. */
export function checkAvailability(db: Db, aufnr: string): MissingPart[] {
  const o = orderOf(db, aufnr);
  const missing = o.comps
    .filter((c) => c.postp === 'L')
    .map((c) => ({
      matnr: c.matnr,
      meins: c.meins,
      required: round3(c.bdmng - c.enmng),
      available: totalStock(db, c.matnr).labst,
    }))
    .filter((c) => c.required > c.available);
  o.matCheck = missing.length ? 'MSPT' : 'MACM';
  return missing;
}
export function releaseOrder(db: Db, aufnr: string): { order: ProdOrder; missing: MissingPart[] } {
  const order = orderOf(db, aufnr);
  if (order.released) fail(`Order ${aufnr} is already released`);
  order.released = true;
  return { order, missing: checkAvailability(db, aufnr) };
}
export function tecoOrder(db: Db, aufnr: string): ProdOrder {
  const o = orderOf(db, aufnr);
  if (!o.released) fail(`Order ${aufnr} is not released: technical completion not possible`);
  if (o.teco) fail(`Order ${aufnr} is already technically completed`);
  if (db.cogi.some((c) => c.aufnr === aufnr))
    fail(`Order ${aufnr} has failed goods movements: process them in COGI first`);
  o.teco = true;
  touchOrder(db, o);
  return o;
}
export function revokeTeco(db: Db, aufnr: string): ProdOrder {
  const o = orderOf(db, aufnr);
  if (!o.teco) fail(`Order ${aufnr} is not technically completed`);
  o.teco = false;
  touchOrder(db, o);
  return o;
}

/** Status line such as "REL PCNF PDLV GMPS PRC MACM". */
export function orderStatus(o: ProdOrder): string {
  const parts = [o.teco ? 'TECO' : o.released ? 'REL' : 'CRTD'];
  if (o.ops.every((x) => x.final)) parts.push('CNF');
  else if (o.ops.some((x) => x.final || x.lmnga + x.xmnga > 0)) parts.push('PCNF');
  if (o.wemng >= o.gamng) parts.push('DLV');
  else if (o.wemng > 0) parts.push('PDLV');
  if (o.gmps) parts.push('GMPS');
  parts.push('PRC', o.matCheck);
  return parts.join(' ');
}
export const operationStatus = (op: OrderOp): string =>
  op.final ? 'CNF' : op.lmnga + op.xmnga > 0 ? 'PCNF' : 'REL';

// ---------- confirmation ----------
export interface ConfirmInput {
  aufnr: string;
  vornr: string;
  type: 'P' | 'F' | 'A';
  yield: number;
  scrap: number;
  setup: number;
  machine: number;
  labor: number;
  budat?: string;
}
export interface ConfirmResult {
  confirmation: Confirmation;
  backflush: GmResult | null;
  failed: string[];
  warnings: Msg[];
}
export function openConfirmQty(o: ProdOrder, vornr: string): number {
  const op = o.ops.find((x) => x.vornr === vornr);
  return op ? Math.max(0, round3(o.gamng - op.lmnga - op.xmnga)) : 0;
}
/** Activities proposed from the routing; setup only for the first confirmation. */
export function proposeActivities(
  op: OrderOp,
  qty: number,
): { setup: number; machine: number; labor: number } {
  const first = op.lmnga + op.xmnga === 0;
  return {
    setup: first ? op.vgw01 : 0,
    machine: round2((op.vgw02 * qty) / op.bmsch),
    labor: round2((op.vgw03 * qty) / op.bmsch),
  };
}
export function confirmOperation(db: Db, input: ConfirmInput): ConfirmResult {
  const o = orderOf(db, input.aufnr);
  checkOrderForGoods(o);
  const index = o.ops.findIndex((x) => x.vornr === input.vornr);
  if (index < 0) fail(`Operation ${input.vornr || '____'} does not exist in order ${o.aufnr}`);
  const op = o.ops[index];
  if (op.final) fail(`Operation ${op.vornr} of order ${o.aufnr} has already been finally confirmed`);
  const values = [input.yield, input.scrap, input.setup, input.machine, input.labor];
  if (values.some((v) => !(v >= 0))) fail('Enter valid quantities and activities (no negative values)');
  if (o.gmein === 'EA' && !(Number.isInteger(input.yield) && Number.isInteger(input.scrap)))
    fail('Unit EA allows no decimal places');
  const qty = round3(input.yield + input.scrap);
  if (qty === 0 && input.type !== 'F') fail('Enter a yield or scrap quantity');
  const over = round3(op.lmnga + op.xmnga + qty - o.gamng);
  if (over > 0)
    fail(
      `Total confirmed quantity exceeds order quantity by ${fmtQty(over)} ${o.gmein} (operation ${op.vornr})`,
    );
  const budat = input.budat || today();
  if (!isDate(budat) || budat > today()) fail('Enter a valid posting date (not in the future)');
  const warnings: Msg[] = [];
  if (index > 0 && round3(op.lmnga + input.yield) > o.ops[index - 1].lmnga)
    warnings.push({
      type: 'W',
      text: `Yield is greater than the confirmed yield of operation ${o.ops[index - 1].vornr}`,
    });

  op.lmnga = round3(op.lmnga + input.yield);
  op.xmnga = round3(op.xmnga + input.scrap);
  op.ism01 = round2(op.ism01 + input.setup);
  op.ism02 = round2(op.ism02 + input.machine);
  op.ism03 = round2(op.ism03 + input.labor);
  op.final = input.type === 'F' || (input.type === 'A' && op.lmnga + op.xmnga >= o.gamng);
  const confirmation: Confirmation = {
    rueck: nextNumber(db, 'CONF'),
    aufnr: o.aufnr,
    vornr: op.vornr,
    aueru: input.type,
    final: op.final,
    lmnga: input.yield,
    xmnga: input.scrap,
    ism01: input.setup,
    ism02: input.machine,
    ism03: input.labor,
    budat,
  };
  db.confirmations.push(confirmation);

  // Backflush: components flagged for backflush are issued with the first operation.
  const failed: string[] = [];
  let backflush: GmResult | null = null;
  if (index === 0 && qty > 0) {
    const issues = [];
    for (const c of o.comps.filter((x) => x.rgekz && x.postp === 'L')) {
      const menge = roundQty((c.bdmng * qty) / o.gamng, c.meins);
      const stock = stockRow(db, c.matnr, c.lgort).labst;
      if (stock < menge) {
        const error = deficitText(getMaterial(db, c.matnr), '', round3(menge - stock), c.lgort);
        db.cogi.push({
          id: nextNumber(db, 'COGI'),
          aufnr: o.aufnr,
          vornr: op.vornr,
          rueck: confirmation.rueck,
          matnr: c.matnr,
          lgort: c.lgort,
          menge,
          meins: c.meins,
          bwart: '261',
          budat,
          error,
        });
        failed.push(error);
      } else issues.push({ bwart: '261', matnr: c.matnr, menge, lgort: c.lgort, aufnr: o.aufnr });
    }
    if (issues.length)
      backflush = postGoods(db, { budat, tcode: 'CO11N', bktxt: `Backflush ${confirmation.rueck}` }, issues);
  }
  return { confirmation, backflush, failed, warnings };
}

// ---------- COGI ----------
export function repostCogi(db: Db, id: string): GmResult {
  const e = db.cogi.find((c) => c.id === id) ?? fail('Entry does not exist');
  const result = postGoods(db, { tcode: 'COGI', bktxt: `Repost ${e.rueck}` }, [
    { bwart: e.bwart, matnr: e.matnr, menge: e.menge, lgort: e.lgort, aufnr: e.aufnr },
  ]);
  db.cogi = db.cogi.filter((c) => c.id !== id);
  return result;
}
export function deleteCogi(db: Db, id: string): void {
  db.cogi = db.cogi.filter((c) => c.id !== id);
}

// ---------- costs ----------
export interface CostLine {
  type: 'Material' | 'Activity' | 'Goods receipt';
  key: string;
  text: string;
  plan: number;
  actual: number;
}
export interface OrderCosts {
  lines: CostLine[];
  plan: number;
  actual: number;
  grCredit: number;
  variance: number;
}
const activityCost = (setup: number, run: number, rate: number): number =>
  round2(((setup + run) / 60) * rate);

export function orderCosts(db: Db, o: ProdOrder): OrderCosts {
  const movements = db.matDocs.flatMap((d) => d.items).filter((i) => i.aufnr === o.aufnr);
  const net = (matnr: string, issue: string, reversal: string): number =>
    round2(
      sum(
        movements
          .filter((i) => i.matnr === matnr && (i.bwart === issue || i.bwart === reversal))
          .map((i) => (i.bwart === issue ? i.dmbtr : -i.dmbtr)),
      ),
    );
  const unplanned = [
    ...new Set(movements.filter((i) => ['261', '262'].includes(i.bwart)).map((i) => i.matnr)),
  ].filter((x) => !o.comps.some((c) => c.matnr === x));
  const lines: CostLine[] = [
    ...o.comps.map((c): CostLine => ({
      type: 'Material',
      key: c.matnr,
      text: getMaterial(db, c.matnr).maktx,
      plan: c.postp === 'L' ? round2(c.bdmng * c.price) : 0,
      actual: net(c.matnr, '261', '262'),
    })),
    ...unplanned.map((matnr): CostLine => ({
      type: 'Material',
      key: matnr,
      text: 'Unplanned withdrawal',
      plan: 0,
      actual: net(matnr, '261', '262'),
    })),
    ...o.ops.map((op): CostLine => ({
      type: 'Activity',
      key: `${op.vornr} ${op.arbpl}`.trim(),
      text: op.ltxa1,
      plan: activityCost(op.vgw01, ((op.vgw02 + op.vgw03) * o.gamng) / op.bmsch, op.rate),
      actual: activityCost(op.ism01, op.ism02 + op.ism03, op.rate),
    })),
  ];
  const plan = round2(sum(lines.map((l) => l.plan)));
  const actual = round2(sum(lines.map((l) => l.actual)));
  const grCredit = net(o.matnr, '101', '102');
  return { lines, plan, actual, grCredit, variance: round2(actual - grCredit) };
}
