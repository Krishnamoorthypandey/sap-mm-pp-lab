import {
  COMPANY,
  COST_CENTERS,
  GL,
  MATERIAL_GROUPS,
  MRP_CONTROLLERS,
  PLANT,
  PURCH_GROUPS,
  PURCH_ORG,
  SCHEDULERS,
  SLOCS,
  TABLES,
  fmtDate,
  orderStatus,
  releaseText,
  type Db,
} from '../engine';

/** F4 value helps: the first column is the key that is taken over into the field. */
export interface ValueHelp {
  title: string;
  cols: string[];
  rows: (db: Db) => string[][];
}
const supplierName = (db: Db, lifnr: string): string =>
  db.suppliers.find((s) => s.lifnr === lifnr)?.name ?? '';
const newest = <T>(list: T[]): T[] => [...list].reverse();
const fixed = (title: string, data: Record<string, string>): ValueHelp => ({
  title,
  cols: ['Key', 'Description'],
  rows: () => Object.entries(data),
});

export const VALUE_HELP: Record<string, ValueHelp> = {
  matnr: {
    title: 'Material',
    cols: ['Material', 'Description', 'Type', 'Unit'],
    rows: (db) => db.materials.map((m) => [m.matnr, m.maktx, m.mtart, m.meins]),
  },
  lifnr: {
    title: 'Supplier',
    cols: ['Supplier', 'Name', 'City'],
    rows: (db) => db.suppliers.map((s) => [s.lifnr, s.name, s.city]),
  },
  werks: { title: 'Plant', cols: ['Plant', 'Name'], rows: () => [[PLANT.werks, PLANT.name1]] },
  bukrs: {
    title: 'Company code',
    cols: ['Company code', 'Name'],
    rows: () => [[COMPANY.bukrs, COMPANY.butxt]],
  },
  ekorg: {
    title: 'Purchasing organization',
    cols: ['Purch. org.', 'Name'],
    rows: () => [[PURCH_ORG.ekorg, PURCH_ORG.ekotx]],
  },
  lgort: {
    title: 'Storage location',
    cols: ['SLoc', 'Description'],
    rows: () => SLOCS.map((s) => [s.lgort, s.lgobe]),
  },
  ekgrp: {
    title: 'Purchasing group',
    cols: ['Group', 'Description'],
    rows: () => PURCH_GROUPS.map((g) => [g.ekgrp, g.eknam]),
  },
  kostl: {
    title: 'Cost center',
    cols: ['Cost center', 'Description'],
    rows: () => COST_CENTERS.map((c) => [c.kostl, c.ktext]),
  },
  matkl: fixed('Material group', MATERIAL_GROUPS),
  dispo: fixed('MRP controller', MRP_CONTROLLERS),
  fevor: fixed('Production scheduler', SCHEDULERS),
  hkont: fixed('G/L account', GL),
  arbpl: {
    title: 'Work center',
    cols: ['Work center', 'Description', 'Cost center'],
    rows: (db) => db.workCenters.map((w) => [w.arbpl, w.ktext, w.kostl]),
  },
  banfn: {
    title: 'Purchase requisition',
    cols: ['Requisition', 'Material', 'Quantity', 'Status'],
    rows: (db) =>
      newest(db.prs).map((p) => [
        p.banfn,
        p.items.map((i) => i.matnr).join(', '),
        p.items.map((i) => i.menge).join(', '),
        p.items.every((i) => i.ebeln) ? 'PO created' : 'Open',
      ]),
  },
  ebeln: {
    title: 'Purchase order',
    cols: ['Purchase order', 'Supplier', 'Materials', 'Release'],
    rows: (db) =>
      newest(db.pos).map((p) => [
        p.ebeln,
        supplierName(db, p.lifnr),
        p.items.map((i) => i.matnr).join(', '),
        releaseText(p),
      ]),
  },
  mblnr: {
    title: 'Material document',
    cols: ['Material doc.', 'Posting date', 'Mvt', 'Materials', 'Status'],
    rows: (db) =>
      newest(db.matDocs).map((d) => [
        d.mblnr,
        fmtDate(d.budat),
        [...new Set(d.items.map((i) => i.bwart))].join(', '),
        d.items.map((i) => i.matnr).join(', '),
        d.cancelledBy ? `Cancelled by ${d.cancelledBy}` : '',
      ]),
  },
  belnr: {
    title: 'Accounting document',
    cols: ['Document', 'Type', 'Posting date', 'Source document'],
    rows: (db) => newest(db.accDocs).map((d) => [d.belnr, d.blart, fmtDate(d.budat), d.awkey]),
  },
  invoice: {
    title: 'Invoice document',
    cols: ['Invoice', 'Supplier', 'Reference', 'Payment block'],
    rows: (db) => newest(db.invoices).map((i) => [i.belnr, supplierName(db, i.lifnr), i.xblnr, i.zlspr]),
  },
  aufnr: {
    title: 'Production order',
    cols: ['Order', 'Material', 'Quantity', 'Status'],
    rows: (db) => newest(db.prodOrders).map((o) => [o.aufnr, o.matnr, String(o.gamng), orderStatus(o)]),
  },
  plnum: {
    title: 'Planned order',
    cols: ['Planned order', 'Material', 'Quantity', 'Finish', 'Type'],
    rows: (db) => db.plannedOrders.map((p) => [p.plnum, p.matnr, String(p.gsmng), fmtDate(p.pedtr), p.paart]),
  },
  table: {
    title: 'Table',
    cols: ['Table', 'Description'],
    rows: () => Object.entries(TABLES).map(([k, t]) => [k, t.text]),
  },
};
