/** Data model of the practice company. Field names follow the SAP technical names in lower case. */

export type MsgType = 'S' | 'E' | 'W' | 'I';
export interface Msg {
  type: MsgType;
  text: string;
}

/** Material master views: Basic, Purchasing, MRP 1, MRP 2, Work scheduling, Accounting 1. */
export type View = 'K' | 'E' | 'D1' | 'D2' | 'A' | 'B';

export type StockType = '' | 'X' | 'S'; // unrestricted | quality inspection | blocked

export interface Material {
  matnr: string;
  maktx: string;
  mtart: string;
  mbrsh: string;
  meins: string;
  matkl: string;
  views: View[];
  ersda: string;
  ekgrp: string;
  webaz: number;
  dismm: 'PD' | 'VB' | 'ND' | '';
  dispo: string;
  minbe: number;
  disls: 'EX' | 'FX' | 'HB' | '';
  bstfe: number;
  mabst: number;
  beskz: 'E' | 'F' | 'X' | '';
  sobsl: string;
  rgekz: boolean;
  dzeit: number;
  plifz: number;
  eisbe: number;
  lgpro: string;
  fevor: string;
  bklas: string;
  vprsv: 'S' | 'V' | '';
  stprs: number;
  verpr: number;
  /** Total valuated stock (quantity / value) at plant level. */
  lbkum: number;
  salk3: number;
}

export interface StockRow {
  matnr: string;
  lgort: string;
  labst: number;
  insme: number;
  speme: number;
}

export interface Supplier {
  lifnr: string;
  name: string;
  street: string;
  city: string;
  country: string;
  roles: string[];
  akont: string;
  zterm: string;
  webre: boolean;
}

export interface InfoRecord {
  infnr: string;
  lifnr: string;
  matnr: string;
  ekorg: string;
  werks: string;
  netpr: number;
  aplfz: number;
  norbm: number;
}

export interface PrItem {
  bnfpo: string;
  knttp: '' | 'K';
  matnr: string;
  menge: number;
  lfdat: string;
  werks: string;
  lgort: string;
  ekgrp: string;
  preis: number;
  kostl: string;
  lifnr: string;
  ebeln: string;
  ebelp: string;
}
export interface PurchaseReq {
  banfn: string;
  estkz: 'R' | 'B';
  badat: string;
  frgdt: string;
  exc96?: boolean;
  items: PrItem[];
}

export interface PoHistory {
  vgabe: '1' | '2';
  bwart: string;
  belnr: string;
  buzei: string;
  budat: string;
  menge: number;
  /** GR value or invoice amount, signed. */
  dmbtr: number;
  /** GR/IR clearing amount, signed (only for invoices). */
  arewr: number;
}
export interface PoItem {
  ebelp: string;
  knttp: '' | 'K';
  matnr: string;
  txz01: string;
  menge: number;
  meins: string;
  netpr: number;
  eindt: string;
  werks: string;
  lgort: string;
  kostl: string;
  banfn: string;
  bnfpo: string;
  webre: boolean;
  wemng: number;
  remng: number;
  history: PoHistory[];
}
export interface PurchaseOrder {
  ebeln: string;
  bsart: string;
  bukrs: string;
  ekorg: string;
  ekgrp: string;
  lifnr: string;
  bedat: string;
  /** '' = no release required, 'B' = blocked, 'R' = released. */
  frgke: '' | 'B' | 'R';
  items: PoItem[];
}

export interface MatDocItem {
  zeile: string;
  bwart: string;
  matnr: string;
  werks: string;
  lgort: string;
  umlgo: string;
  insmk: StockType;
  menge: number;
  meins: string;
  /** Amount in local currency (0 when no accounting document is created). */
  dmbtr: number;
  shkzg: 'S' | 'H';
  lifnr: string;
  ebeln: string;
  ebelp: string;
  aufnr: string;
  kostl: string;
  /** Reference material document / item for cancellations and returns. */
  smbln: string;
  smblp: string;
}
export interface MatDoc {
  mblnr: string;
  mjahr: string;
  blart: string;
  budat: string;
  bldat: string;
  cpudt: string;
  bktxt: string;
  xblnr: string;
  tcode: string;
  belnr: string;
  cancelledBy: string;
  cancels: string;
  items: MatDocItem[];
}

export interface AccLine {
  buzei: string;
  bschl: string;
  hkont: string;
  sgtxt: string;
  ktosl: string;
  shkzg: 'S' | 'H';
  dmbtr: number;
  zuonr: string;
  matnr: string;
  kostl: string;
  aufnr: string;
  lifnr: string;
}
export interface AccDoc {
  belnr: string;
  gjahr: string;
  blart: string;
  budat: string;
  bldat: string;
  awtyp: 'MKPF' | 'RMRP';
  awkey: string;
  bktxt: string;
  xblnr: string;
  lines: AccLine[];
}

export interface InvoiceItem {
  ebeln: string;
  ebelp: string;
  matnr: string;
  menge: number;
  wrbtr: number;
}
export interface Invoice {
  belnr: string;
  gjahr: string;
  lifnr: string;
  xblnr: string;
  bldat: string;
  budat: string;
  rmwwr: number;
  zlspr: '' | 'R';
  /** Payment block was set at posting time (kept after release, for audit). */
  wasBlocked: boolean;
  fiBelnr: string;
  items: InvoiceItem[];
}

export interface BomItem {
  posnr: string;
  postp: 'L' | 'N';
  idnrk: string;
  menge: number;
  meins: string;
}
export interface Bom {
  stlnr: string;
  matnr: string;
  werks: string;
  stlan: string;
  bmeng: number;
  datuv: string;
  items: BomItem[];
}

export interface WorkCenter {
  arbpl: string;
  ktext: string;
  verwe: string;
  werks: string;
  vgwts: string;
  steus: string;
  begin: string;
  end: string;
  ngrad: number;
  count: number;
  kostl: string;
  rate: number;
}

export interface RoutingOp {
  vornr: string;
  arbpl: string;
  steus: 'PP01' | 'PP02';
  ltxa1: string;
  bmsch: number;
  vgw01: number;
  vgw02: number;
  vgw03: number;
}
export interface Routing {
  plnnr: string;
  plnal: string;
  matnr: string;
  werks: string;
  datuv: string;
  ops: RoutingOp[];
}

export interface PirEntry {
  date: string;
  qty: number;
}
export interface Pir {
  matnr: string;
  werks: string;
  versb: string;
  bedae: string;
  period: 'M' | 'W';
  entries: PirEntry[];
}

export interface PlannedOrder {
  plnum: string;
  matnr: string;
  gsmng: number;
  psttr: string;
  pedtr: string;
  paart: 'LA' | 'NB';
  beskz: 'E' | 'F';
  firm: boolean;
  exc96?: boolean;
  comps: { matnr: string; qty: number }[];
}

export interface Reservation {
  rspos: string;
  matnr: string;
  bdmng: number;
  enmng: number;
  meins: string;
  lgort: string;
  postp: 'L' | 'N';
  rgekz: boolean;
  /** Price at the time of planning, for the planned costs. */
  price: number;
}
export interface OrderOp extends RoutingOp {
  rate: number;
  lmnga: number;
  xmnga: number;
  ism01: number;
  ism02: number;
  ism03: number;
  final: boolean;
}
export interface ProdOrder {
  aufnr: string;
  auart: string;
  matnr: string;
  werks: string;
  lgort: string;
  gamng: number;
  gmein: string;
  gstrp: string;
  gltrp: string;
  erdat: string;
  plnum: string;
  released: boolean;
  teco: boolean;
  gmps: boolean;
  matCheck: 'MANC' | 'MACM' | 'MSPT';
  wemng: number;
  comps: Reservation[];
  ops: OrderOp[];
}

export interface Confirmation {
  rueck: string;
  aufnr: string;
  vornr: string;
  aueru: 'P' | 'F' | 'A';
  final: boolean;
  lmnga: number;
  xmnga: number;
  ism01: number;
  ism02: number;
  ism03: number;
  budat: string;
}

export interface CogiEntry {
  id: string;
  aufnr: string;
  vornr: string;
  rueck: string;
  matnr: string;
  lgort: string;
  menge: number;
  meins: string;
  bwart: string;
  budat: string;
  error: string;
}

export interface Db {
  nr: Record<string, number>;
  materials: Material[];
  stock: StockRow[];
  suppliers: Supplier[];
  infoRecords: InfoRecord[];
  prs: PurchaseReq[];
  pos: PurchaseOrder[];
  matDocs: MatDoc[];
  accDocs: AccDoc[];
  invoices: Invoice[];
  boms: Bom[];
  workCenters: WorkCenter[];
  routings: Routing[];
  pirs: Pir[];
  plannedOrders: PlannedOrder[];
  prodOrders: ProdOrder[];
  confirmations: Confirmation[];
  cogi: CogiEntry[];
  /** Planning file: materials with an MRP-relevant change since the last run. */
  planFile: string[];
}
