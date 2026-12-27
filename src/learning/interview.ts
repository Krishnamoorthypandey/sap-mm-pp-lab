export interface Question {
  q: string;
  a: string;
}
/** Model answers of about 60–90 seconds when spoken. */
export const INTERVIEW: Record<string, Question[]> = {
  MM: [
    {
      q: 'Explain the procure-to-pay cycle with T-codes.',
      a: 'It starts with a need. The requisition is created manually in ME51N or by the MRP run. The buyer converts it into a purchase order in ME21N; price and delivery time come from the info record. If the value is above the limit, the order goes through the release strategy and is approved in ME29N. When the goods arrive, the warehouse posts the goods receipt in MIGO with movement type 101. This creates a material document and an accounting document: debit inventory, credit GR/IR clearing. The supplier invoice is entered in MIRO with reference to the purchase order. The system does the three-way match of order, receipt and invoice, then debits GR/IR and credits the supplier. If the variance is above the tolerance, the invoice is blocked and released later in MRBR. Finally Finance pays with the payment run F110. I can follow the whole chain in the purchase order history in ME23N.',
    },
    {
      q: 'What are the organisational levels in MM?',
      a: 'The top level is the client. Below it is the company code, the legal entity with its own balance sheet. A plant belongs to exactly one company code; it is where we produce, store and plan. Storage locations divide the stock of a plant physically. On the buying side there is the purchasing organization, which negotiates conditions with suppliers and can work for one plant, one company code or the whole group. The purchasing group is the individual buyer or team. For valuation we need the valuation area, normally the plant, because the material price is kept there. In practice: quantities are managed at storage location level, values at plant level. In tables I find them in T001, T001W, T001L, T024E and T024.',
    },
    {
      q: 'Which views of the material master matter most, and why?',
      a: 'Basic data holds the description, base unit and material group. Purchasing holds the purchasing group and the goods receipt processing time. MRP 1 controls how we plan: MRP type, MRP controller, lot size and reorder point. MRP 2 controls how we procure: procurement type E or F, in-house production time or planned delivery time, safety stock and backflush. Work scheduling is needed for materials we produce. Accounting 1 is critical, because the valuation class decides the inventory account, and price control decides whether the material is valued at standard price or moving average. When a process fails, I check MRP and Accounting first. If a view is missing, for example Accounting, the goods receipt is not possible, and I extend the material with MM01.',
    },
    {
      q: 'What is the difference between standard price and moving average price?',
      a: 'With price control S, the stock is always valued at a fixed standard price. If we receive goods at another price, the difference goes to a price difference account with transaction key PRD. This is typical for finished and semi-finished products, because production performance can be measured against a stable value. With price control V, every goods receipt at a new price changes the moving average: total value divided by total quantity. This is typical for raw materials and trading goods, because the value follows the market. Example: 120 pieces at 180 and a receipt of 80 at 230 give 40,000 for 200 pieces, so the new average is 200. Goods issues use the current average and do not change it. The data is in table MBEW: STPRS, VERPR and VPRSV.',
    },
    {
      q: 'Which accounting entries are created at goods receipt and invoice receipt?',
      a: 'At the goods receipt with 101 the system debits the inventory account, transaction key BSX, and credits the GR/IR clearing account, key WRX, at purchase order price. If the material has a standard price, the difference is posted to price differences, key PRD. At the invoice receipt in MIRO the system debits GR/IR and credits the supplier through the reconciliation account. So the GR/IR account is zero when the received and the invoiced quantity match. An open balance means goods received but not invoiced, or invoiced but not received. The accounts are found automatically: the valuation class of the material and the transaction key lead to the G/L account in OBYC. For a purchase order with account assignment K, the goods receipt debits the cost center consumption account instead of inventory.',
    },
    {
      q: 'Which movement types do you know? What do they do?',
      a: '101 is the goods receipt for a purchase order or a production order, and 102 reverses it. 122 is the return delivery to the supplier. 201 issues goods to a cost center, 261 issues components to a production order. 301 transfers between plants, 311 between storage locations of a plant. 321 moves stock from quality inspection to unrestricted. 344 blocks stock and 343 takes it back. 551 is scrapping. 561 loads the opening balance at go-live. 701 and 702 post inventory differences. The rule for reversals is the number plus one. A movement type controls the stock type, the required fields, the update of quantities and values, and the account determination. I post them in MIGO. Transfers within the plant, like 311 or 321, create a material document but no accounting document, because the value of the plant does not change.',
    },
    {
      q: 'What is an info record and what is it used for?',
      a: 'The purchasing info record connects one supplier with one material, per purchasing organization and, if needed, per plant. I create it with ME11 and display it with ME13. It holds the net price, the planned delivery time, the standard quantity, tolerances and texts. When I create a purchase order, the system proposes price and delivery time from it, so buyers do not type prices again and again. It also shows the price history. There are categories: standard, subcontracting, consignment and pipeline. The general data is in table EINA and the organisational data in EINE. MRP can find the supplier through a source list or, in S/4HANA, also directly through the info record when it is marked for automatic sourcing.',
    },
    {
      q: 'How does the release strategy for purchase orders work?',
      a: 'The release strategy is an approval process. In customizing we define characteristics such as total value, purchasing group and plant, and group them in a class. The combination of the values finds the strategy, for example S1. A strategy contains one or more release codes, and each code stands for an approver. The release indicator says what is allowed: a blocked order cannot be printed or received. The approver releases it in ME29N, or ME28 for many orders. If the value of a released order is increased, the release is reset and the approval starts again. When a user reports that the goods receipt is not possible, I open ME23N, look at the release tab, and see which code is missing. In S/4HANA there is also the flexible workflow with a Fiori app as an alternative.',
    },
    {
      q: 'How do you handle an invoice that is blocked for payment?',
      a: 'An invoice is blocked automatically when a variance is above the tolerance limits from OMR6. Typical reasons are the price, the quantity or the date. The document is posted, but it has payment block R, so F110 does not pay it. I display it in MIR4 and compare it with the purchase order history in ME23N. For a price variance the buyer decides: if the new price is right, we correct the purchase order or accept the invoice; if it is wrong, the supplier sends a credit note. For a quantity variance I check whether a goods receipt is missing and ask the warehouse. When the reason is solved, I release the invoice in MRBR. The block can also disappear automatically there, for example when the missing goods receipt has been posted. Every day a blocked invoice waits, we may lose cash discount.',
    },
    {
      q: 'What are stock types, and how does quality inspection stock work?',
      a: 'The three main stock types are unrestricted-use, quality inspection and blocked stock. All three belong to us and are part of the valuated stock, but only unrestricted stock can be issued or sold. At the goods receipt I can choose the stock type, or it comes from the material master or from an inspection setup in QM. Goods in quality inspection count as available for MRP, because we expect them to pass. After the check I move them to unrestricted with movement type 321, or to blocked with 350. If QM is active, the usage decision in QA11 does this posting. Besides these there is special stock such as consignment, which belongs to the supplier, or sales order stock. I see everything in MMBE per plant and storage location, and in MB52 as a list with values.',
    },
  ],
  PP: [
    {
      q: 'Explain the plan-to-produce cycle with T-codes.',
      a: 'Planning starts with demand: sales orders, or planned independent requirements in MD61. The MRP run, MD01N or MD02, compares demand with stock and expected receipts. It creates planned orders for in-house materials and purchase requisitions for purchased parts. The planner checks the result in MD04 and converts planned orders into production orders with CO40 or directly from MD04. CO02 releases the order, and the availability check shows missing parts. Components are issued in MIGO with 261, or automatically by backflush. The shop floor confirms each operation in CO11N with yield, scrap and times. The finished goods are received with 101. After that the order is set to TECO, so it is no longer relevant for MRP. At month end Controlling calculates the variance and settles the order with KO88 or CO88.',
    },
    {
      q: 'Which master data does production planning need?',
      a: 'Four objects. First the material master with the MRP and work scheduling views. Second the bill of material, CS01, which lists the components and quantities. Third the work center, CR01, which stands for a machine, line or group of people and carries capacity, standard value key and cost center. Fourth the routing, CA01, with the operations, work centers, control keys and times. In S/4HANA the production version is mandatory: it links one BOM alternative and one routing and is valid for a lot size range and period. Without it, MRP and the order do not find the BOM. When a planned order has no components, I check the production version and the validity dates first. The main tables are MARC, MAST and STPO, CRHD, MAPL and PLPO, and MKAL for the production version.',
    },
    {
      q: 'How does MRP calculate net requirements?',
      a: 'MRP works material by material in the order of the low-level code, so a component is planned only after all its parents. For each material it takes the plant stock, unrestricted plus quality inspection, and subtracts the safety stock. Then it goes through the receipts and requirements by date: demand, dependent requirements and reservations reduce the available quantity; purchase orders, production orders and firm proposals increase it. When the available quantity becomes negative, there is a shortage. The lot size decides the proposal quantity: exact with EX, fixed lots with FX, or up to the maximum with HB. The procurement type decides the proposal: planned order for E, purchase requisition for F. The start date is calculated backwards with the in-house production time or the delivery time plus goods receipt time. The BOM explosion of the planned order creates the requirements for the next level.',
    },
    {
      q: 'How do you read MD04?',
      a: 'MD04 is the current stock/requirements list. I read it from top to bottom. The first line is the plant stock. Then come receipts and requirements by date, and the last column shows the available quantity after each line. A negative value means a shortage on that date. I look at the MRP element: IndReq is forecast, DepReq comes from a planned order, OrdRes from a production order, PlOrd. is a planned order, PurRqs a requisition and POitem a purchase order. Then I check the exception messages. For example 10 means bring the receipt forward, 15 postpone, 20 cancel, 07 means that the finish date is in the past. From here I can convert a planned order or call the order directly. MD04 is always up to date; MD05 shows the frozen result of the last MRP run, so comparing both explains changes.',
    },
    {
      q: 'What is the difference between MRP types PD and VB?',
      a: 'PD is material requirements planning. The system plans from real demand: forecast, sales orders and dependent requirements from the BOM. It is right for expensive or irregular materials and for everything in the product structure. VB is manual reorder point planning, a consumption-based method. MRP looks only at the stock plus open receipts: if they fall below the reorder point from the material master, it creates a proposal. The reorder point should cover the consumption during the replenishment lead time plus safety stock. It is simple and good for cheap materials with regular consumption, such as screws or consumables. VM calculates the reorder point automatically from the consumption, and ND means that the material is not planned at all. A wrong MRP type is a common reason for “MRP did not order my material”.',
    },
    {
      q: 'Explain the lot sizes EX, FX and HB.',
      a: 'The lot-sizing procedure in the MRP 1 view decides how much MRP proposes. EX, lot-for-lot, covers exactly the shortage. It keeps the stock low, but it creates many small orders. FX uses a fixed lot size, for example a pallet of 100. If 160 are missing, MRP creates two lots of 100. HB replenishes up to the maximum stock level, which is often used together with reorder point planning, for example for tanks or bins. In addition there are period lot sizes such as WB for weekly and MB for monthly, which combine all requirements of the period into one order. Minimum, maximum and rounding values fine-tune the result. When I choose, I compare ordering or setup costs with inventory costs and look at how the supplier packs the material.',
    },
    {
      q: 'What is the difference between a planned order and a production order?',
      a: 'A planned order is only a proposal from MRP. It has quantity, dates and components, but no goods movements, no confirmations and no costs can be posted to it. MRP can change or delete it in the next run unless it is firmed. The production order is binding for the shop floor. It is created in CO01 or by converting the planned order in CO40. It copies the components from the BOM and the operations from the routing, reserves the material, calculates planned costs and collects actual costs. MRP does not change it; it only sends exception messages. The planned order is in table PLAF, the production order in AUFK, AFKO and AFPO. After the conversion the planned order disappears, and its dependent requirements become order reservations in RESB.',
    },
    {
      q: 'Describe the life cycle and status of a production order.',
      a: 'After creation the status is CRTD, and PRC if the planned costs are calculated. No postings are possible yet. Release sets REL: now papers can be printed, components issued and operations confirmed. If the availability check finds a shortage, the status is MSPT, missing parts. After the first goods movement I see GMPS, after partial confirmation PCNF and after the last one CNF. Partial delivery gives PDLV, full delivery DLV. TECO is technical completion: the order is no longer relevant for MRP, open reservations are deleted, but costs can still be posted. After settlement CLSD closes it completely. The status tells me what is possible: for example, if a confirmation is refused, I first check whether the order is only CRTD or already TECO. In COOIS I select orders by status, for example all orders DLV without TECO.',
    },
    {
      q: 'What is backflushing, and what are its risks?',
      a: 'With backflushing, components are not issued manually. The system posts movement 261 automatically when an operation is confirmed, based on the confirmed yield plus scrap and the BOM quantity. The indicator is set in the material master in MRP 2, in the work center or in the routing. It saves work for cheap or bulk materials such as paint, screws or glue. The risk is accuracy: if the BOM quantity or the reported quantity is wrong, the stock is wrong. If the stock in the issue location is too low, the movement fails. The confirmation is saved, but the movement goes to COGI as an error. Therefore COGI must be processed every day, BOMs must be correct, and cycle counting should cover these materials. For expensive or serial-numbered parts I prefer a manual issue.',
    },
    {
      q: 'How are the costs of a production order calculated?',
      a: 'Planned costs come from the BOM and the routing: component quantity times price, plus setup, machine and labor time times the activity rate of the cost center. Actual costs are collected during production. Each goods issue 261 charges the order with the material value, and each confirmation charges the activities. The goods receipt 101 credits the order with the standard price of the finished product. What remains is the variance. Reasons can be higher consumption, more time, scrap or another price. At period end, work in process is calculated for unfinished orders and variances for delivered orders, and then the order is settled, usually to a price difference account. I see planned and actual costs in CO03 under Goto, Costs, Analysis.',
    },
  ],
  Integration: [
    {
      q: 'What changed in S/4HANA for MM and PP?',
      a: 'The main change is the simplified data model on HANA. Suppliers and customers are maintained as business partners with BP; XK01 and MK01 are gone. Material documents are stored in one table, MATDOC, instead of MKPF and MSEG, and stock is calculated from it, so aggregate tables are no longer updated. The old MB transactions such as MB1A or MB1C are replaced by MIGO. Finance uses the universal journal ACDOCA, which combines FI, CO and the material ledger; the material ledger is mandatory. The material number can have 40 characters instead of 18. In planning, MRP Live, MD01N, runs directly in the database and is much faster. Production versions are mandatory for finding BOM and routing. On top there are Fiori apps, such as Monitor Material Coverage for the MRP controller.',
    },
    {
      q: 'How are MM and PP integrated?',
      a: 'They share the material master, the stock and the MRP run. PP plans the demand; MRP creates planned orders for in-house parts and purchase requisitions for bought parts, and purchasing turns these into purchase orders in MM. The delivery dates of the purchase orders are receipts in MD04, so a late supplier is visible to the planner as a shortage. When material arrives, the goods receipt in MM makes the production order feasible. Production takes components from inventory with 261 and gives back finished goods with 101; both are inventory management movements. Each movement also posts to Finance and to the order costs. So a wrong lead time in MM creates missing parts in PP, and a wrong BOM in PP creates wrong stock in MM. This is why both teams need clean master data and a daily look at exceptions.',
    },
    {
      q: 'What is COGI and how do you solve errors there?',
      a: 'COGI is the list of automatic goods movements that failed, mostly from backflushing in confirmations. The usual message is a deficit of stock in the storage location. Other reasons are a closed posting period, a blocked material, a missing storage location or a batch that is not determined. I open COGI for my plant and sort by material. For a deficit I check MMBE: maybe the stock is in another location, then I transfer it with 311 or correct the storage location in the entry. Maybe a goods receipt was not posted yet, then the warehouse has to do it. After the cause is fixed, I repost the entry. I do not simply delete it, because then the consumption is missing in stock and in the order costs. COGI should be empty before the month-end closing and before orders are set to TECO.',
    },
    {
      q: 'MRP did not create a proposal for a material. What do you check?',
      a: 'I start in MD04 and look at the available quantity. If there is no shortage, MRP is right. If there is one, I check the material master: is the MRP type ND, are the MRP views maintained for this plant, is there a plant-specific material status that blocks procurement? Then the demand: is the planned independent requirement active, in version 00, and in the future? Next the run itself: with net change planning only materials with a planning file entry are planned, I can see it in MD21; and was the plant included in the job? If the component gets no dependent requirements, I check the BOM, its validity date and usage, and the production version. For reorder point materials I compare stock plus receipts with the reorder point. After fixing the cause I run MD02 for the material and check the result.',
    },
    {
      q: 'What is automatic account determination?',
      a: 'When a goods movement or invoice is posted, nobody types a G/L account; the system finds it. The valuation class from the Accounting view of the material, the valuation grouping code of the plant and the transaction key of the business event lead to the account in OBYC. BSX is the inventory account, WRX the GR/IR clearing, PRD price differences, and GBB the offsetting entry for inventory postings. GBB is split by account modifiers: VBR for consumption, AUF for receipts from orders, BSA for the initial entry, VNG for scrapping. The movement type delivers the key and the modifier. If a posting stops with the message that the account determination for a key is not possible, I check the valuation class of the material first, then the entry in OBYC together with the Finance team.',
    },
    {
      q: 'How do you correct a wrong goods receipt?',
      a: 'A material document cannot be changed or deleted, so I reverse it. In MIGO I choose A03, cancellation, with reference to the material document. The system posts 102 with the same quantities and values and updates the purchase order history. If the goods are really sent back to the supplier, I use a return delivery with movement type 122 and a reason, because then the reason is documented and a return note can be printed. There are limits: the stock must still be there in the same stock type, and if the invoice has already been posted, it has to be cancelled first with MR8M or corrected with a credit memo. The posting period must be open. After the correction I check the purchase order history in ME23N and the stock in MMBE, and then I post the correct receipt.',
    },
    {
      q: 'Tell me about the most important tables in MM and PP.',
      a: 'For materials: MARA general data, MAKT description, MARC plant data with the MRP fields, MARD storage location, MBEW valuation. For purchasing: EBAN requisition, EKKO order header, EKPO items, EKET schedule lines, EKBE history. For inventory in S/4HANA: MATDOC; MSEG still works as a compatibility view. For invoices: RBKP and RSEG. For finance: ACDOCA. In PP: MAST links the material to the BOM, STKO and STPO are header and items; CRHD is the work center; MAPL, PLKO and PLPO the routing; PLAF the planned order; AUFK and AFKO the order header, AFPO the item, AFVC the operations, RESB the reservations and AFRU the confirmations. I use SE16N when a standard report does not show the field, for example to compare the withdrawn quantity ENMNG with the required quantity BDMNG in RESB.',
    },
    {
      q: 'You start in a new plant. How do you find out where the problems are?',
      a: 'I look at the exceptions first, because they show where the process does not run by itself. In MD04 or MD06 I check how many exception messages each MRP controller has, especially finish dates in the past. In COGI I see how old the failed movements are. In ME2N I list purchase orders with overdue deliveries, and in COOIS old orders that are released or delivered but not TECO. In MB52 I look for stock in quality inspection or blocked that nobody works on, and in MRBR for blocked invoices. Then I pick one example of each and follow it back to the cause. Usually it is master data: lead times, lot sizes, BOM quantities or missing views. I talk to the planner, the buyer and the warehouse, agree on one fix per week, and measure the numbers again.',
    },
  ],
};
