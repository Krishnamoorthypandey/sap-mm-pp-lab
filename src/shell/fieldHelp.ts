/** F1 texts ("Performance Assistant"): technical name → label, table and plain-English explanation. */
export interface FieldHelp {
  label: string;
  table: string;
  text: string;
}
const h = (label: string, table: string, text: string): FieldHelp => ({ label, table, text });

export const FIELD_HELP: Record<string, FieldHelp> = {
  MATNR: h(
    'Material',
    'MARA',
    'The unique number of a material. In S/4HANA it can have up to 40 characters (18 in ECC). Every purchase, stock movement and production order refers to it.',
  ),
  MAKTX: h(
    'Description',
    'MAKT',
    'Short text of the material, stored per language. It is copied into purchase orders and shown in every report.',
  ),
  MTART: h(
    'Material type',
    'MARA',
    'Groups materials with the same behaviour: ROH raw material, HALB semi-finished, FERT finished, ERSA spare part, HAWA trading goods. It controls the views, the allowed valuation classes and the procurement type.',
  ),
  MBRSH: h(
    'Industry sector',
    'MARA',
    'Controls which screens and fields appear in the material master. M = Mechanical engineering is the usual choice in manufacturing.',
  ),
  MEINS: h(
    'Base unit of measure',
    'MARA',
    'The unit in which stock is managed. Orders in other units are converted to it. It can hardly be changed once stock or documents exist.',
  ),
  MATKL: h(
    'Material group',
    'MARA',
    'Classifies similar materials for reporting and buying, for example metal parts or paints.',
  ),
  REFMAT: h(
    'Copy from material',
    'RMMG1',
    'Reference material. Its field values are proposed for the new material, so you only change what is different.',
  ),
  WERKS: h(
    'Plant',
    'T001W',
    'A location where materials are produced, stored or planned. In this company the plant is also the valuation area: the price is kept per plant.',
  ),
  LGORT: h(
    'Storage location',
    'T001L',
    'A place inside the plant where stock is kept, such as the raw material store. Quantities are managed here, values at plant level.',
  ),
  UMLGO: h(
    'Receiving storage location',
    'MSEG',
    'The storage location that receives the stock in a transfer posting 311.',
  ),
  BUKRS: h(
    'Company code',
    'T001',
    'The legal entity that prepares its own balance sheet. All accounting documents belong to a company code.',
  ),
  EKORG: h(
    'Purchasing organization',
    'T024E',
    'The unit that negotiates prices with suppliers. Info records and purchase orders are created for it.',
  ),
  EKGRP: h(
    'Purchasing group',
    'T024',
    'The buyer or group of buyers responsible for a material. It appears on requisitions and purchase orders.',
  ),
  WEBAZ: h(
    'GR processing time',
    'MARC',
    'Days needed for inspection and put-away after the goods arrive. MRP adds it to the planned delivery time.',
  ),
  DISMM: h(
    'MRP type',
    'MARC',
    'Decides how the material is planned. PD = MRP from requirements, VB = manual reorder point, ND = no planning.',
  ),
  DISPO: h(
    'MRP controller',
    'MARC',
    'The person or team responsible for planning the material. MD04 and MRP lists can be selected by it.',
  ),
  MINBE: h(
    'Reorder point',
    'MARC',
    'For MRP type VB: as soon as stock plus open receipts drops below this quantity, MRP creates a proposal.',
  ),
  DISLS: h(
    'Lot size',
    'MARC',
    'How MRP calculates the order quantity. EX = exact shortage, FX = fixed lot, HB = fill up to the maximum stock.',
  ),
  BSTFE: h(
    'Fixed lot size',
    'MARC',
    'Quantity of each proposal when the lot size is FX. MRP creates as many lots as needed to cover the shortage.',
  ),
  MABST: h(
    'Maximum stock level',
    'MARC',
    'Target quantity for lot size HB. MRP orders enough to fill the stock up to this level.',
  ),
  BESKZ: h(
    'Procurement type',
    'MARC',
    'E = made in-house (planned order), F = bought (purchase requisition), X = both are possible.',
  ),
  SOBSL: h(
    'Special procurement',
    'MARC',
    'Refines the procurement type: 10 consignment, 30 subcontracting, 40 stock transfer from another plant, 50 phantom assembly.',
  ),
  RGEKZ: h(
    'Backflush',
    'MARC',
    'The component is issued automatically with movement 261 when the operation is confirmed. Nobody has to post it in MIGO.',
  ),
  LGPRO: h(
    'Default storage location',
    'MARC',
    'Storage location proposed for goods issues to orders and for goods receipts of this material.',
  ),
  DZEIT: h(
    'In-house production time',
    'MARC',
    'Days needed to produce the material, independent of the lot size. MRP uses it to calculate the start date backwards from the finish date.',
  ),
  PLIFZ: h(
    'Planned delivery time',
    'MARC',
    'Days the supplier needs from the order until delivery. MRP and the default delivery date use it.',
  ),
  EISBE: h(
    'Safety stock',
    'MARC',
    'Buffer quantity that should always stay in stock. MRP subtracts it from the available quantity and raises exception 96 when stock falls below it.',
  ),
  FEVOR: h(
    'Production scheduler',
    'MARC',
    'The person responsible for releasing and monitoring the production orders of this material.',
  ),
  BKLAS: h(
    'Valuation class',
    'MBEW',
    'Links the material to G/L accounts. Together with the transaction key it finds the inventory account (OBYC). It must fit the material type.',
  ),
  VPRSV: h(
    'Price control',
    'MBEW',
    'S = standard price: stock is always valued at a fixed price and differences go to PRD. V = moving average: every receipt changes the price.',
  ),
  STPRS: h(
    'Standard price',
    'MBEW',
    'Fixed valuation price for price control S. Usual for finished and semi-finished products. It is changed by a cost estimate or MR21.',
  ),
  VERPR: h(
    'Moving average price',
    'MBEW',
    'Total stock value divided by total stock quantity. Usual for purchased materials. Issues are valued at the current value.',
  ),
  LBKUM: h(
    'Total stock',
    'MBEW',
    'Total valuated stock of the plant: unrestricted, in quality inspection and blocked together.',
  ),
  SALK3: h('Total value', 'MBEW', 'Value of the total valuated stock in company code currency.'),
  LIFNR: h(
    'Supplier',
    'LFA1',
    'Number of the supplier. In S/4HANA suppliers are created as Business Partners with transaction BP and roles FLVN00 / FLVN01.',
  ),
  PARTNER: h(
    'Business partner',
    'BUT000',
    'The central object for suppliers and customers in S/4HANA. Roles decide in which processes it can be used.',
  ),
  RLTYP: h(
    'BP role',
    'BUT100',
    'FLVN00 holds the company code data for Finance, FLVN01 the purchasing data. A supplier for purchase orders and invoices needs both.',
  ),
  NAME1: h('Name', 'LFA1', 'Name of the supplier as printed on purchase orders.'),
  STRAS: h('Street', 'LFA1', 'Street and house number of the supplier address.'),
  ORT01: h('City', 'LFA1', 'City of the supplier address.'),
  LAND1: h(
    'Country',
    'LFA1',
    'Country key of the address, for example IN for India. It controls tax and address checks.',
  ),
  AKONT: h(
    'Reconciliation account',
    'LFB1',
    'G/L account in the general ledger that collects all postings to suppliers. Here it is 160000.',
  ),
  ZTERM: h(
    'Payment terms',
    'LFB1',
    'When the invoice is due and which cash discount applies. NT30 = net within 30 days.',
  ),
  WEBRE: h(
    'GR-based invoice verification',
    'LFM1',
    'If set, only quantities that were really received can be invoiced. MIRO proposes received minus invoiced quantity.',
  ),
  INFNR: h(
    'Info record',
    'EINA',
    'Connects one supplier with one material and stores price and delivery time. It is the source of the price in the purchase order.',
  ),
  NETPR: h(
    'Net price',
    'EKPO',
    'Price per unit after discounts, without tax. Proposed from the info record.',
  ),
  APLFZ: h(
    'Planned delivery time (info record)',
    'EINE',
    'Delivery time of this supplier in days. It is more precise than the value in the material master.',
  ),
  NORBM: h(
    'Standard quantity',
    'EINE',
    'Quantity that is normally ordered from this supplier. Price scales refer to it.',
  ),
  BANFN: h(
    'Purchase requisition',
    'EBAN',
    'Internal request to buy something. It has no legal effect outside the company until it becomes a purchase order.',
  ),
  BNFPO: h('Item of requisition', 'EBAN', 'Item number inside the requisition: 10, 20, 30 …'),
  ESTKZ: h(
    'Creation indicator',
    'EBAN',
    'Shows where the requisition comes from: R = entered manually, B = created by the MRP run.',
  ),
  KNTTP: h(
    'Account assignment category',
    'EKPO',
    'Empty = the goods go into stock. K = they are consumed at once by a cost center and never appear in stock.',
  ),
  MENGE: h(
    'Quantity',
    'EKPO',
    'Quantity in the unit of measure shown next to it. Pieces (EA) allow no decimals.',
  ),
  LFDAT: h(
    'Delivery date',
    'EBAN',
    'Date on which the goods are needed. Default: today + planned delivery time + GR processing time.',
  ),
  PREIS: h(
    'Valuation price',
    'EBAN',
    'Expected price used to value the requisition, taken from the info record or the material master.',
  ),
  KOSTL: h(
    'Cost center',
    'CSKS',
    'The department that bears the costs. Required for account assignment K and movement type 201.',
  ),
  EBELN: h(
    'Purchase order',
    'EKKO',
    'Number of the purchase order, the legally binding order to a supplier. Standard orders start with 45.',
  ),
  EBELP: h('Item', 'EKPO', 'Item number inside the purchase order: 10, 20, 30 …'),
  BSART: h(
    'Document type',
    'EKKO',
    'NB = standard purchase order. The type controls the number range and the allowed item categories.',
  ),
  BEDAT: h('Document date', 'EKKO', 'Date of the purchase order.'),
  EINDT: h(
    'Delivery date (PO item)',
    'EKET',
    'Date agreed with the supplier for the delivery. MRP uses it as the receipt date.',
  ),
  FRGKE: h(
    'Release status',
    'EKKO',
    'Shows if the order is approved. Blocked orders cannot be received or invoiced. In this company the limit is 50,000 INR.',
  ),
  FRGCO: h(
    'Release code',
    'T16FC',
    'Represents the person or position that approves. Strategy S1 needs the single release code 01.',
  ),
  ACTION: h(
    'Action',
    'GOHEAD',
    'What you want to do in MIGO: A01 goods receipt, A02 return delivery, A03 cancellation, A04 display, A07 goods issue, A08 transfer posting.',
  ),
  REFDOC: h(
    'Reference',
    'GOHEAD',
    'The document that MIGO reads to fill the items: R01 purchase order, R02 material document, R08 order, R10 other (no reference).',
  ),
  BWART: h(
    'Movement type',
    'T156',
    'Three digits that say what happens to the goods: 101 receipt, 201 issue to cost center, 261 issue to order, 311 transfer. It controls the stock change and the accounts.',
  ),
  MBLNR: h(
    'Material document',
    'MATDOC',
    'Proof of a goods movement. It cannot be changed or deleted, only cancelled with a reversal document.',
  ),
  BUDAT: h(
    'Posting date',
    'MATDOC',
    'Date on which the posting is effective in inventory and accounting. The period must be open.',
  ),
  BLDAT: h(
    'Document date / invoice date',
    'RBKP',
    'Date on the original document, for example on the supplier invoice. The due date is calculated from it.',
  ),
  LFSNR: h(
    'Delivery note',
    'MATDOC',
    'Number of the delivery note from the supplier. Helps to find the receipt later.',
  ),
  BKTXT: h('Header text', 'MATDOC', 'Free text for the whole document, up to 25 characters.'),
  INSMK: h(
    'Stock type',
    'MSEG',
    'Where the received quantity goes: unrestricted-use, quality inspection or blocked stock. Only unrestricted stock can be consumed.',
  ),
  ITEMOK: h('Item OK', 'GOITEM', 'Confirms that you checked the item. MIGO posts only items with this tick.'),
  BELNR: h(
    'Accounting document',
    'ACDOCA',
    'Finance document that is created automatically with the goods movement or invoice. Debits and credits are always equal.',
  ),
  RBELN: h(
    'Invoice document',
    'RBKP',
    'Number of the logistics invoice document posted in MIRO. It is different from the accounting document number.',
  ),
  XBLNR: h(
    'Reference',
    'RBKP',
    'Invoice number of the supplier. SAP checks supplier + reference to avoid paying an invoice twice.',
  ),
  RMWWR: h(
    'Gross invoice amount',
    'RBKP',
    'Total on the supplier invoice. Posting is possible only when it equals the sum of the items (balance 0).',
  ),
  WRBTR: h(
    'Amount',
    'RSEG',
    'Invoiced amount of the item. A difference to the PO price goes to price differences (PRD).',
  ),
  ZLSPR: h(
    'Payment block',
    'RBKP',
    'R = blocked by invoice verification because of a variance. Finance cannot pay until it is released (MRBR).',
  ),
  STLAN: h('BOM usage', 'MAST', '1 = production. Other usages exist for engineering, costing or sales.'),
  BMENG: h(
    'Base quantity',
    'STKO',
    'The component quantities of the BOM refer to this quantity of the finished material.',
  ),
  POSNR: h('BOM item', 'STPO', 'Item number of the component: 0010, 0020 …'),
  POSTP: h(
    'Item category',
    'STPO',
    'L = stock item, reserved and issued from stock. N = non-stock item, bought directly for the order.',
  ),
  IDNRK: h('Component', 'STPO', 'Material that is needed to produce the parent material.'),
  ARBPL: h(
    'Work center',
    'CRHD',
    'Machine, line or group of people that does the work. It provides capacity and the cost center for the activity rates.',
  ),
  KTEXT: h('Description (work center)', 'CRTX', 'Short text of the work center.'),
  VERWE: h(
    'Work center category',
    'CRHD',
    'Controls the screens of the work center, for example 0001 machine or 0009 production line.',
  ),
  STEUS: h(
    'Control key',
    'T430',
    'Says how an operation is treated. PP01 = in-house operation with confirmation and costing, PP02 = external processing.',
  ),
  VGWTS: h(
    'Standard value key',
    'CRHD',
    'Defines the meaning of the time fields. SAP1 = setup, machine and labor.',
  ),
  BEGZT: h('Start time', 'KAKO', 'Begin of the working day of the capacity.'),
  ENDZT: h('End time', 'KAKO', 'End of the working day of the capacity.'),
  NGRAD: h(
    'Capacity utilization (%)',
    'KAKO',
    'Share of the working time that is really productive. 85 % of 8 hours are 6.8 hours.',
  ),
  AZNOR: h(
    'Number of individual capacities',
    'KAKO',
    'How many equal machines or people the work center has.',
  ),
  TARIF: h(
    'Activity rate (INR/h)',
    'COST',
    'Price of one hour at the work center, planned in Controlling (KP26). It turns minutes into activity costs.',
  ),
  PLNNR: h('Routing group', 'PLKO', 'Number of the routing. It is assigned to the material in table MAPL.'),
  VORNR: h(
    'Operation',
    'PLPO',
    'Step number in the routing: 0010, 0020 … The gaps allow you to insert steps later.',
  ),
  LTXA1: h('Operation text', 'PLPO', 'What is done in this step.'),
  BMSCH: h(
    'Operation base quantity',
    'PLPO',
    'The machine and labor times refer to this quantity. Setup time does not depend on it.',
  ),
  VGW01: h('Setup time (min)', 'PLPO', 'Time to prepare the work center, once per order.'),
  VGW02: h('Machine time (min)', 'PLPO', 'Machine time for the base quantity.'),
  VGW03: h('Labor time (min)', 'PLPO', 'Labor time for the base quantity.'),
  VERSB: h(
    'Version',
    'PBIM',
    'Version of the demand plan. 00 is the active requirements plan that MRP uses.',
  ),
  BEDAE: h(
    'Requirements type',
    'PBIM',
    'LSF = make-to-stock production (strategy 10). VSF = planning with final assembly (strategy 40).',
  ),
  ENTLI: h('Planning period', 'PBED', 'M = monthly, W = weekly buckets.'),
  PLNMG: h(
    'Planned quantity',
    'PBED',
    'Quantity you expect to sell or need in the period. MRP treats it as a requirement (IndReq).',
  ),
  VERSL: h(
    'Processing key',
    'RM61X',
    'NETCH = plan only materials with changes since the last run. NEUPL = plan everything again.',
  ),
  BANER: h(
    'Create purchase requisitions',
    'RM61X',
    '1 = always requisitions, 2 = requisitions only in the opening period, 3 = planned orders instead.',
  ),
  PLMOD: h(
    'Planning mode',
    'RM61X',
    '1 = adapt existing proposals, 3 = delete all unfirmed proposals and create them again.',
  ),
  TRMPL: h(
    'Scheduling',
    'RM61X',
    '1 = basic dates from the material master, 2 = lead time scheduling with the routing. This lab always uses basic dates.',
  ),
  PLNUM: h(
    'Planned order',
    'PLAF',
    'Proposal of MRP to make or buy a quantity. It becomes a production order (CO40) or a purchase requisition.',
  ),
  AUFNR: h(
    'Order',
    'AUFK',
    'Number of the production order. It collects components, operations, confirmations and costs.',
  ),
  AUART: h(
    'Order type',
    'AUFK',
    'PP01 = standard production order. The type controls number range, costing and settlement.',
  ),
  GAMNG: h(
    'Total quantity',
    'AFKO',
    'Quantity to produce. BOM and routing quantities are calculated from it.',
  ),
  GLTRP: h(
    'Basic finish date',
    'AFKO',
    'Date on which the order must be ready. The start date is calculated backwards from it.',
  ),
  GSTRP: h(
    'Basic start date',
    'AFKO',
    'Finish date minus in-house production time. The components are needed on this date.',
  ),
  STTXT: h(
    'System status',
    'JEST',
    'CRTD created, REL released, PCNF/CNF confirmed, PDLV/DLV delivered, GMPS goods movement posted, MSPT missing parts, TECO technically completed.',
  ),
  WEMNG: h('Delivered quantity', 'AFPO', 'Quantity already received into stock with movement 101.'),
  AUERU: h(
    'Confirmation type',
    'AFRU',
    'Partial = more confirmations follow, Final = the operation is finished, Automatic final = the system sets it when the order quantity is reached.',
  ),
  LMNGA: h('Yield', 'AFRU', 'Good quantity produced in this operation.'),
  XMNGA: h(
    'Scrap',
    'AFRU',
    'Quantity that failed in this operation. It still consumes backflushed components.',
  ),
  ISM01: h(
    'Setup (min)',
    'AFRU',
    'Actual setup time. It is multiplied by the activity rate and charged to the order.',
  ),
  ISM02: h('Machine (min)', 'AFRU', 'Actual machine time.'),
  ISM03: h('Labor (min)', 'AFRU', 'Actual labor time.'),
  EMENG: h('Required quantity', 'STPOX', 'Quantity of the finished material for which the BOM is exploded.'),
  TABNAME: h(
    'Table',
    'DD02L',
    'Name of the database table or view to display, for example EKPO for purchase order items.',
  ),
  MAXROWS: h('Maximum no. of hits', 'SE16N', 'Limits the number of rows that are read.'),
  LISTTYPE: h('List', 'PPIO_ENTRY', 'What COOIS shows: order headers, components or operations.'),
  SELMOD: h(
    'Scope of list',
    'T16LA',
    'Limits the list, for example to purchase orders with open goods receipts.',
  ),
};
