/** Transaction registry, used by the shell search, the command field and the launchpad tiles. */
export type Area = 'MM' | 'PP' | 'TOOLS';
export interface Tcode {
  title: string;
  short: string;
  area: Area;
  group: string;
  icon: string;
  core?: boolean;
}
const t = (area: Area, group: string, title: string, short: string, icon: string, core = false): Tcode => ({
  area,
  group,
  title,
  short,
  icon,
  core,
});

export const TCODES: Record<string, Tcode> = {
  MM01: t('MM', 'Master data', 'Create Material', 'Create Material', 'product', true),
  MM02: t('MM', 'Master data', 'Change Material', 'Change Material', 'edit', true),
  MM03: t('MM', 'Master data', 'Display Material', 'Display Material', 'display', true),
  BP: t('MM', 'Master data', 'Maintain Business Partner', 'Business Partner', 'supplier', true),
  ME11: t('MM', 'Master data', 'Create Info Record', 'Create Info Record', 'add-document', true),
  ME12: t('MM', 'Master data', 'Change Info Record', 'Change Info Record', 'edit'),
  ME13: t('MM', 'Master data', 'Display Info Record', 'Display Info Record', 'display'),
  ME51N: t('MM', 'Purchasing', 'Create Purchase Requisition', 'Create Requisition', 'request', true),
  ME53N: t('MM', 'Purchasing', 'Display Purchase Requisition', 'Display Requisition', 'display'),
  ME5A: t('MM', 'Purchasing', 'List Display of Purchase Requisitions', 'List of Requisitions', 'list', true),
  ME21N: t('MM', 'Purchasing', 'Create Purchase Order', 'Create Purchase Order', 'cart', true),
  ME22N: t('MM', 'Purchasing', 'Change Purchase Order', 'Change Purchase Order', 'edit', true),
  ME23N: t('MM', 'Purchasing', 'Display Purchase Order', 'Display Purchase Order', 'display', true),
  ME29N: t('MM', 'Purchasing', 'Release Purchase Order', 'Release Purchase Order', 'approvals', true),
  ME2N: t('MM', 'Purchasing', 'Purchase Orders by PO Number', 'Purchase Order List', 'list'),
  MIGO: t('MM', 'Inventory management', 'Goods Movement', 'Goods Movement', 'shipping-status', true),
  MMBE: t('MM', 'Inventory management', 'Stock Overview', 'Stock Overview', 'inventory', true),
  MB52: t('MM', 'Inventory management', 'Warehouse Stocks of Material', 'Warehouse Stocks', 'database', true),
  MB51: t('MM', 'Inventory management', 'Material Document List', 'Material Documents', 'documents', true),
  MIRO: t('MM', 'Invoice verification', 'Enter Incoming Invoice', 'Enter Invoice', 'receipt', true),
  MIR4: t('MM', 'Invoice verification', 'Display Invoice Document', 'Display Invoice', 'display', true),
  CS01: t('PP', 'Master data', 'Create Material BOM', 'Create BOM', 'tree', true),
  CS02: t('PP', 'Master data', 'Change Material BOM', 'Change BOM', 'edit'),
  CS03: t('PP', 'Master data', 'Display Material BOM', 'Display BOM', 'display', true),
  CS11: t('PP', 'Master data', 'Explode BOM: Level by Level', 'BOM Explosion', 'org-chart', true),
  CR01: t('PP', 'Master data', 'Create Work Center', 'Create Work Center', 'factory'),
  CR02: t('PP', 'Master data', 'Change Work Center', 'Change Work Center', 'edit'),
  CR03: t('PP', 'Master data', 'Display Work Center', 'Display Work Center', 'display', true),
  CA01: t('PP', 'Master data', 'Create Routing', 'Create Routing', 'process', true),
  CA02: t('PP', 'Master data', 'Change Routing', 'Change Routing', 'edit'),
  CA03: t('PP', 'Master data', 'Display Routing', 'Display Routing', 'display', true),
  MD61: t(
    'PP',
    'Demand and MRP',
    'Create Planned Independent Requirements',
    'Create Demand (PIR)',
    'appointment-2',
    true,
  ),
  MD62: t('PP', 'Demand and MRP', 'Change Planned Independent Requirements', 'Change Demand', 'edit'),
  MD63: t('PP', 'Demand and MRP', 'Display Planned Independent Requirements', 'Display Demand', 'display'),
  MD01: t('PP', 'Demand and MRP', 'MRP Run (Plant)', 'MRP Run: Plant', 'refresh', true),
  MD02: t(
    'PP',
    'Demand and MRP',
    'MRP: Single-Item, Multi-Level',
    'MRP: Multi-Level',
    'overview-chart',
    true,
  ),
  MD03: t('PP', 'Demand and MRP', 'MRP: Single-Item, Single-Level', 'MRP: Single-Level', 'bar-chart'),
  MD04: t('PP', 'Demand and MRP', 'Stock/Requirements List', 'Stock/Requirements', 'lead', true),
  CO01: t('PP', 'Shop floor control', 'Create Production Order', 'Create Order', 'create-form', true),
  CO02: t('PP', 'Shop floor control', 'Change Production Order', 'Change Order', 'edit', true),
  CO03: t('PP', 'Shop floor control', 'Display Production Order', 'Display Order', 'display', true),
  CO40: t('PP', 'Shop floor control', 'Convert Planned Order', 'Convert Planned Order', 'switch-views', true),
  CO11N: t(
    'PP',
    'Shop floor control',
    'Enter Time Ticket for Production Order',
    'Confirm Operation',
    'complete',
    true,
  ),
  COGI: t(
    'PP',
    'Shop floor control',
    'Automatic Goods Movements: Error Handling',
    'Failed Movements',
    'error',
    true,
  ),
  COOIS: t(
    'PP',
    'Shop floor control',
    'Production Order Information System',
    'Order Info System',
    'list',
    true,
  ),
  FB03: t(
    'TOOLS',
    'Tools',
    'Display Accounting Document',
    'Accounting Document',
    'accounting-document-verification',
    true,
  ),
  SE16N: t('TOOLS', 'Tools', 'General Table Display', 'Table Browser', 'table-view', true),
};

export interface Redirect {
  to: string;
  text: string;
}
const bp = (code: string): [string, Redirect] => [
  code,
  { to: 'BP', text: `Transaction ${code} was replaced by BP in S/4HANA` },
];
const migo = (code: string): [string, Redirect] => [
  code,
  { to: 'MIGO', text: `Transaction ${code} is obsolete in S/4HANA. Use transaction MIGO` },
];
export const REDIRECTS: Record<string, Redirect> = {
  ...Object.fromEntries(['XK01', 'XK02', 'XK03', 'MK01', 'MK02', 'MK03', 'FK01', 'FK02', 'FK03'].map(bp)),
  ...Object.fromEntries(['MB1A', 'MB1B', 'MB1C', 'MB01', 'MB03'].map(migo)),
  ME21: { to: 'ME21N', text: 'Transaction ME21 is obsolete. Use transaction ME21N' },
  ME51: { to: 'ME51N', text: 'Transaction ME51 is obsolete. Use transaction ME51N' },
  CO15: { to: 'CO11N', text: 'Order-level confirmation CO15 is handled with CO11N in this lab' },
  MRBR: { to: 'MIR4', text: 'Release blocked invoices here with "Release payment block" (MRBR)' },
  MD01N: { to: 'MD01', text: 'MD01N (MRP Live) runs with the MD01 screen in this lab' },
};

export type Command =
  { kind: 'open'; tcode: string; note?: string } | { kind: 'home' } | { kind: 'error'; text: string };

/** Resolves a T-code (with or without /n, /o) to an app. */
export function resolveTcode(input: string): Command {
  const raw = input.trim().toUpperCase();
  if (raw === '/N' || raw === '/NEX' || raw === '/I') return { kind: 'home' };
  const code = raw.replace(/^\/[NO]/, '').trim();
  if (TCODES[code]) return { kind: 'open', tcode: code };
  const redirect = REDIRECTS[code];
  if (redirect) return { kind: 'open', tcode: redirect.to, note: redirect.text };
  return { kind: 'error', text: `Transaction ${code || '____'} does not exist` };
}
/** Command field inside a transaction: only /n and /o may leave the screen. */
export function resolveOkCode(input: string): Command {
  if (!input.trim().startsWith('/'))
    return { kind: 'error', text: 'Function code cannot be selected – use /nXXXX' };
  return resolveTcode(input);
}
