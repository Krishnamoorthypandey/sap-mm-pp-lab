import { expect } from 'vitest';
import { addDays, balanceOf, createMaterial, emptyMaterial, seedDb, setToday, today } from '../src/engine';
import type { AccDoc, Db, Material, View } from '../src/engine';

export function freshDb(): Db {
  setToday('2026-03-10');
  return seedDb();
}
export const day = (n: number): string => addDays(today(), n);
export const material = (db: Db, matnr: string): Material => {
  const m = db.materials.find((x) => x.matnr === matnr);
  if (!m) throw new Error(`no ${matnr}`);
  return m;
};
export const acc = (db: Db, belnr: string): AccDoc => {
  const d = db.accDocs.find((x) => x.belnr === belnr);
  if (!d) throw new Error(`no accounting document ${belnr}`);
  return d;
};
/** Compact view of the lines: "89 300000 BSX S 1800". */
export const lines = (db: Db, belnr: string): string[] =>
  acc(db, belnr).lines.map((l) =>
    [l.bschl, l.hkont, l.ktosl, l.shkzg, l.dmbtr].filter((x) => x !== '').join(' '),
  );

/** Invariants that must hold after every scenario. */
export function checkBooks(db: Db): void {
  for (const d of db.accDocs) expect(balanceOf(d.lines), `document ${d.belnr}`).toBe(0);
  for (const m of db.materials) {
    const rows = db.stock.filter((s) => s.matnr === m.matnr);
    const qty = rows.reduce((a, s) => a + s.labst + s.insme + s.speme, 0);
    expect(qty, `stock ${m.matnr}`).toBeCloseTo(m.lbkum, 3);
    expect(rows.every((s) => s.labst >= 0 && s.insme >= 0 && s.speme >= 0)).toBe(true);
  }
  const inventory: Record<string, number> = {};
  for (const l of db.accDocs.flatMap((d) => d.lines))
    if (l.ktosl === 'BSX')
      inventory[l.matnr] = (inventory[l.matnr] ?? 0) + (l.shkzg === 'S' ? l.dmbtr : -l.dmbtr);
  for (const m of db.materials) expect(inventory[m.matnr] ?? 0, `value ${m.matnr}`).toBeCloseTo(m.salk3, 2);
}
export function addMaterial(db: Db, matnr: string, data: Partial<Material>, views?: View[]): Material {
  const base = emptyMaterial(matnr, data.mtart ?? 'ROH');
  const all: View[] = views ?? (['K', 'E', 'D1', 'D2', 'B'] as View[]);
  return createMaterial(
    db,
    {
      ...base,
      maktx: matnr,
      matkl: '002',
      ekgrp: '001',
      dismm: 'PD',
      disls: 'EX',
      dispo: '001',
      webaz: 1,
      plifz: base.beskz === 'F' ? 4 : 0,
      dzeit: base.beskz === 'E' ? 2 : 0,
      verpr: 100,
      stprs: 100,
      ...data,
    },
    all,
  ).material;
}
