/** Logistics invoice verification (MIRO / MIR4). */
import { accLine, balanceOf, checkReleased, findPo, findPoItem, postAccDoc } from './goods';
import { RECON_ACCOUNT } from './org';
import type { AccLine, Db, Invoice, PoItem } from './types';
import { fail, fmtNum, fmtQty, isDate, nextNumber, round2, round3, sum, today, year } from './util';

/** Price variances above this share of the PO price block the invoice for payment (tolerance key PP). */
export const PRICE_TOLERANCE = 0.05;

export interface InvoiceItemInput {
  ebeln: string;
  ebelp: string;
  menge: number;
  wrbtr: number;
}
export interface InvoiceInput {
  bldat: string;
  budat?: string;
  xblnr: string;
  gross: number;
  items: InvoiceItemInput[];
}
export interface InvoiceProposal extends InvoiceItemInput {
  matnr: string;
  text: string;
  meins: string;
  netpr: number;
  open: number;
}

/** Quantity that can still be invoiced: GR-based = received − invoiced, otherwise ordered − invoiced. */
export const openInvoiceQty = (i: PoItem): number => round3((i.webre ? i.wemng : i.menge) - i.remng);

/** GR/IR value cleared by an invoice for `qty`: the value of the goods receipts still open. */
function clearingValue(i: PoItem, qty: number): number {
  const received = round2(sum(i.history.filter((h) => h.vgabe === '1').map((h) => h.dmbtr)));
  const cleared = round2(sum(i.history.filter((h) => h.vgabe === '2').map((h) => h.arewr)));
  const openQty = round3(i.wemng - i.remng);
  if (openQty <= 0 || qty > openQty) return round2(qty * i.netpr);
  return round2(((received - cleared) * qty) / openQty);
}

export function proposeInvoice(db: Db, ebeln: string): InvoiceProposal[] {
  const po = findPo(db, ebeln);
  const rows = po.items.filter((i) => openInvoiceQty(i) > 0);
  if (!rows.length)
    fail(
      `Document ${ebeln} contains no items to be invoiced: ${po.items.some((i) => i.wemng) ? 'already invoiced' : 'post the goods receipt first (GR-based invoice verification)'}`,
    );
  return rows.map((i) => {
    const open = openInvoiceQty(i);
    return {
      ebeln,
      ebelp: i.ebelp,
      matnr: i.matnr,
      text: i.txz01,
      meins: i.meins,
      netpr: i.netpr,
      open,
      menge: open,
      wrbtr: round2(open * i.netpr),
    };
  });
}

export const invoiceBalance = (gross: number, items: { wrbtr: number }[]): number =>
  round2(gross - sum(items.map((i) => i.wrbtr)));

interface InvoiceCheck {
  lines: AccLine[];
  lifnr: string;
  blocked: boolean;
}
/** Checks the entries and builds the accounting lines (used by Simulate and Post). */
export function simulateInvoice(db: Db, inv: InvoiceInput): InvoiceCheck {
  if (!inv.items.length) fail('Enter a purchase order reference: no items selected');
  let lifnr = '';
  let blocked = false;
  const lines: AccLine[] = [];
  for (const it of inv.items) {
    const po = findPo(db, it.ebeln);
    checkReleased(po);
    if (lifnr && lifnr !== po.lifnr)
      fail(`Purchase order ${po.ebeln} belongs to a different invoicing party`);
    lifnr = po.lifnr;
    const poItem = findPoItem(po, it.ebelp);
    if (!(it.menge > 0)) fail(`Enter a quantity (item ${it.ebelp})`);
    if (!(it.wrbtr > 0)) fail(`Enter an amount (item ${it.ebelp})`);
    const open = openInvoiceQty(poItem);
    if (it.menge > open)
      fail(
        `Invoice quantity exceeds the quantity to be invoiced by ${fmtQty(round3(it.menge - open))} ${poItem.meins} (item ${it.ebelp})`,
      );
    const clearing = clearingValue(poItem, it.menge);
    const expected = it.menge * poItem.netpr;
    if (Math.abs(it.wrbtr - expected) / expected > PRICE_TOLERANCE + 1e-9) blocked = true;
    const info = { matnr: poItem.matnr, zuonr: `${po.ebeln}${poItem.ebelp}` };
    lines.push(accLine('WRX', '191100', clearing, info));
    const diff = round2(it.wrbtr - clearing);
    if (diff) lines.push(accLine('PRD', '231000', diff, info));
  }
  const total = round2(sum(inv.items.map((i) => i.wrbtr)));
  lines.unshift(accLine('', RECON_ACCOUNT, -total, { lifnr, zuonr: inv.xblnr }));
  if (balanceOf(lines) !== 0) fail('Balance not zero');
  return { lines, lifnr, blocked };
}

export function postInvoice(db: Db, inv: InvoiceInput): Invoice {
  if (!inv.bldat) fail('Fill in all required entry fields: Invoice date');
  if (!isDate(inv.bldat)) fail('Enter a valid invoice date');
  if (!(inv.gross > 0)) fail('Fill in all required entry fields: Amount');
  const xblnr = inv.xblnr.trim().toUpperCase();
  if (!xblnr) fail('Fill in all required entry fields: Reference');
  const { lines, lifnr, blocked } = simulateInvoice(db, { ...inv, xblnr });
  const duplicate = db.invoices.find((i) => i.lifnr === lifnr && i.xblnr === xblnr);
  if (duplicate)
    fail(
      `Check if invoice already entered under accounting doc. no. ${duplicate.belnr} (reference ${xblnr})`,
    );
  const balance = invoiceBalance(inv.gross, inv.items);
  if (balance !== 0) fail(`Balance not zero: ${fmtNum(balance)} INR`);
  const budat = inv.budat || today();
  if (budat > today()) fail('Posting date is in the future: posting only possible in the current period');

  const belnr = nextNumber(db, 'INV');
  const items = inv.items.map((it) => {
    const poItem = findPoItem(findPo(db, it.ebeln), it.ebelp);
    const arewr = clearingValue(poItem, it.menge);
    poItem.remng = round3(poItem.remng + it.menge);
    poItem.history.push({
      vgabe: '2',
      bwart: '',
      belnr,
      buzei: it.ebelp,
      budat,
      menge: it.menge,
      dmbtr: it.wrbtr,
      arewr,
    });
    return { ...it, matnr: poItem.matnr };
  });
  const fiBelnr = postAccDoc(
    db,
    { blart: 'RE', budat, bldat: inv.bldat, awtyp: 'RMRP', awkey: belnr, bktxt: '', xblnr },
    lines,
  );
  const invoice: Invoice = {
    belnr,
    gjahr: year(budat),
    lifnr,
    xblnr,
    bldat: inv.bldat,
    budat,
    rmwwr: round2(inv.gross),
    zlspr: blocked ? 'R' : '',
    wasBlocked: blocked,
    fiBelnr,
    items,
  };
  db.invoices.push(invoice);
  return invoice;
}

export function findInvoice(db: Db, belnr: string): Invoice {
  if (!belnr) fail('Fill in all required entry fields: Invoice document');
  return db.invoices.find((i) => i.belnr === belnr) ?? fail(`Invoice document ${belnr} does not exist`);
}
export function releaseInvoice(db: Db, belnr: string): Invoice {
  const inv = findInvoice(db, belnr);
  if (!inv.zlspr) fail(`Invoice document ${belnr} is not blocked for payment`);
  inv.zlspr = '';
  return inv;
}
