/** Demand management, MRP run and the stock/requirements list. */
import { totalStock } from './goods';
import { findBom } from './masterdata';
import { createPr, infoRecordsFor } from './purchasing';
import type { Db, Material, Pir, PirEntry, PlannedOrder } from './types';
import {
  addDays,
  addMonths,
  fail,
  getMaterial,
  maxDate,
  monthStart,
  nextNumber,
  round3,
  roundQty,
  today,
  touch,
  weekStart,
} from './util';

export const EXCEPTIONS: Record<string, string> = {
  '06': 'Start date in the past',
  '07': 'Finish date in the past',
  '10': 'Bring process forward',
  '15': 'Postpone process',
  '20': 'Cancel process',
  '52': 'No BOM selected',
  '96': 'Stock fallen below safety stock level',
};

// ---------- planned independent requirements ----------
/** Monthly = current month + 5, weekly = 8 weeks. */
export function pirBuckets(period: 'M' | 'W'): string[] {
  const now = today();
  return period === 'M'
    ? Array.from({ length: 6 }, (_, i) => addMonths(monthStart(now), i))
    : Array.from({ length: 8 }, (_, i) => addDays(weekStart(now), i * 7));
}
export function savePir(
  db: Db,
  matnr: string,
  period: 'M' | 'W',
  entries: PirEntry[],
  mode: 'create' | 'change',
): Pir {
  const m = getMaterial(db, matnr);
  if (!m.views.includes('D1') || !m.dismm)
    fail(`MRP data not maintained for material ${matnr} in plant 1000`);
  if (m.dismm === 'ND') fail(`Material ${matnr} is not planned (MRP type ND)`);
  const old = db.pirs.find((p) => p.matnr === matnr);
  if (mode === 'create' && old)
    fail(`Planned independent requirements already exist for ${matnr}, version 00 (use MD62)`);
  if (mode === 'change' && !old) fail(`No planned independent requirements exist for material ${matnr}`);
  if (entries.some((e) => !(e.qty >= 0))) fail('Planned quantity must not be negative');
  if (m.meins === 'EA' && entries.some((e) => !Number.isInteger(e.qty)))
    fail('Unit EA allows no decimal places');
  const used = entries.filter((e) => e.qty > 0);
  if (!used.length && mode === 'create') fail('Enter at least one planned quantity');
  const pir: Pir = { matnr, werks: '1000', versb: '00', bedae: 'LSF', period, entries: used };
  if (old) db.pirs[db.pirs.indexOf(old)] = pir;
  else db.pirs.push(pir);
  touch(db, matnr);
  return pir;
}
/** Requirements date of a bucket: start of the period; today in the running period; nothing for past periods. */
export function pirDate(period: 'M' | 'W', start: string): string | null {
  const end = period === 'M' ? addMonths(start, 1) : addDays(start, 7);
  if (end <= today()) return null;
  return maxDate(start, today());
}

// ---------- stock/requirements list ----------
export type ElementKind =
  'Stock' | 'SafeSt' | 'IndReq' | 'DepReq' | 'OrdRes' | 'PlOrd.' | 'PurRqs' | 'POitem' | 'PrdOrd';
export interface MrpElement {
  kind: ElementKind;
  date: string;
  start: string;
  ref: string;
  refItem: string;
  text: string;
  qty: number;
  avail: number;
  exc: string[];
  /** Unfirmed MRP proposal that the next planning run may delete. */
  proposal: boolean;
  planType?: 'LA' | 'NB';
}
const dateExceptions = (start: string, finish: string): string[] => [
  ...(start < today() ? ['06'] : []),
  ...(finish < today() ? ['07'] : []),
];
const el = (kind: ElementKind, date: string, qty: number, rest: Partial<MrpElement> = {}): MrpElement => ({
  kind,
  date,
  start: date,
  ref: '',
  refItem: '',
  text: '',
  qty: round3(qty),
  avail: 0,
  exc: [],
  proposal: false,
  ...rest,
});

/** All receipts and requirements by date; receipts come first on the same day. */
export function mrpElements(db: Db, matnr: string): MrpElement[] {
  const list: MrpElement[] = [];
  for (const pir of db.pirs.filter((p) => p.matnr === matnr))
    for (const e of pir.entries) {
      const date = pirDate(pir.period, e.date);
      if (date)
        list.push(
          el('IndReq', date, -e.qty, { ref: 'LSF', text: 'Planned independent requirement, version 00' }),
        );
    }
  for (const p of db.plannedOrders) {
    if (p.matnr === matnr)
      list.push(
        el('PlOrd.', p.pedtr, p.gsmng, {
          start: p.psttr,
          ref: p.plnum,
          planType: p.paart,
          proposal: !p.firm,
          text: p.paart === 'LA' ? 'In-house production' : 'External procurement',
          exc: [...dateExceptions(p.psttr, p.pedtr), ...(p.exc96 ? ['96'] : [])],
        }),
      );
    for (const c of p.comps)
      if (c.matnr === matnr)
        list.push(el('DepReq', p.psttr, -c.qty, { ref: p.plnum, text: `Planned order for ${p.matnr}` }));
  }
  for (const pr of db.prs)
    for (const i of pr.items)
      if (i.matnr === matnr && !i.knttp && !i.ebeln)
        list.push(
          el('PurRqs', i.lfdat, i.menge, {
            start: pr.frgdt,
            ref: pr.banfn,
            refItem: i.bnfpo,
            proposal: pr.estkz === 'B',
            text: pr.estkz === 'B' ? 'Created by MRP' : 'Created manually',
            exc: pr.estkz === 'B' ? [...dateExceptions(pr.frgdt, i.lfdat), ...(pr.exc96 ? ['96'] : [])] : [],
          }),
        );
  for (const po of db.pos)
    for (const i of po.items)
      if (i.matnr === matnr && !i.knttp && i.menge > i.wemng)
        list.push(
          el('POitem', i.eindt, i.menge - i.wemng, {
            ref: po.ebeln,
            refItem: i.ebelp,
            text: `Supplier ${po.lifnr}`,
            exc: i.eindt < today() ? ['07'] : [],
          }),
        );
  for (const o of db.prodOrders.filter((x) => !x.teco)) {
    if (o.matnr === matnr && o.gamng > o.wemng)
      list.push(
        el('PrdOrd', o.gltrp, o.gamng - o.wemng, {
          start: o.gstrp,
          ref: o.aufnr,
          text: o.released ? 'Released' : 'Created',
          exc: o.gltrp < today() ? ['07'] : [],
        }),
      );
    for (const c of o.comps)
      if (c.matnr === matnr && c.bdmng > c.enmng)
        list.push(
          el('OrdRes', o.gstrp, -(c.bdmng - c.enmng), { ref: o.aufnr, text: `Order for ${o.matnr}` }),
        );
  }
  return list.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || Number(a.qty < 0) - Number(b.qty < 0) || a.ref.localeCompare(b.ref),
  );
}

/** MD04: stock row, safety stock row and the elements with the running available quantity. */
export function stockRequirementsList(db: Db, matnr: string): MrpElement[] {
  const m = getMaterial(db, matnr);
  if (!m.views.includes('D1')) fail(`MRP data not maintained for material ${matnr} in plant 1000`);
  const st = totalStock(db, matnr);
  let avail = round3(st.labst + st.insme);
  const below = m.eisbe > 0 && avail < m.eisbe;
  const rows = [
    el('Stock', today(), avail, {
      text: 'Plant stock (unrestricted + quality inspection)',
      exc: below ? ['96'] : [],
    }),
  ];
  rows[0].avail = avail;
  if (m.eisbe > 0) {
    avail = round3(avail - m.eisbe);
    rows.push({ ...el('SafeSt', today(), -m.eisbe, { text: 'Safety stock' }), avail });
  }
  for (const e of mrpElements(db, matnr)) {
    avail = round3(avail + e.qty);
    rows.push({ ...e, avail });
  }
  return rows;
}
export const openExceptions = (db: Db): number =>
  db.materials
    .filter((m) => m.dismm && m.dismm !== 'ND')
    .flatMap((m) => stockRequirementsList(db, m.matnr))
    .filter((e) => e.exc.length > 0).length;

// ---------- low-level codes ----------
export function lowLevelCodes(db: Db): Map<string, number> {
  const codes = new Map<string, number>(db.materials.map((m) => [m.matnr, 0]));
  const visit = (matnr: string, level: number): void => {
    if (level > 50) return;
    for (const it of findBom(db, matnr)?.items ?? []) {
      if (level + 1 > (codes.get(it.idnrk) ?? 0)) codes.set(it.idnrk, level + 1);
      visit(it.idnrk, level + 1);
    }
  };
  db.materials.forEach((m) => visit(m.matnr, 0));
  return codes;
}

// ---------- planning run ----------
export interface MrpParams {
  scope: 'plant' | 'multi' | 'single';
  matnr?: string;
  /** NETCH = only materials with a planning file entry (plant run), NEUPL = regenerative. */
  processing: 'NETCH' | 'NEUPL';
  /** 1/2 = purchase requisitions, 3 = planned orders. */
  createPr: '1' | '2' | '3';
  /** 1 = adapt (keeps the numbers of unchanged proposals), 3 = delete and recreate. */
  planningMode: '1' | '3';
}
export interface MrpResultRow {
  matnr: string;
  text: string;
  llc: number;
  deleted: number;
  created: {
    kind: 'PlOrd.' | 'PurRqs';
    ref: string;
    qty: number;
    start: string;
    finish: string;
    exc: string[];
  }[];
  exc: string[];
}

export function explodeForOrder(db: Db, matnr: string, qty: number): PlannedOrder['comps'] {
  const bom = findBom(db, matnr);
  if (!bom) return [];
  return bom.items
    .filter((i) => i.postp === 'L')
    .map((i) => ({ matnr: i.idnrk, qty: roundQty((qty * i.menge) / bom.bmeng, i.meins) }));
}
export const leadTime = (m: Material): number => (m.beskz === 'F' ? m.plifz + m.webaz : m.dzeit);

interface OldProposal {
  key: string;
  number: string;
}
const proposalKey = (kind: string, qty: number, start: string, finish: string): string =>
  [kind, qty, start, finish].join('|');

function planMaterial(db: Db, m: Material, params: MrpParams, llc: number): MrpResultRow {
  const row: MrpResultRow = { matnr: m.matnr, text: m.maktx, llc, deleted: 0, created: [], exc: [] };
  // 1. delete unfirmed proposals
  const old: OldProposal[] = [];
  db.plannedOrders = db.plannedOrders.filter((p) => {
    if (p.matnr !== m.matnr || p.firm) return true;
    old.push({ key: proposalKey(p.paart, p.gsmng, p.psttr, p.pedtr), number: p.plnum });
    return false;
  });
  db.prs = db.prs.filter((p) => {
    const it = p.items[0];
    if (p.estkz !== 'B' || it.matnr !== m.matnr || it.ebeln) return true;
    old.push({ key: proposalKey('PR', it.menge, p.frgdt, it.lfdat), number: p.banfn });
    return false;
  });
  row.deleted = old.length;
  const reuse = (key: string): string | undefined => {
    if (params.planningMode !== '1') return undefined;
    const i = old.findIndex((o) => o.key === key);
    return i < 0 ? undefined : old.splice(i, 1)[0].number;
  };

  // 2. proposal creation by procurement type
  const inHouse = m.beskz !== 'F';
  const lead = leadTime(m);
  const createProposal = (qty: number, finish: string, exc96: boolean): void => {
    const start = addDays(finish, -lead);
    const exc = [...dateExceptions(start, finish), ...(exc96 ? ['96'] : [])];
    if (inHouse || params.createPr === '3') {
      const paart = inHouse ? 'LA' : 'NB';
      const comps = inHouse ? explodeForOrder(db, m.matnr, qty) : [];
      if (inHouse && !comps.length) exc.push('52');
      const plnum = reuse(proposalKey(paart, qty, start, finish)) ?? nextNumber(db, 'PLANORD');
      db.plannedOrders.push({
        plnum,
        matnr: m.matnr,
        gsmng: qty,
        psttr: start,
        pedtr: finish,
        paart,
        beskz: inHouse ? 'E' : 'F',
        firm: false,
        comps,
        ...(exc96 ? { exc96 } : {}),
      });
      row.created.push({ kind: 'PlOrd.', ref: plnum, qty, start, finish, exc });
    } else {
      const sources = infoRecordsFor(db, m.matnr);
      const pr = createPr(
        db,
        [{ matnr: m.matnr, menge: qty, lfdat: finish, lifnr: sources.length === 1 ? sources[0].lifnr : '' }],
        { banfn: reuse(proposalKey('PR', qty, start, finish)), frgdt: start, exc96 },
      );
      row.created.push({ kind: 'PurRqs', ref: pr.banfn, qty, start, finish, exc });
    }
    exc.forEach((e) => !row.exc.includes(e) && row.exc.push(e));
  };
  /** Covers a shortage according to the lot size; returns the received quantity. */
  const cover = (shortage: number, finish: string, exc96: boolean, target: number): number => {
    if (m.disls === 'FX' && m.bstfe > 0) {
      const lots = Math.min(Math.ceil(round3(shortage / m.bstfe)), 99);
      for (let i = 0; i < lots; i++) createProposal(m.bstfe, finish, exc96);
      return round3(lots * m.bstfe);
    }
    const qty = roundQty(m.disls === 'HB' ? Math.max(shortage, target) : shortage, m.meins);
    createProposal(qty, finish, exc96);
    return qty;
  };

  // 3. net requirements calculation
  const st = totalStock(db, m.matnr);
  const stock = round3(st.labst + st.insme);
  const elements = mrpElements(db, m.matnr);
  if (m.dismm === 'VB') {
    const receipts = elements.filter((e) => e.qty > 0).reduce((a, e) => a + e.qty, 0);
    const supply = round3(stock + receipts);
    if (supply < m.minbe)
      cover(round3(m.minbe - supply), addDays(today(), lead), false, round3(m.mabst - supply));
    return row;
  }
  let avail = round3(stock - m.eisbe);
  if (avail < 0) avail = round3(avail + cover(-avail, today(), true, round3(m.mabst - stock)));
  const dates = [...new Set(elements.map((e) => e.date))];
  for (const date of dates) {
    for (const e of elements) if (e.date === date) avail = round3(avail + e.qty);
    if (avail < 0) avail = round3(avail + cover(-avail, date, false, round3(m.mabst - avail - m.eisbe)));
  }
  return row;
}

export function runMrp(db: Db, params: MrpParams): MrpResultRow[] {
  const codes = lowLevelCodes(db);
  let scope: Set<string> | null = null;
  if (params.scope !== 'plant') {
    const m = getMaterial(db, params.matnr ?? '');
    if (!m.views.includes('D1') || !m.dismm)
      fail(`MRP data not maintained for material ${m.matnr} in plant 1000`);
    if (m.dismm === 'ND') fail(`Material ${m.matnr} is not planned (MRP type ND)`);
    const set = new Set([m.matnr]);
    const collect = (matnr: string): void =>
      (findBom(db, matnr)?.items ?? []).forEach((i) => {
        set.add(i.idnrk);
        collect(i.idnrk);
      });
    if (params.scope === 'multi') collect(m.matnr);
    scope = set;
  }
  const planned = db.materials
    .filter((m) => m.views.includes('D1') && m.dismm && m.dismm !== 'ND')
    .filter((m) => !scope || scope.has(m.matnr))
    .sort((a, b) => (codes.get(a.matnr) ?? 0) - (codes.get(b.matnr) ?? 0) || a.matnr.localeCompare(b.matnr));
  const results: MrpResultRow[] = [];
  for (const m of planned) {
    if (params.scope === 'plant' && params.processing === 'NETCH' && !db.planFile.includes(m.matnr)) continue;
    const row = planMaterial(db, m, params, codes.get(m.matnr) ?? 0);
    // Changed planned orders change the dependent requirements of the components.
    if (row.created.length || row.deleted)
      (findBom(db, m.matnr)?.items ?? []).forEach((i) => touch(db, i.idnrk));
    db.planFile = db.planFile.filter((x) => x !== m.matnr);
    results.push(row);
  }
  return results;
}

/** MD04 action for external planned orders: planned order → purchase requisition. */
export function convertToPr(db: Db, plnum: string): string {
  const p = findPlannedOrder(db, plnum);
  if (p.paart !== 'NB')
    fail(`Planned order ${plnum} is for in-house production: convert it into a production order (CO40)`);
  const sources = infoRecordsFor(db, p.matnr);
  const pr = createPr(db, [
    {
      matnr: p.matnr,
      menge: p.gsmng,
      lfdat: maxDate(p.pedtr, today()),
      lifnr: sources.length === 1 ? sources[0].lifnr : '',
    },
  ]);
  db.plannedOrders = db.plannedOrders.filter((x) => x !== p);
  return pr.banfn;
}
export function findPlannedOrder(db: Db, plnum: string): PlannedOrder {
  if (!plnum) fail('Fill in all required entry fields: Planned order');
  return db.plannedOrders.find((p) => p.plnum === plnum) ?? fail(`Planned order ${plnum} does not exist`);
}
