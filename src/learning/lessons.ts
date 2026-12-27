import type { Db, MatDocItem } from '../engine';

/** A lab task ticks itself off as soon as `check` finds the data or the recorded user action. */
export interface LabTask {
  id: string;
  text: string;
  hint: string;
  tcode: string;
  params?: Record<string, string>;
  check: (db: Db, did: (event: string) => boolean) => boolean;
}
export interface ReadTask {
  id: string;
  text: string;
  hint: string;
}
export interface Lesson {
  no: number;
  title: string;
  prio: 'Core 20 %' | 'Next' | 'Later';
  minutes: number;
  notes: string[];
  say: string;
  tasks: LabTask[];
  reading?: ReadTask[];
}

const SEED_PO = '4500000001';
const did = (event: string) => (_: Db, has: (event: string) => boolean) => has(event);
/** Items of goods movements that were not cancelled. */
const movements = (db: Db): MatDocItem[] =>
  db.matDocs.filter((d) => !d.cancelledBy && !d.cancels).flatMap((d) => d.items);
const frameOrders = (db: Db) => db.prodOrders.filter((o) => o.matnr === 'SFG-FRAME');
const bell = 'RM-BELL';

export const LESSONS: Lesson[] = [
  {
    no: 1,
    title: 'Navigation and S/4HANA basics',
    prio: 'Core 20 %',
    minutes: 45,
    notes: [
      'A transaction code (T-code) opens a program directly. Type it in the search field at the top or use a tile.',
      'Inside a transaction, /nXXXX leaves the screen and starts another one; /oXXXX opens it in a new session.',
      'Enter checks your input, F3 goes back, F4 lists valid values, F1 explains a field, F8 executes a report, Ctrl+S saves.',
      'The status bar shows the result: green = success, red = error, orange = warning, blue = information.',
      'S/4HANA runs on the HANA database. Fiori apps are the new surface; the classic T-codes still work.',
      'Endings tell the purpose: 01 create, 02 change, 03 display. The N in ME21N means the newer single-screen version.',
    ],
    say: 'I navigate with T-codes and the Fiori launchpad, use F1 and F4 to understand fields and values, and always read the status bar message before I continue.',
    tasks: [
      {
        id: 'l1-mmbe',
        text: 'Display the stock of RM-TUBE in MMBE',
        hint: 'Enter RM-TUBE and press Execute.',
        tcode: 'MMBE',
        check: did('mmbe:RM-TUBE'),
      },
      {
        id: 'l1-mm03',
        text: 'Display material FG-BIKE in MM03',
        hint: 'Enter the material, select the views, then open Accounting 1.',
        tcode: 'MM03',
        check: did('mm03:FG-BIKE'),
      },
      {
        id: 'l1-f1',
        text: 'Open the F1 help of any field',
        hint: 'Click a field label, or put the cursor in the field and press F1.',
        tcode: 'MM03',
        check: did('f1'),
      },
      {
        id: 'l1-ok',
        text: 'Leave a transaction with /n in the command field',
        hint: 'Inside a transaction, type /nMB52 in the command field and press Enter.',
        tcode: 'MMBE',
        check: did('okcode'),
      },
    ],
  },
  {
    no: 2,
    title: 'Organisational structure',
    prio: 'Core 20 %',
    minutes: 40,
    notes: [
      'Client (800) → company code (1000, legal books) → plant (1000, makes and stores goods) → storage location (0001–0003).',
      'The purchasing organization negotiates and buys; the purchasing group is the buyer.',
      'Quantities are managed per storage location, values per valuation area. Here the valuation area is the plant.',
      'One plant belongs to exactly one company code. One company code can have many plants.',
      'Tables: T001 company code, T001W plant, T001L storage location, T024E purchasing organization, T024 purchasing group.',
    ],
    say: 'The plant is the key level for logistics: MRP, stock and valuation run there, and it links to one company code for finance and to a purchasing organization for buying.',
    tasks: [
      {
        id: 'l2-t001w',
        text: 'Show table T001W (plants) in SE16N',
        hint: 'Enter T001W and press Execute.',
        tcode: 'SE16N',
        params: { table: 'T001W' },
        check: did('se16n:T001W'),
      },
      {
        id: 'l2-t001l',
        text: 'Show table T001L (storage locations) in SE16N',
        hint: 'Which location is the spares store?',
        tcode: 'SE16N',
        params: { table: 'T001L' },
        check: did('se16n:T001L'),
      },
      {
        id: 'l2-mb52',
        text: 'Run MB52 and compare the storage locations',
        hint: 'Leave the filters empty and press Execute.',
        tcode: 'MB52',
        check: did('mb52'),
      },
    ],
  },
  {
    no: 3,
    title: 'Material master',
    prio: 'Core 20 %',
    minutes: 90,
    notes: [
      'One material number, many views: each department maintains its own data (Purchasing, MRP, Accounting …).',
      'The material type (ROH, HALB, FERT, ERSA, HAWA) controls views, valuation class and procurement type.',
      'MRP 1 says how to plan (MRP type, lot size); MRP 2 says how to procure (E or F, lead times, safety stock).',
      'Accounting 1: valuation class → inventory account; price control S (standard) or V (moving average).',
      'General data is in MARA/MAKT, plant data in MARC, valuation in MBEW, storage location data in MARD.',
      'If a view is missing, run MM01 again for the same number: it extends the material.',
    ],
    say: 'Most process errors come from master data, so I check the MRP and Accounting views first: MRP type, lot size, procurement type, valuation class and price control.',
    tasks: [
      {
        id: 'l3-create',
        text: 'Create RM-BELL (ROH) with Basic, Purchasing, MRP 1, MRP 2 and Accounting views',
        hint: 'Unit EA, material group 002, purch. group 001, PD, controller 002, lot size EX, F, delivery time 4 days, class 3000, V, price 120.',
        tcode: 'MM01',
        check: (db) =>
          db.materials.some(
            (m) =>
              m.matnr === bell &&
              m.mtart === 'ROH' &&
              (['K', 'E', 'D1', 'D2', 'B'] as const).every((v) => m.views.includes(v)) &&
              m.bklas === '3000' &&
              m.vprsv === 'V' &&
              m.verpr === 120,
          ),
      },
      {
        id: 'l3-display',
        text: 'Display RM-BELL in MM03',
        hint: 'Check all five views.',
        tcode: 'MM03',
        params: { matnr: bell },
        check: did('mm03:RM-BELL'),
      },
    ],
  },
  {
    no: 4,
    title: 'Business partner and info record',
    prio: 'Core 20 %',
    minutes: 45,
    notes: [
      'In S/4HANA every supplier is a business partner. BP replaces XK01, MK01 and FK01.',
      'Role FLVN00 holds Finance data (reconciliation account, payment terms); FLVN01 holds purchasing data.',
      'All supplier postings run through the reconciliation account 160000 in the general ledger.',
      'The info record stores price and delivery time for one supplier + material. ME21N reads the price from it.',
      'Tables: LFA1 general, LFB1 company code, LFM1 purchasing; EINA and EINE for the info record.',
    ],
    say: 'I create the supplier once in BP with the roles FLVN00 and FLVN01, then maintain the info record in ME11 so that purchase orders get the right price automatically.',
    tasks: [
      {
        id: 'l4-bp',
        text: 'Create a supplier for bells in BP',
        hint: 'Create organization, name “Tring Bells”, city Pune, both roles, reconciliation account 160000, terms NT30.',
        tcode: 'BP',
        check: (db) =>
          db.suppliers.some(
            (s) => Number(s.lifnr) > 100004 && s.roles.includes('FLVN00') && s.roles.includes('FLVN01'),
          ),
      },
      {
        id: 'l4-me11',
        text: 'Create an info record for RM-BELL',
        hint: 'Your new supplier + RM-BELL, purch. org. 1000, plant 1000, net price 120, delivery time 4 days.',
        tcode: 'ME11',
        params: { matnr: bell },
        check: (db) => db.infoRecords.some((r) => r.matnr === bell),
      },
      {
        id: 'l4-me13',
        text: 'Display an info record in ME13',
        hint: 'Use F4 to find supplier and material.',
        tcode: 'ME13',
        check: did('me13'),
      },
    ],
  },
  {
    no: 5,
    title: 'Purchase requisition to purchase order',
    prio: 'Core 20 %',
    minutes: 75,
    notes: [
      'The requisition (PR) is an internal request. The purchase order (PO) is the binding order to the supplier.',
      'PRs come from people (creation indicator R) or from MRP (B).',
      'Create the PO with reference to the PR: data is copied and the PR item is closed.',
      'Item category and account assignment: empty = into stock, K = consumed by a cost center.',
      'The price comes from the info record. A purchase order can only be changed within limits after a goods receipt.',
      'Tables: EBAN for requisitions; EKKO, EKPO, EKET and EKBE for purchase orders.',
    ],
    say: 'I convert requisitions into purchase orders with reference, so quantity, date and account assignment are copied and the requisition is marked as ordered.',
    tasks: [
      {
        id: 'l5-pr',
        text: 'Create a requisition for 100 RM-BELL in ME51N',
        hint: 'Enter the material and 100; the other fields are proposed.',
        tcode: 'ME51N',
        check: (db) =>
          db.prs.some((p) => p.estkz === 'R' && p.items.some((i) => i.matnr === bell && i.menge >= 100)),
      },
      {
        id: 'l5-po',
        text: 'Create the PO in ME21N with reference to the requisition',
        hint: 'Press “Document overview / adopt PR”, tick the item, press Adopt, check the supplier and save.',
        tcode: 'ME21N',
        check: (db) => db.pos.some((p) => p.items.some((i) => i.matnr === bell && i.banfn !== '')),
      },
      {
        id: 'l5-me23n',
        text: 'Display a purchase order in ME23N',
        hint: 'F4 on the PO number shows all orders.',
        tcode: 'ME23N',
        check: did('me23n'),
      },
      {
        id: 'l5-me5a',
        text: 'List the requisitions in ME5A',
        hint: 'Your requisition should have the status “PO created”.',
        tcode: 'ME5A',
        check: did('me5a'),
      },
    ],
  },
  {
    no: 6,
    title: 'Inventory management',
    prio: 'Core 20 %',
    minutes: 90,
    notes: [
      'MIGO does everything: Action (what) + Reference (which document) + movement type (how).',
      'A goods movement creates a material document. If the value changes, an accounting document follows.',
      'Stock types: unrestricted, quality inspection, blocked. Only unrestricted stock can be consumed.',
      'Know by heart: 101 receipt, 122 return, 201 cost center, 261 order, 311 transfer, 321 QI release, 551 scrap, 561 opening stock.',
      'Reversal = movement type + 1 (101 → 102). A material document is never deleted, only cancelled.',
      'The items must be ticked “Item OK” before you post.',
    ],
    say: 'For a goods receipt I use MIGO with A01, R01 and movement type 101. The stock goes up, the PO history is updated, and the system posts inventory against GR/IR.',
    tasks: [
      {
        id: 'l6-101',
        text: 'Receive the RM-BELL order with 101 into quality inspection',
        hint: 'A01 + R01 + PO number, Enter. Stock type “Quality inspection”, tick Item OK, Post.',
        tcode: 'MIGO',
        params: { action: 'A01', ref: 'R01' },
        check: (db) => movements(db).some((i) => i.bwart === '101' && i.ebeln !== '' && i.insmk === 'X'),
      },
      {
        id: 'l6-321',
        text: 'Release the inspection stock with 321',
        hint: 'A08 Transfer posting + R10 Other, movement type 321, RM-BELL, 100, storage location 0001.',
        tcode: 'MIGO',
        params: { action: 'A08', bwart: '321' },
        check: (db) => movements(db).some((i) => i.bwart === '321'),
      },
      {
        id: 'l6-201',
        text: 'Issue SP-OIL to cost center 4200 with 201',
        hint: 'A07 + R10, movement type 201, 2 L from storage location 0003.',
        tcode: 'MIGO',
        params: { action: 'A07', bwart: '201' },
        check: (db) =>
          movements(db).some((i) => i.bwart === '201' && i.matnr === 'SP-OIL' && i.kostl === '4200'),
      },
      {
        id: 'l6-311',
        text: 'Move any stock to another storage location with 311',
        hint: 'A08 + R10, movement type 311, for example 5 RM-SEAT from 0001 to 0003. Then move it back.',
        tcode: 'MIGO',
        params: { action: 'A08', bwart: '311' },
        check: (db) => movements(db).some((i) => i.bwart === '311'),
      },
      {
        id: 'l6-mb51',
        text: 'Find your postings in MB51',
        hint: 'Execute without filters and click a line to open the document.',
        tcode: 'MB51',
        check: did('mb51'),
      },
    ],
  },
  {
    no: 7,
    title: 'Invoice verification and valuation',
    prio: 'Core 20 %',
    minutes: 90,
    notes: [
      'Three-way match: purchase order, goods receipt and invoice must agree in quantity and price.',
      'GR posting: Dr inventory (BSX) / Cr GR/IR (WRX). Invoice posting: Dr GR/IR (WRX) / Cr supplier.',
      'After both, GR/IR 191100 is zero for the item. A remaining balance means that a receipt or an invoice is missing.',
      'Price control V: a receipt at a new price changes the moving average. S: the difference goes to PRD.',
      'Variance above the tolerance (OMR6, here 5 %) sets payment block R. MRBR releases it.',
      'Reference = supplier invoice number. The system uses it to find duplicate invoices.',
    ],
    say: 'MIRO clears the GR/IR account against the supplier. I check that the balance is zero, simulate the posting, and look at blocked invoices in MRBR together with the buyer.',
    tasks: [
      {
        id: 'l7-miro',
        text: 'Post the invoice for the RM-BELL order in MIRO',
        hint: 'Reference e.g. TB-1001, amount 12000, load the PO, check that the balance is green, Post.',
        tcode: 'MIRO',
        check: (db) => db.invoices.some((i) => i.items.some((x) => x.matnr === bell)),
      },
      {
        id: 'l7-we',
        text: 'Display a WE document (goods receipt) in FB03',
        hint: 'F4 shows the document types. Find the BSX and WRX lines.',
        tcode: 'FB03',
        check: did('fb03:WE'),
      },
      {
        id: 'l7-re',
        text: 'Display an RE document (invoice) in FB03',
        hint: 'Find the supplier line with posting key 31.',
        tcode: 'FB03',
        check: did('fb03:RE'),
      },
      {
        id: 'l7-block',
        text: 'Post an invoice with more than 5 % price variance and release the block in MIR4',
        hint: 'New PO and GR for 10 RM-TUBE (1,800). Invoice 2,000: change the item amount to 2,000 as well. Then MIR4 → Release payment block.',
        tcode: 'MIR4',
        check: (db) => db.invoices.some((i) => i.wasBlocked && !i.zlspr),
      },
    ],
  },
  {
    no: 8,
    title: 'Release strategy, reports and tables',
    prio: 'Next',
    minutes: 60,
    notes: [
      'A release strategy asks for approval before a PO is binding. Here: total value of 50,000 INR or more, strategy S1, code 01.',
      'No goods receipt and no invoice is possible while the PO is blocked.',
      'Raising the value of a released PO starts the approval again.',
      'ME2N lists POs by number, ME2L by supplier, ME2M by material.',
      'SE16N shows the raw data. EKKO is the header, EKPO the items, EKBE the history.',
    ],
    say: 'If a goods receipt fails because the order is not released, I check the release tab in ME23N, see which code is missing, and contact the approver.',
    tasks: [
      {
        id: 'l8-rel',
        text: 'Create a PO of at least 50,000 INR and release it in ME29N',
        hint: 'For example 300 RM-TUBE from 100001 (54,000 INR).',
        tcode: 'ME21N',
        check: (db) => db.pos.some((p) => p.ebeln !== SEED_PO && p.frgke === 'R'),
      },
      {
        id: 'l8-me2n',
        text: 'List the purchase orders in ME2N',
        hint: 'Try “Open items only”.',
        tcode: 'ME2N',
        check: did('me2n'),
      },
      {
        id: 'l8-ekpo',
        text: 'Show EKPO in SE16N',
        hint: 'Find NETPR, MENGE and BANFN.',
        tcode: 'SE16N',
        params: { table: 'EKPO' },
        check: did('se16n:EKPO'),
      },
      {
        id: 'l8-ekbe',
        text: 'Show EKBE in SE16N',
        hint: 'VGABE 1 = goods receipt, 2 = invoice receipt.',
        tcode: 'SE16N',
        params: { table: 'EKBE' },
        check: did('se16n:EKBE'),
      },
    ],
  },
  {
    no: 9,
    title: 'PP master data',
    prio: 'Core 20 %',
    minutes: 90,
    notes: [
      'BOM (CS01) = what goes in. Routing (CA01) = how it is made. Work center (CR01) = where and at what rate.',
      'A BOM is single-level. The multi-level structure appears because components have their own BOM (CS11).',
      'Item category L = stock item, N = non-stock item bought for the order.',
      'Routing times: setup once per order, machine and labor per base quantity.',
      'S/4HANA needs a production version (BOM + routing) in real systems. This lab picks the only BOM and routing.',
      'Tables: MAST/STKO/STPO for the BOM, MAPL/PLKO/PLPO for the routing, CRHD for the work center.',
    ],
    say: 'MRP needs the BOM to calculate components, and the order needs the routing for scheduling and costs. In S/4HANA the production version links both.',
    tasks: [
      {
        id: 'l9-mat',
        text: 'Create FG-KIDBIKE (FERT, E, PD, EX, 2 days, price control S 3900)',
        hint: 'Copy from FG-BIKE to save time, then change description and standard price.',
        tcode: 'MM01',
        check: (db) =>
          db.materials.some(
            (m) =>
              m.matnr === 'FG-KIDBIKE' &&
              m.mtart === 'FERT' &&
              m.beskz === 'E' &&
              m.dismm === 'PD' &&
              m.disls === 'EX' &&
              m.dzeit === 2 &&
              m.vprsv === 'S' &&
              m.stprs === 3900,
          ),
      },
      {
        id: 'l9-bom',
        text: 'Create its BOM: SFG-FRAME 1, RM-WHEEL 2, RM-SEAT 1, RM-BELL 1',
        hint: 'CS01, plant 1000, usage 1, base quantity 1.',
        tcode: 'CS01',
        params: { matnr: 'FG-KIDBIKE' },
        check: (db) =>
          db.boms.some(
            (b) =>
              b.matnr === 'FG-KIDBIKE' &&
              ['SFG-FRAME', 'RM-WHEEL', 'RM-SEAT', bell].every((c) => b.items.some((i) => i.idnrk === c)) &&
              b.items.find((i) => i.idnrk === 'RM-WHEEL')?.menge === 2 * b.bmeng,
          ),
      },
      {
        id: 'l9-route',
        text: 'Create its routing with an operation on ASSY01',
        hint: 'CA01, operation 0010, work center ASSY01, setup 10, labor 25 minutes.',
        tcode: 'CA01',
        params: { matnr: 'FG-KIDBIKE' },
        check: (db) =>
          db.routings.some((r) => r.matnr === 'FG-KIDBIKE' && r.ops.some((o) => o.arbpl === 'ASSY01')),
      },
      {
        id: 'l9-cs11',
        text: 'Explode FG-BIKE over all levels in CS11',
        hint: 'Use required quantity 40 and look at the shortages.',
        tcode: 'CS11',
        params: { matnr: 'FG-BIKE' },
        check: did('cs11:FG-BIKE'),
      },
    ],
  },
  {
    no: 10,
    title: 'Demand management and MRP',
    prio: 'Core 20 %',
    minutes: 90,
    notes: [
      'MD61 stores the demand (planned independent requirements). MRP turns it into proposals.',
      'Net requirement = demand + safety stock − stock − fixed receipts.',
      'Low-level codes make sure that a component is planned after all its parents.',
      'E → planned order, which creates dependent requirements for the components. F → purchase requisition.',
      'MD04 is the most important screen of a planner: read it from top to bottom and watch the available quantity.',
      'Exceptions: 06 start in the past, 07 finish in the past, 96 below safety stock.',
    ],
    say: 'I start with MD04: the available quantity shows when we run short, and the exception messages tell me which orders to expedite, postpone or cancel.',
    tasks: [
      {
        id: 'l10-md61',
        text: 'Enter demand for FG-BIKE in MD61: 30 and 40 pieces in two months',
        hint: 'Use the next two months, so there is still time to produce.',
        tcode: 'MD61',
        params: { matnr: 'FG-BIKE' },
        check: (db) =>
          db.pirs.some(
            (p) => p.matnr === 'FG-BIKE' && [30, 40].every((q) => p.entries.some((e) => e.qty === q)),
          ),
      },
      {
        id: 'l10-md02',
        text: 'Run MD02 for FG-BIKE',
        hint: 'Keep the proposed parameters and press Execute.',
        tcode: 'MD02',
        params: { matnr: 'FG-BIKE' },
        check: did('md02:FG-BIKE'),
      },
      {
        id: 'l10-md04a',
        text: 'Read MD04 for FG-BIKE',
        hint: '8 in stock, so the first planned order is 22 instead of 30.',
        tcode: 'MD04',
        params: { matnr: 'FG-BIKE' },
        check: did('md04:FG-BIKE'),
      },
      {
        id: 'l10-md04b',
        text: 'Read MD04 for RM-TUBE',
        hint: 'DepReq comes from the SFG-FRAME planned orders: 4 tubes per frame.',
        tcode: 'MD04',
        params: { matnr: 'RM-TUBE' },
        check: did('md04:RM-TUBE'),
      },
    ],
  },
  {
    no: 11,
    title: 'Production order',
    prio: 'Core 20 %',
    minutes: 120,
    notes: [
      'Life cycle: create → release → issue → confirm → receive → TECO → settle → close.',
      'The order copies the BOM into components (RESB) and the routing into operations (AFVC).',
      'Release (REL) allows goods movements and confirmations. Missing parts give status MSPT.',
      'Confirmation CO11N records yield, scrap and times. Backflushed components are issued automatically.',
      'Actual costs = materials issued + activities. The receipt credits the order at standard price; the rest is the variance.',
      'TECO removes the order from MRP: open reservations and receipts disappear.',
    ],
    say: 'I convert the planned order, release it, issue components with 261, confirm the operations, receive with 101 and set TECO, then I compare planned and actual costs.',
    tasks: [
      {
        id: 'l11-conv',
        text: 'Convert a SFG-FRAME planned order into a production order',
        hint: 'MD04 for SFG-FRAME → “→ Production order”, or CO40. Take the first one (22 pieces): its material is in stock.',
        tcode: 'MD04',
        params: { matnr: 'SFG-FRAME' },
        check: (db) => frameOrders(db).some((o) => o.plnum !== ''),
      },
      {
        id: 'l11-rel',
        text: 'Release the order in CO02',
        hint: 'Look at the status line: CRTD becomes REL.',
        tcode: 'CO02',
        check: (db) => frameOrders(db).some((o) => o.released),
      },
      {
        id: 'l11-261',
        text: 'Issue RM-TUBE to the order with 261 in MIGO',
        hint: 'A07 + R08 + order number. Tick only RM-TUBE: RM-PAINT is backflushed.',
        tcode: 'MIGO',
        params: { action: 'A07', ref: 'R08' },
        check: (db) =>
          frameOrders(db).some((o) =>
            movements(db).some((i) => i.bwart === '261' && i.aufnr === o.aufnr && i.matnr === 'RM-TUBE'),
          ),
      },
      {
        id: 'l11-conf',
        text: 'Confirm all operations of the order as final in CO11N',
        hint: 'Operation 0010 first, then 0020. Confirmation type “Final”.',
        tcode: 'CO11N',
        check: (db) => frameOrders(db).some((o) => o.ops.every((x) => x.final)),
      },
      {
        id: 'l11-101',
        text: 'Receive the frames with 101 for the order',
        hint: 'MIGO: A01 + R08 + order number.',
        tcode: 'MIGO',
        params: { action: 'A01', ref: 'R08' },
        check: (db) => frameOrders(db).some((o) => o.wemng >= o.gamng),
      },
      {
        id: 'l11-teco',
        text: 'Set TECO in CO02 and read the Costs tab',
        hint: 'Compare planned costs, actual costs and the goods receipt credit.',
        tcode: 'CO02',
        check: (db, has) => db.prodOrders.some((o) => o.teco && o.wemng > 0 && has(`costs:${o.aufnr}`)),
      },
    ],
  },
  {
    no: 12,
    title: 'Integration of MM and PP',
    prio: 'Next',
    minutes: 90,
    notes: [
      'MRP requisitions (creation indicator B) are the bridge from production planning to purchasing.',
      'Production depends on correct stock: late goods receipts cause missing parts and COGI errors.',
      'COGI collects failed automatic movements. Fix the cause (stock, storage location, period), then repost.',
      'Process COGI every day: until then stock and order costs are wrong.',
      'Cancel with MIGO A03. The original and the reversal stay visible in MB51.',
    ],
    say: 'When stock and the shop floor do not match, I check COGI first. I fix the missing stock or storage location and repost, so inventory and order costs are correct again.',
    tasks: [
      {
        id: 'l12-pr',
        text: 'Turn an MRP requisition into a purchase order',
        hint: 'ME5A shows creation indicator B. Use the “→ PO” action, then save in ME21N.',
        tcode: 'ME5A',
        check: (db) => db.prs.some((p) => p.estkz === 'B' && p.items.some((i) => i.ebeln)),
      },
      {
        id: 'l12-cogi',
        text: 'Cause a COGI error and fix it',
        hint: 'CO01: 100 SFG-FRAME, release, confirm 0010 with 100. RM-PAINT is short. Receive 50 L with MIGO A01/R10/501, then COGI → Repost.',
        tcode: 'COGI',
        check: (db) => db.matDocs.some((d) => d.tcode === 'COGI'),
      },
      {
        id: 'l12-cancel',
        text: 'Cancel a material document in MIGO',
        hint: 'A03 + R02 + document number, for example your 311 or 201 posting.',
        tcode: 'MIGO',
        params: { action: 'A03', ref: 'R02' },
        check: (db) => db.matDocs.some((d) => d.cancels !== ''),
      },
      {
        id: 'l12-resb',
        text: 'Show RESB in SE16N',
        hint: 'Compare BDMNG (required) with ENMNG (withdrawn).',
        tcode: 'SE16N',
        params: { table: 'RESB' },
        check: did('se16n:RESB'),
      },
      {
        id: 'l12-afru',
        text: 'Show AFRU in SE16N',
        hint: 'One line per confirmation, with yield, scrap and times.',
        tcode: 'SE16N',
        params: { table: 'AFRU' },
        check: did('se16n:AFRU'),
      },
    ],
  },
  {
    no: 13,
    title: 'The other 20 %',
    prio: 'Later',
    minutes: 120,
    notes: [
      'Read these topics after the core. Know what they are for and which T-codes belong to them.',
      'You do not need to configure them in the first weeks of a new job.',
      'Tick a topic when you can explain it in two sentences.',
      'These ticks do not count towards the 48 lab tasks.',
      'Ask in your new company which of them are in use, and learn those first.',
    ],
    say: 'I know the special processes such as subcontracting, consignment and stock transport orders in principle, and I can go deeper into the ones your plant uses.',
    tasks: [],
    reading: [
      {
        id: 'r-special',
        text: 'Special procurement',
        hint: 'Subcontracting: 541 sends components to the supplier, 543 consumes them with the receipt. Consignment: 411 K takes supplier-owned stock into own stock, MRKO settles it. Stock transport order: 351 (without delivery) or 641 (with delivery) sends goods to another plant, 101 receives them.',
      },
      {
        id: 'r-pi',
        text: 'Physical inventory',
        hint: 'MI01 creates the count document, MI04 enters the count, MI07 posts the difference: 701 = surplus, 702 = shortage.',
      },
      {
        id: 'r-qm',
        text: 'QM inspection lots',
        hint: 'With an active inspection type, the receipt creates an inspection lot. QA32 lists lots, QA11 records the usage decision, which posts the stock instead of a manual 321.',
      },
      {
        id: 'r-cap',
        text: 'Capacity planning',
        hint: 'CM01 compares capacity load and available capacity of a work center. CM21 is the graphical planning table to dispatch operations.',
      },
      {
        id: 'r-mto',
        text: 'Make-to-order',
        hint: 'Strategy 20 produces for one sales order item, with separate sales order stock. Strategy 40 plans with a forecast that sales orders consume.',
      },
      {
        id: 'r-rem',
        text: 'Repetitive manufacturing',
        hint: 'High volume, same product, no orders per lot: planned quantities per period (MF50) and backflush with MFBF. Costs are collected per product.',
      },
      {
        id: 'r-pi2',
        text: 'Process orders (PP-PI)',
        hint: 'For chemicals, food and pharma. Master recipe (C201) instead of routing, resource instead of work center, process order COR1 instead of CO01.',
      },
      {
        id: 'r-config',
        text: 'Configuration T-codes',
        hint: 'OMS2 material types, OMJJ movement types, OBYC automatic account determination, OPPQ plant parameters for MRP, OPPR MRP groups, OPL8 order type parameters, OMR6 invoice tolerance limits.',
      },
    ],
  },
];

export const LAB_TASKS: LabTask[] = LESSONS.flatMap((l) => l.tasks);
