/** Material master, business partner, info record, BOM, work center and routing. */
import {
  checkCostCenter,
  checkPurchGroup,
  checkSloc,
  LOT_SIZES,
  MATERIAL_TYPES,
  MRP_TYPES,
  PAYMENT_TERMS,
  RECON_ACCOUNT,
  UNITS,
  VALUATION_CLASSES,
} from './org';
import { findSupplier, purchasingSupplier } from './purchasing';
import { totalStock } from './goods';
import type {
  Bom,
  BomItem,
  Db,
  InfoRecord,
  Material,
  Routing,
  RoutingOp,
  Supplier,
  View,
  WorkCenter,
} from './types';
import { fail, findMaterial, getMaterial, itemNo, nextNumber, round2, roundQty, today, touch } from './util';

// ---------- material master ----------
export const VIEWS: Record<View, string> = {
  K: 'Basic data 1',
  E: 'Purchasing',
  D1: 'MRP 1',
  D2: 'MRP 2',
  A: 'Work scheduling',
  B: 'Accounting 1',
};
export const ALL_VIEWS = Object.keys(VIEWS) as View[];

export function emptyMaterial(matnr = '', mtart = 'ROH'): Material {
  const inHouse = mtart === 'FERT' || mtart === 'HALB';
  const lgpro = mtart === 'FERT' ? '0002' : mtart === 'ERSA' ? '0003' : '0001';
  return {
    matnr,
    maktx: '',
    mtart,
    mbrsh: 'M',
    meins: 'EA',
    matkl: '',
    views: [],
    ersda: today(),
    ekgrp: '',
    webaz: 0,
    dismm: '',
    dispo: '',
    minbe: 0,
    disls: '',
    bstfe: 0,
    mabst: 0,
    beskz: inHouse ? 'E' : 'F',
    sobsl: '',
    rgekz: false,
    dzeit: 0,
    plifz: 0,
    eisbe: 0,
    lgpro,
    fevor: '',
    bklas: Object.entries(VALUATION_CLASSES).find(([, v]) => v.mtart === mtart)?.[0] ?? '',
    vprsv: inHouse ? 'S' : 'V',
    stprs: 0,
    verpr: 0,
    lbkum: 0,
    salk3: 0,
  };
}

/** Checks the fields of the given views. */
export function checkMaterial(m: Material, views: View[]): void {
  const need = (ok: unknown, field: string): void => {
    if (!ok) fail(`Fill in all required entry fields: ${field}`);
  };
  if (views.includes('K')) {
    need(m.maktx.trim(), 'Description');
    if (!UNITS[m.meins]) fail(`Unit of measure ${m.meins || '___'} is not defined`);
    need(m.matkl, 'Material group');
  }
  if (views.includes('E')) checkPurchGroup(m.ekgrp);
  if (views.includes('D1')) {
    need(m.dismm, 'MRP type');
    if (!MRP_TYPES[m.dismm]) fail(`MRP type ${m.dismm} does not exist`);
    if (m.dismm !== 'ND') {
      need(m.dispo, 'MRP controller');
      need(m.disls, 'Lot size');
      if (!LOT_SIZES[m.disls]) fail(`Lot size ${m.disls} does not exist`);
      if (m.disls === 'FX' && !(m.bstfe > 0)) fail('Lot size FX: enter a fixed lot size');
      if (m.disls === 'HB' && !(m.mabst > 0)) fail('Lot size HB: enter a maximum stock level');
      if (m.dismm === 'VB' && !(m.minbe > 0)) fail('MRP type VB: enter a reorder point');
    }
  }
  if (views.includes('D2')) {
    need(m.beskz, 'Procurement type');
    checkSloc(m.lgpro);
    if (m.beskz === 'F' && !(m.plifz > 0)) fail('Fill in all required entry fields: Planned delivery time');
    if (m.beskz !== 'F' && !(m.dzeit > 0))
      fail('Fill in all required entry fields: In-house production time');
  }
  if (views.includes('A')) need(m.fevor, 'Production scheduler');
  if (views.includes('B')) {
    need(m.bklas, 'Valuation class');
    if (VALUATION_CLASSES[m.bklas]?.mtart !== m.mtart)
      fail(`Valuation class ${m.bklas} not allowed for material type ${m.mtart}`);
    need(m.vprsv, 'Price control');
    if (m.vprsv === 'S' && !(m.stprs > 0)) fail('Price control S: enter a standard price');
    if (m.vprsv === 'V' && !(m.verpr > 0)) fail('Price control V: enter a moving average price');
  }
  for (const [value, label] of [
    [m.webaz, 'GR processing time'],
    [m.plifz, 'Planned delivery time'],
    [m.dzeit, 'In-house production time'],
    [m.eisbe, 'Safety stock'],
  ] as const)
    if (value < 0 || Number.isNaN(value)) fail(`${label} must not be negative`);
}

export const missingViews = (m: Material): View[] => ALL_VIEWS.filter((v) => !m.views.includes(v));

/** MM01: creates a material, or extends an existing one with missing views. */
export function createMaterial(
  db: Db,
  data: Material,
  views: View[],
): { material: Material; extended: boolean } {
  const matnr = data.matnr.trim().toUpperCase();
  if (!matnr) fail('Fill in all required entry fields: Material');
  if (matnr.length > 40) fail('Material number is longer than 40 characters');
  if (/\s/.test(matnr)) fail('Material number must not contain blanks');
  if (!MATERIAL_TYPES[data.mtart]) fail(`Material type ${data.mtart || '___'} does not exist`);
  if (!views.length) fail('Select at least one view');
  const existing = findMaterial(db, matnr);
  if (existing) {
    const add = views.filter((v) => !existing.views.includes(v));
    if (!add.length) fail('The material is already maintained for this transaction/event');
    const merged: Material = {
      ...data,
      matnr,
      mtart: existing.mtart,
      meins: existing.meins,
      ersda: existing.ersda,
      lbkum: existing.lbkum,
      salk3: existing.salk3,
      views: ALL_VIEWS.filter((v) => existing.views.includes(v) || add.includes(v)),
    };
    checkMaterial(merged, add);
    db.materials[db.materials.indexOf(existing)] = merged;
    touch(db, matnr);
    return { material: merged, extended: true };
  }
  if (!views.includes('K')) fail('Select the view Basic data 1 for a new material');
  const material: Material = {
    ...data,
    matnr,
    views: ALL_VIEWS.filter((v) => views.includes(v)),
    ersda: today(),
    lbkum: 0,
    salk3: 0,
  };
  checkMaterial(material, material.views);
  db.materials.push(material);
  touch(db, matnr);
  return { material, extended: false };
}

export function changeMaterial(db: Db, data: Material): Material {
  const old = getMaterial(db, data.matnr);
  checkMaterial(data, old.views);
  if (
    data.meins !== old.meins &&
    (old.lbkum > 0 || db.pos.some((p) => p.items.some((i) => i.matnr === old.matnr)))
  )
    fail('Base unit of measure cannot be changed: stocks or purchase orders exist');
  const priceChanged = data.vprsv !== old.vprsv || data.stprs !== old.stprs || data.verpr !== old.verpr;
  if (old.lbkum > 0 && (priceChanged || data.bklas !== old.bklas))
    fail('Valuation data cannot be changed in MM02 while stock exists (price changes: MR21)');
  const next: Material = { ...data, mtart: old.mtart, views: old.views, lbkum: old.lbkum, salk3: old.salk3 };
  if (JSON.stringify(next) === JSON.stringify({ ...next, ...old })) fail('No changes made');
  db.materials[db.materials.indexOf(old)] = next;
  touch(db, next.matnr);
  return next;
}

/** Copies organisational and planning data from a reference material (stock and value are never copied). */
export function copyMaterial(db: Db, target: Material, from: string): Material {
  const ref = getMaterial(db, from);
  const cls = VALUATION_CLASSES[ref.bklas]?.mtart === target.mtart ? ref.bklas : target.bklas;
  return {
    ...ref,
    matnr: target.matnr,
    mtart: target.mtart,
    mbrsh: target.mbrsh,
    bklas: cls,
    views: [],
    lbkum: 0,
    salk3: 0,
    ersda: today(),
  };
}

// ---------- business partner ----------
export const BP_ROLES: Record<string, string> = {
  FLVN00: 'FI Supplier (company code data)',
  FLVN01: 'Supplier (purchasing data)',
};
function checkSupplier(s: Supplier): void {
  if (!s.name.trim()) fail('Fill in all required entry fields: Name');
  if (!s.city.trim()) fail('Fill in all required entry fields: City');
  if (!s.roles.length) fail('Select at least one BP role (FLVN00 / FLVN01)');
  if (!s.akont) fail('Fill in all required entry fields: Reconciliation account');
  if (s.akont !== RECON_ACCOUNT)
    fail(`Account ${s.akont} is not a reconciliation account for suppliers (use ${RECON_ACCOUNT})`);
  if (!PAYMENT_TERMS[s.zterm]) fail(`Terms of payment ${s.zterm || '____'} not defined`);
}
export function createSupplier(db: Db, data: Omit<Supplier, 'lifnr'>): Supplier {
  const supplier: Supplier = { ...data, lifnr: '' };
  checkSupplier(supplier);
  supplier.lifnr = nextNumber(db, 'BP');
  db.suppliers.push(supplier);
  return supplier;
}
export function changeSupplier(db: Db, data: Supplier): Supplier {
  const old = findSupplier(db, data.lifnr);
  checkSupplier(data);
  db.suppliers[db.suppliers.indexOf(old)] = data;
  return data;
}

// ---------- info record ----------
function checkInfoRecord(r: Omit<InfoRecord, 'infnr'>): void {
  if (!(r.netpr > 0)) fail('Fill in all required entry fields: Net price');
  if (!(r.aplfz > 0)) fail('Fill in all required entry fields: Planned delivery time');
  if (!(r.norbm > 0)) fail('Fill in all required entry fields: Standard quantity');
}
export function createInfoRecord(db: Db, data: Omit<InfoRecord, 'infnr'>): InfoRecord {
  purchasingSupplier(db, data.lifnr);
  const m = getMaterial(db, data.matnr);
  if (!m.views.includes('E')) fail(`Material ${m.matnr} not maintained by Purchasing`);
  if (data.ekorg !== '1000') fail(`Purchasing organization ${data.ekorg || '____'} does not exist`);
  if (data.werks !== '1000') fail(`Plant ${data.werks || '____'} does not exist`);
  const dup = db.infoRecords.find((r) => r.lifnr === data.lifnr && r.matnr === data.matnr);
  if (dup)
    fail(`Info record ${dup.infnr} already exists for supplier ${data.lifnr} and material ${data.matnr}`);
  checkInfoRecord(data);
  const rec = { ...data, netpr: round2(data.netpr), infnr: nextNumber(db, 'INFO') };
  db.infoRecords.push(rec);
  return rec;
}
export function changeInfoRecord(db: Db, data: InfoRecord): InfoRecord {
  const old =
    db.infoRecords.find((r) => r.infnr === data.infnr) ?? fail(`Info record ${data.infnr} does not exist`);
  checkInfoRecord(data);
  Object.assign(old, data);
  return old;
}

// ---------- bill of material ----------
export const findBom = (db: Db, matnr: string): Bom | undefined => db.boms.find((b) => b.matnr === matnr);

function containsMaterial(db: Db, parent: string, search: string, seen: Set<string> = new Set()): boolean {
  if (seen.has(parent)) return false;
  seen.add(parent);
  return (findBom(db, parent)?.items ?? []).some(
    (i) => i.idnrk === search || containsMaterial(db, i.idnrk, search, seen),
  );
}
export interface BomItemInput {
  idnrk: string;
  menge: number;
  postp?: 'L' | 'N';
  posnr?: string;
  meins?: string;
}
export function saveBom(
  db: Db,
  matnr: string,
  bmeng: number,
  items: BomItemInput[],
  mode: 'create' | 'change',
): Bom {
  const m = getMaterial(db, matnr);
  const existing = findBom(db, matnr);
  if (mode === 'create' && existing)
    fail(`BOM already exists for material ${matnr}, plant 1000, usage 1 (use CS02)`);
  if (mode === 'change' && !existing) fail(`No BOM exists for material ${matnr}, plant 1000, usage 1`);
  if (!['FERT', 'HALB'].includes(m.mtart)) fail(`BOM not allowed for material type ${m.mtart}`);
  if (!(bmeng > 0)) fail('Fill in all required entry fields: Base quantity');
  if (!items.length) fail('BOM has no items: enter at least one component');
  const rows = items.map((it, i): BomItem => {
    const posnr = it.posnr || itemNo(i, 10, 4);
    const comp = getMaterial(db, it.idnrk);
    if (it.idnrk === matnr || containsMaterial(db, it.idnrk, matnr))
      fail(`BOM is recursive: ${it.idnrk} contains material ${matnr}`);
    if (!(it.menge > 0)) fail(`Enter a component quantity (item ${posnr})`);
    return { posnr, postp: it.postp ?? 'L', idnrk: it.idnrk, menge: it.menge, meins: comp.meins };
  });
  if (new Set(rows.map((r) => r.posnr)).size !== rows.length) fail('Item numbers must be unique');
  const bom: Bom = {
    stlnr: existing?.stlnr ?? nextNumber(db, 'BOM').padStart(8, '0'),
    matnr,
    werks: '1000',
    stlan: '1',
    bmeng,
    datuv: existing?.datuv ?? today(),
    items: rows,
  };
  if (existing) db.boms[db.boms.indexOf(existing)] = bom;
  else db.boms.push(bom);
  touch(db, matnr);
  rows.forEach((r) => touch(db, r.idnrk));
  return bom;
}

export interface ExplosionRow {
  level: number;
  posnr: string;
  matnr: string;
  text: string;
  menge: number;
  meins: string;
  stock: number;
  shortage: number;
  assembly: boolean;
}
/** CS11: multi-level explosion for a required quantity with a comparison to unrestricted stock. */
export function explodeBom(db: Db, matnr: string, qty: number): ExplosionRow[] {
  if (!findBom(db, matnr)) fail(`No BOM exists for material ${matnr}, plant 1000, usage 1`);
  if (!(qty > 0)) fail('Fill in all required entry fields: Required quantity');
  const rows: ExplosionRow[] = [];
  const walk = (parent: string, need: number, level: number): void => {
    const bom = findBom(db, parent);
    if (!bom || level > 20) return;
    for (const it of bom.items) {
      const comp = getMaterial(db, it.idnrk);
      const menge = roundQty((need * it.menge) / bom.bmeng, it.meins);
      const stock = totalStock(db, it.idnrk).labst;
      rows.push({
        level,
        posnr: it.posnr,
        matnr: it.idnrk,
        text: comp.maktx,
        menge,
        meins: it.meins,
        stock,
        shortage: Math.max(0, menge - stock),
        assembly: findBom(db, it.idnrk) !== undefined,
      });
      walk(it.idnrk, menge, level + 1);
    }
  };
  walk(matnr, qty, 1);
  return rows;
}

// ---------- work center ----------
export const findWorkCenter = (db: Db, arbpl: string): WorkCenter =>
  db.workCenters.find((w) => w.arbpl === arbpl) ??
  fail(`Work center ${arbpl || '____'} does not exist in plant 1000`);

const minutes = (hhmm: string): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm) ?? fail(`Enter a valid time (hh:mm): ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
};
/** Available capacity in hours per day = working time × utilisation × number of capacities. */
export const capacityHours = (w: Pick<WorkCenter, 'begin' | 'end' | 'ngrad' | 'count'>): number =>
  round2((((minutes(w.end) - minutes(w.begin)) / 60) * w.ngrad * w.count) / 100);

export function saveWorkCenter(db: Db, data: WorkCenter, mode: 'create' | 'change'): WorkCenter {
  const arbpl = data.arbpl.trim().toUpperCase();
  if (!arbpl) fail('Fill in all required entry fields: Work center');
  const old = db.workCenters.find((w) => w.arbpl === arbpl);
  if (mode === 'create' && old) fail(`Work center ${arbpl} already exists in plant 1000`);
  if (mode === 'change' && !old) fail(`Work center ${arbpl} does not exist in plant 1000`);
  if (!data.ktext.trim()) fail('Fill in all required entry fields: Description');
  if (minutes(data.end) <= minutes(data.begin)) fail('End time must be later than start time');
  if (!(data.ngrad > 0 && data.ngrad <= 100)) fail('Capacity utilization must be between 1 and 100');
  if (!(data.count >= 1)) fail('Number of individual capacities must be at least 1');
  checkCostCenter(data.kostl);
  if (!(data.rate > 0)) fail('Fill in all required entry fields: Activity rate');
  const wc = { ...data, arbpl };
  if (old) db.workCenters[db.workCenters.indexOf(old)] = wc;
  else db.workCenters.push(wc);
  return wc;
}

// ---------- routing ----------
export const findRouting = (db: Db, matnr: string): Routing | undefined =>
  db.routings.find((r) => r.matnr === matnr);

export function saveRouting(db: Db, matnr: string, ops: RoutingOp[], mode: 'create' | 'change'): Routing {
  const m = getMaterial(db, matnr);
  if (!['FERT', 'HALB'].includes(m.mtart)) fail(`Routing not allowed for material type ${m.mtart}`);
  const old = findRouting(db, matnr);
  if (mode === 'create' && old)
    fail(`Routing group ${old.plnnr} already exists for material ${matnr} (use CA02)`);
  if (mode === 'change' && !old) fail(`No routing exists for material ${matnr} in plant 1000`);
  if (!ops.length) fail('Enter at least one operation');
  for (const op of ops) {
    if (!/^\d{4}$/.test(op.vornr)) fail(`Operation number ${op.vornr || '____'} must have 4 digits`);
    findWorkCenter(db, op.arbpl);
    if (!op.ltxa1.trim()) fail(`Enter a description for operation ${op.vornr}`);
    if (!(op.bmsch > 0)) fail(`Enter a base quantity for operation ${op.vornr}`);
    if ([op.vgw01, op.vgw02, op.vgw03].some((v) => !(v >= 0)))
      fail(`Standard values must not be negative (operation ${op.vornr})`);
    if (op.vgw01 + op.vgw02 + op.vgw03 === 0) fail(`Enter standard values for operation ${op.vornr}`);
  }
  if (new Set(ops.map((o) => o.vornr)).size !== ops.length) fail('Operation numbers must be unique');
  const routing: Routing = {
    plnnr: old?.plnnr ?? nextNumber(db, 'ROUTING'),
    plnal: '1',
    matnr,
    werks: '1000',
    datuv: old?.datuv ?? today(),
    ops: [...ops].sort((a, b) => a.vornr.localeCompare(b.vornr)),
  };
  if (old) db.routings[db.routings.indexOf(old)] = routing;
  else db.routings.push(routing);
  return routing;
}
