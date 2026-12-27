import type { Db, Material } from './types';

/** Error raised by the engine; the UI shows it in the status bar. */
export class SapError extends Error {}

export function fail(text: string): never {
  throw new SapError(text);
}

// ---------- numbers ----------
export const round2 = (n: number): number => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
export const round3 = (n: number): number => Math.round((n + Number.EPSILON * Math.sign(n)) * 1000) / 1000;
export const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
/** Pieces cannot be split, all other units keep 3 decimals. */
export const roundQty = (qty: number, unit: string): number =>
  unit === 'EA' ? Math.ceil(round3(qty)) : round3(qty);

export const fmtNum = (n: number, decimals = 2): string =>
  n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
export const fmtQty = (n: number): string => n.toLocaleString('en-IN', { maximumFractionDigits: 3 });

// ---------- dates (ISO yyyy-mm-dd strings) ----------
let fixedToday: string | null = null;
/** Only for tests: freeze the system date. */
export const setToday = (iso: string | null): void => {
  fixedToday = iso;
};
const pad2 = (n: number): string => String(n).padStart(2, '0');
export const today = (): string => {
  if (fixedToday) return fixedToday;
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};
export const isDate = (iso: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
  !Number.isNaN(Date.parse(`${iso}T00:00:00Z`)) &&
  new Date(`${iso}T00:00:00Z`).toISOString().startsWith(iso);
export const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
export const addMonths = (iso: string, months: number): string => {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10);
};
export const monthStart = (iso: string): string => `${iso.slice(0, 7)}-01`;
export const weekStart = (iso: string): string => {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return addDays(iso, -((day + 6) % 7));
};
export const fmtDate = (iso: string): string => (iso ? iso.split('-').reverse().join('.') : '');
export const year = (iso: string): string => iso.slice(0, 4);
export const maxDate = (a: string, b: string): string => (a > b ? a : b);

export const itemNo = (index: number, step = 10, width = 5): string =>
  String((index + 1) * step).padStart(width, '0');

// ---------- number ranges ----------
export function nextNumber(db: Db, range: string): string {
  const current = db.nr[range];
  if (current === undefined) fail(`Number range ${range} does not exist`);
  db.nr[range] = current + 1;
  return String(current);
}

// ---------- lookups ----------
export const findMaterial = (db: Db, matnr: string): Material | undefined =>
  db.materials.find((m) => m.matnr === matnr);

export function getMaterial(db: Db, matnr: string): Material {
  if (!matnr) fail('Fill in all required entry fields: Material');
  return findMaterial(db, matnr) ?? fail(`Material ${matnr} does not exist or is not activated`);
}

/** Marks a material for net change planning (planning file entry). */
export function touch(db: Db, matnr: string): void {
  const m = findMaterial(db, matnr);
  if (m && m.dismm && m.dismm !== 'ND' && !db.planFile.includes(matnr)) db.planFile.push(matnr);
}

/** Runs a mutation on a copy, so a failed posting never leaves half-updated data. */
export function transact<T>(db: Db, fn: (draft: Db) => T): { db: Db; result: T } {
  const draft = structuredClone(db);
  const result = fn(draft);
  return { db: draft, result };
}
