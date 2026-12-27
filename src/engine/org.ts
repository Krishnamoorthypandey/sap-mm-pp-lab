import { fail } from './util';

/** Organisational units and customizing of the practice company (read-only). */
export const CLIENT = '800';
export const COMPANY = {
  bukrs: '1000',
  butxt: 'Learn Industries Ltd',
  ort01: 'Pune',
  land1: 'IN',
  waers: 'INR',
};
export const PLANT = { werks: '1000', name1: 'Pune plant', bwkey: '1000', bukrs: '1000' };
export const SLOCS = [
  { lgort: '0001', lgobe: 'Raw material store' },
  { lgort: '0002', lgobe: 'Finished goods store' },
  { lgort: '0003', lgobe: 'Spares store' },
];
export const PURCH_ORG = { ekorg: '1000', ekotx: 'Purchasing org. Pune' };
export const PURCH_GROUPS = [
  { ekgrp: '001', eknam: 'Raw material buyer' },
  { ekgrp: '002', eknam: 'MRO and spares buyer' },
];
export const COST_CENTERS = [
  { kostl: '4100', ktext: 'Production' },
  { kostl: '4200', ktext: 'Maintenance' },
  { kostl: '4300', ktext: 'Administration' },
];
export const GL: Record<string, string> = {
  '300000': 'Inventory raw materials',
  '790000': 'Inventory semi-finished',
  '792000': 'Inventory finished goods',
  '304000': 'Inventory spare parts',
  '310000': 'Trading goods',
  '191100': 'GR/IR clearing',
  '400000': 'Consumption',
  '410100': 'Scrapping',
  '895000': 'Factory output of production',
  '399999': 'Offset initial entry / receipt without PO',
  '231000': 'Price differences',
  '160000': 'Vendor reconciliation',
};
export const VALUATION_CLASSES: Record<string, { text: string; hkont: string; mtart: string }> = {
  '3000': { text: 'Raw materials', hkont: '300000', mtart: 'ROH' },
  '7900': { text: 'Semi-finished products', hkont: '790000', mtart: 'HALB' },
  '7920': { text: 'Finished products', hkont: '792000', mtart: 'FERT' },
  '3040': { text: 'Spare parts', hkont: '304000', mtart: 'ERSA' },
  '3100': { text: 'Trading goods', hkont: '310000', mtart: 'HAWA' },
};
export const MATERIAL_TYPES: Record<string, string> = {
  ROH: 'Raw material',
  HALB: 'Semi-finished product',
  FERT: 'Finished product',
  ERSA: 'Spare part',
  HAWA: 'Trading goods',
};
export const MATERIAL_GROUPS: Record<string, string> = {
  '001': 'Metal parts',
  '002': 'Bought-in components',
  '003': 'Paints and chemicals',
  '004': 'Maintenance supplies',
  '005': 'Bicycles and frames',
};
export const UNITS: Record<string, string> = { EA: 'Each', L: 'Litre', KG: 'Kilogram', M: 'Metre' };
export const INDUSTRY_SECTORS: Record<string, string> = {
  M: 'Mechanical engineering',
  C: 'Chemical industry',
};
export const MRP_TYPES: Record<string, string> = {
  PD: 'MRP (deterministic)',
  VB: 'Manual reorder point planning',
  ND: 'No planning',
};
export const LOT_SIZES: Record<string, string> = {
  EX: 'Lot-for-lot order quantity',
  FX: 'Fixed order quantity',
  HB: 'Replenish to maximum stock level',
};
export const PROC_TYPES: Record<string, string> = {
  E: 'In-house production',
  F: 'External procurement',
  X: 'Both procurement types',
};
export const SPECIAL_PROC: Record<string, string> = {
  '10': 'Consignment',
  '30': 'Subcontracting',
  '40': 'Stock transfer (from plant)',
  '50': 'Phantom assembly',
};
export const MRP_CONTROLLERS: Record<string, string> = {
  '001': 'Production planner',
  '002': 'Purchased parts',
};
export const SCHEDULERS: Record<string, string> = { '001': 'Frame shop', '002': 'Assembly' };
export const PAYMENT_TERMS: Record<string, string> = {
  NT30: 'Net 30 days',
  NT60: 'Net 60 days',
  '0001': 'Payable immediately',
};
export const RECON_ACCOUNT = '160000';
/** Orders of this value (INR) or more need a release: strategy S1, code 01. */
export const RELEASE_LIMIT = 50000;

export function checkPlant(werks: string): void {
  if (!werks) fail('Fill in all required entry fields: Plant');
  if (werks !== PLANT.werks) fail(`Plant ${werks} does not exist`);
}
export function checkSloc(lgort: string): void {
  if (!lgort) fail('Fill in all required entry fields: Storage location');
  if (!SLOCS.some((s) => s.lgort === lgort))
    fail(`Storage location ${lgort} does not exist in plant ${PLANT.werks}`);
}
export function checkCostCenter(kostl: string): void {
  if (!kostl) fail('Enter a cost center');
  if (!COST_CENTERS.some((c) => c.kostl === kostl)) fail(`Cost center 1000/${kostl} does not exist`);
}
export function checkPurchGroup(ekgrp: string): void {
  if (!ekgrp) fail('Fill in all required entry fields: Purchasing group');
  if (!PURCH_GROUPS.some((g) => g.ekgrp === ekgrp)) fail(`Purchasing group ${ekgrp} not defined`);
}
