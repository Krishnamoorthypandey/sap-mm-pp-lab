import { TCODES, type Area } from '../engine';
import { Badge, DataTable, Link } from '../shell/kit';
import { openTx } from '../shell/ui';

const tcodes = (area: Area) =>
  Object.entries(TCODES)
    .filter(([, t]) => t.area === area)
    .map(([code, t]) => [
      <Link onClick={() => openTx(code)}>{code}</Link>,
      <span className="wrap">{t.title}</span>,
      t.core ? <Badge tone="good">Core</Badge> : '',
    ]);
const TC = [{ h: 'T-code' }, { h: 'Purpose' }, { h: '' }];

const MOVES = `101|Goods receipt for PO or order|Stock +, PO/order history|Dr BSX / Cr WRX (PO) or GBB-AUF (order)
102|Reversal of 101|Stock −|Opposite of 101
122|Return delivery to supplier|Stock −, PO quantity open again|Dr WRX / Cr BSX
201|Goods issue to cost center|Unrestricted −|Dr GBB-VBR / Cr BSX
261|Goods issue to order|Unrestricted −, reservation −|Dr GBB-VBR / Cr BSX
301|Transfer plant to plant, one step|Plant A −, plant B +|Only if valuation differs
311|Transfer storage location|SLoc A −, SLoc B +|None
321|Quality inspection → unrestricted|Stock type changes|None
343|Blocked → unrestricted|Stock type changes|None
344|Unrestricted → blocked|Stock type changes|None
501|Receipt without PO|Stock +|Dr BSX / Cr GBB-ZOB
541|Send components to subcontractor|Own stock → stock at supplier|None
551|Scrapping|Unrestricted −|Dr GBB-VNG / Cr BSX
561|Initial stock entry|Stock +|Dr BSX / Cr GBB-BSA
601|Goods issue for delivery (SD)|Unrestricted −|Dr GBB-VAX / Cr BSX
641|Stock transport order issue|Plant A −, in transit +|Depends on valuation
701 / 702|Inventory difference: surplus / shortage|Stock + / −|BSX against GBB-INV`;
const KEYS = `MRP type|PD|MRP: plans from requirements
MRP type|VB|Manual reorder point: proposal when stock + receipts fall below MINBE
MRP type|ND|No planning
Lot size|EX|Exact shortage (lot-for-lot)
Lot size|FX|Fixed lot, as many lots as needed (BSTFE)
Lot size|HB|Fill up to maximum stock (MABST)
Lot size|WB / MB|Weekly / monthly lot: one proposal per period
Procurement type|E / F / X|In-house / external / both
Special procurement|10|Consignment
Special procurement|30|Subcontracting
Special procurement|40|Stock transfer from another plant
Special procurement|50|Phantom assembly: components are planned directly
Strategy group|10|Make-to-stock, forecast is netted with stock (LSF)
Strategy group|11|Make-to-stock, stock is ignored (gross planning)
Strategy group|20|Make-to-order
Strategy group|40|Planning with final assembly, sales orders consume the forecast
Strategy group|50|Planning without final assembly`;
const MD04 = `Stock|Plant stock: unrestricted + quality inspection
SafeSt|Safety stock, deducted at the start
IndReq|Planned independent requirement (MD61)
CusOrd|Sales order requirement (SD)
DepReq|Dependent requirement from a planned order
OrdRes|Reservation of a production order
PlOrd.|Planned order
PurRqs|Purchase requisition
POitem|Purchase order item
PrdOrd|Production order`;
const EXC = `06|Start date in the past|Shorten lead time or expedite
07|Finish date in the past|Receipt is late: reschedule now
10|Bring process forward|Need is earlier than the receipt
15|Postpone process|Receipt is earlier than needed
20|Cancel process|Receipt is not needed any more
96|Stock fallen below safety stock|Refill, check safety stock level`;
const STATUS = `CRTD|Created, no postings possible
REL|Released
PCNF / CNF|Partly / finally confirmed
PDLV / DLV|Partly / completely delivered
GMPS|Goods movement posted
PRC|Planned costs calculated
MANC / MACM / MSPT|Material not checked / available / missing parts
TECO|Technically completed, no longer relevant for MRP
CLSD|Closed, no costs can be posted`;
const OBYC = `BSX|Inventory account|89 / 99
WRX|GR/IR clearing|86 / 96
PRD|Price differences|83 / 93
GBB-VBR|Consumption (201, 261)|81 / 91
GBB-AUF|Factory output: receipt from order|81 / 91
GBB-BSA|Initial stock entry (561)|81 / 91
GBB-ZOB|Receipt without PO (501)|81 / 91
GBB-VNG|Scrapping (551)|81 / 91
GBB-INV|Inventory differences (701, 702)|81 / 91
GBB-VAX|Goods issue for sales (601)|81 / 91`;
const TABLES = `Organisation|T001, T001W, T001L, T024E, T024
Material|MARA, MAKT, MARC, MARD, MBEW
Supplier and info record|BUT000, LFA1, LFB1, LFM1, EINA, EINE
Purchasing|EBAN, EKKO, EKPO, EKET, EKBE
Inventory|MATDOC (S/4HANA); MKPF and MSEG are compatibility views
Invoice and finance|RBKP, RSEG, ACDOCA, BKPF
BOM, work center, routing|MAST, STKO, STPO, CRHD, MAPL, PLKO, PLPO
Planning|PBIM, PBED, PLAF, MDKP
Production order|AUFK, AFKO, AFPO, AFVC, RESB, AFRU, JEST`;
const ENTRIES = `Goods receipt for PO (101)|Inventory (BSX) 89|GR/IR clearing (WRX) 96
Invoice receipt (MIRO)|GR/IR clearing (WRX) 86|Supplier 31
Goods issue to order (261)|Consumption (GBB-VBR) 81|Inventory (BSX) 99
Goods receipt from order (101)|Inventory (BSX) 89|Factory output (GBB-AUF) 91`;

const table = (spec: string, head: string) => (
  <DataTable
    cols={head.split('|').map((h) => ({ h }))}
    rows={spec.split('\n').map((line) => line.split('|').map((c) => <span className="wrap">{c}</span>))}
  />
);

export function CheatSheetPage() {
  return (
    <main className="learn">
      <h1>Cheat sheet</h1>
      <div className="two">
        <section className="card">
          <h2>MM T-codes</h2>
          <DataTable cols={TC} rows={tcodes('MM')} />
        </section>
        <section className="card">
          <h2>PP T-codes</h2>
          <DataTable cols={TC} rows={tcodes('PP')} />
          <h3>Tools</h3>
          <DataTable cols={TC} rows={tcodes('TOOLS')} />
        </section>
      </div>
      <section className="card">
        <h2>The four core posting entries</h2>
        {table(ENTRIES, 'Event|Debit|Credit')}
      </section>
      <section className="card">
        <h2>Movement types</h2>
        {table(MOVES, 'Type|Meaning|Stock effect|Accounting')}
      </section>
      <section className="card">
        <h2>MRP keys</h2>
        {table(KEYS, 'Field|Key|Meaning')}
      </section>
      <div className="two">
        <section className="card">
          <h2>MD04 elements</h2>
          {table(MD04, 'Element|Meaning')}
        </section>
        <section className="card">
          <h2>Exception messages</h2>
          {table(EXC, 'No.|Text|What to do')}
        </section>
        <section className="card">
          <h2>Order status</h2>
          {table(STATUS, 'Status|Meaning')}
        </section>
        <section className="card">
          <h2>OBYC transaction keys</h2>
          {table(OBYC, 'Key|Meaning|Posting keys Dr / Cr')}
        </section>
      </div>
      <section className="card">
        <h2>Key tables by area</h2>
        {table(TABLES, 'Area|Tables')}
      </section>
    </main>
  );
}
