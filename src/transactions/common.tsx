import { useEffect, useRef } from 'react';
import { fmtDate, GL, type AccLine, type Db } from '../engine';
import { cols, DataTable, money } from '../shell/kit';

export const matText = (db: Db, matnr: string): string =>
  db.materials.find((m) => m.matnr === matnr)?.maktx ?? '';
export const matUnit = (db: Db, matnr: string): string =>
  db.materials.find((m) => m.matnr === matnr)?.meins ?? '';
export const supplierText = (db: Db, lifnr: string): string =>
  db.suppliers.find((s) => s.lifnr === lifnr)?.name ?? '';

/** Runs once when the screen opens (e.g. to load a document given in the URL). */
export function useOnOpen(fn: () => void): void {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    fn();
  });
}
/** Accounting lines as in FB03. */
export function AccLines({ lines }: { lines: AccLine[] }) {
  const total = (side: 'S' | 'H'): number =>
    lines.filter((l) => l.shkzg === side).reduce((a, l) => a + l.dmbtr, 0);
  return (
    <DataTable
      id="acc-lines"
      cols={cols('Item|PK|G/L account|Text|Key|Debit INR>|Credit INR>|Assignment|Material|Cost ctr / order')}
      rows={lines.map((l, i) => [
        l.buzei || String(i + 1).padStart(3, '0'),
        l.bschl,
        l.hkont,
        l.lifnr ? `Supplier ${l.lifnr}` : GL[l.hkont],
        l.ktosl,
        l.shkzg === 'S' ? money(l.dmbtr) : '',
        l.shkzg === 'H' ? money(l.dmbtr) : '',
        l.zuonr,
        l.matnr,
        l.kostl || l.aufnr,
      ])}
      foot={['', '', '', 'Total', '', money(total('S')), money(total('H')), '', '', '']}
    />
  );
}
export const isoOrDate = (value: string | number): string | number =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? fmtDate(value) : value;
