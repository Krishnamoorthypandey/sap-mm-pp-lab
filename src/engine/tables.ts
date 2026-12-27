/** Read-only views on the live data in the shape of the SAP tables (SE16N). */
import { CLIENT, COMPANY, PLANT, PURCH_GROUPS, PURCH_ORG, SLOCS } from './org';
import { lowLevelCodes } from './mrp';
import { orderCosts, orderStatus } from './production';
import { poValue } from './purchasing';
import type { Db } from './types';
import { round2, round3 } from './util';

export type Cell = string | number;
export interface TableDef {
  text: string;
  /** [technical name, label] */
  cols: [string, string][];
  rows: (db: Db) => Cell[][];
}
const cols = (spec: string): [string, string][] =>
  spec.split('|').map((c) => {
    const [name, label] = c.split(':');
    return [name, label ?? name];
  });
const x = (flag: boolean): string => (flag ? 'X' : '');
const matItems = (db: Db): Cell[][] =>
  db.matDocs.flatMap((d) =>
    d.items.map((i) => [
      d.mblnr,
      d.mjahr,
      i.zeile,
      i.bwart,
      i.matnr,
      i.werks,
      i.lgort,
      i.umlgo,
      i.insmk,
      i.shkzg,
      i.menge,
      i.meins,
      i.dmbtr,
      i.lifnr,
      i.ebeln,
      i.ebelp,
      i.aufnr,
      i.kostl,
      i.smbln,
      d.budat,
      d.blart,
    ]),
  );
const opTime = 'VGW01:Setup (min)|VGW02:Machine (min)|VGW03:Labor (min)';

export const TABLES: Record<string, TableDef> = {
  T001: {
    text: 'Company codes',
    cols: cols('MANDT:Client|BUKRS:Company code|BUTXT:Name|ORT01:City|LAND1:Country|WAERS:Currency'),
    rows: () => [[CLIENT, COMPANY.bukrs, COMPANY.butxt, COMPANY.ort01, COMPANY.land1, COMPANY.waers]],
  },
  T001W: {
    text: 'Plants',
    cols: cols('MANDT:Client|WERKS:Plant|NAME1:Name|BWKEY:Valuation area|EKORG:Purch. org.|LAND1:Country'),
    rows: () => [[CLIENT, PLANT.werks, PLANT.name1, PLANT.bwkey, PURCH_ORG.ekorg, 'IN']],
  },
  T001L: {
    text: 'Storage locations',
    cols: cols('MANDT:Client|WERKS:Plant|LGORT:Storage location|LGOBE:Description'),
    rows: () => SLOCS.map((s) => [CLIENT, PLANT.werks, s.lgort, s.lgobe]),
  },
  T024E: {
    text: 'Purchasing organizations',
    cols: cols('MANDT:Client|EKORG:Purch. org.|EKOTX:Description|BUKRS:Company code'),
    rows: () => [[CLIENT, PURCH_ORG.ekorg, PURCH_ORG.ekotx, COMPANY.bukrs]],
  },
  T024: {
    text: 'Purchasing groups',
    cols: cols('MANDT:Client|EKGRP:Purch. group|EKNAM:Description'),
    rows: () => PURCH_GROUPS.map((g) => [CLIENT, g.ekgrp, g.eknam]),
  },
  MARA: {
    text: 'General material data',
    cols: cols(
      'MATNR:Material|ERSDA:Created on|MTART:Material type|MBRSH:Industry|MATKL:Material group|MEINS:Base unit',
    ),
    rows: (db) => db.materials.map((m) => [m.matnr, m.ersda, m.mtart, m.mbrsh, m.matkl, m.meins]),
  },
  MAKT: {
    text: 'Material descriptions',
    cols: cols('MATNR:Material|SPRAS:Language|MAKTX:Description'),
    rows: (db) => db.materials.map((m) => [m.matnr, 'EN', m.maktx]),
  },
  MARC: {
    text: 'Plant data for material',
    cols: cols(
      'MATNR:Material|WERKS:Plant|EKGRP:Purch. group|DISMM:MRP type|DISPO:MRP controller|MINBE:Reorder point|DISLS:Lot size|BSTFE:Fixed lot size|MABST:Max. stock|BESKZ:Procurement type|SOBSL:Special procurement|RGEKZ:Backflush|DZEIT:In-house prod. time|PLIFZ:Planned deliv. time|WEBAZ:GR proc. time|EISBE:Safety stock|LGPRO:Issue stor. location|FEVOR:Prod. scheduler|DISST:Low-level code',
    ),
    rows: (db) => {
      const llc = lowLevelCodes(db);
      return db.materials
        .filter((m) => m.views.some((v) => v !== 'K'))
        .map((m) => [
          m.matnr,
          PLANT.werks,
          m.ekgrp,
          m.dismm,
          m.dispo,
          m.minbe,
          m.disls,
          m.bstfe,
          m.mabst,
          m.beskz,
          m.sobsl,
          m.rgekz ? '1' : '',
          m.dzeit,
          m.plifz,
          m.webaz,
          m.eisbe,
          m.lgpro,
          m.fevor,
          String(llc.get(m.matnr) ?? 0).padStart(3, '0'),
        ]);
    },
  },
  MARD: {
    text: 'Storage location stock (S/4: calculated from MATDOC)',
    cols: cols(
      'MATNR:Material|WERKS:Plant|LGORT:Storage location|LABST:Unrestricted|INSME:In quality insp.|SPEME:Blocked',
    ),
    rows: (db) => db.stock.map((s) => [s.matnr, PLANT.werks, s.lgort, s.labst, s.insme, s.speme]),
  },
  MBEW: {
    text: 'Material valuation',
    cols: cols(
      'MATNR:Material|BWKEY:Valuation area|BKLAS:Valuation class|VPRSV:Price control|STPRS:Standard price|VERPR:Moving price|LBKUM:Total stock|SALK3:Total value',
    ),
    rows: (db) =>
      db.materials
        .filter((m) => m.views.includes('B'))
        .map((m) => [m.matnr, PLANT.bwkey, m.bklas, m.vprsv, m.stprs, m.verpr, m.lbkum, m.salk3]),
  },
  LFA1: {
    text: 'Supplier master (general)',
    cols: cols('LIFNR:Supplier|NAME1:Name|STRAS:Street|ORT01:City|LAND1:Country'),
    rows: (db) => db.suppliers.map((s) => [s.lifnr, s.name, s.street, s.city, s.country]),
  },
  LFB1: {
    text: 'Supplier master (company code)',
    cols: cols('LIFNR:Supplier|BUKRS:Company code|AKONT:Reconciliation acct|ZTERM:Payment terms'),
    rows: (db) =>
      db.suppliers
        .filter((s) => s.roles.includes('FLVN00'))
        .map((s) => [s.lifnr, COMPANY.bukrs, s.akont, s.zterm]),
  },
  LFM1: {
    text: 'Supplier master (purchasing organization)',
    cols: cols('LIFNR:Supplier|EKORG:Purch. org.|WAERS:Currency|ZTERM:Payment terms|WEBRE:GR-based IV'),
    rows: (db) =>
      db.suppliers
        .filter((s) => s.roles.includes('FLVN01'))
        .map((s) => [s.lifnr, PURCH_ORG.ekorg, 'INR', s.zterm, x(s.webre)]),
  },
  EINA: {
    text: 'Purchasing info record: general data',
    cols: cols('INFNR:Info record|MATNR:Material|LIFNR:Supplier'),
    rows: (db) => db.infoRecords.map((r) => [r.infnr, r.matnr, r.lifnr]),
  },
  EINE: {
    text: 'Purchasing info record: purchasing organization data',
    cols: cols(
      'INFNR:Info record|EKORG:Purch. org.|WERKS:Plant|NETPR:Net price|WAERS:Currency|APLFZ:Planned deliv. time|NORBM:Standard qty',
    ),
    rows: (db) => db.infoRecords.map((r) => [r.infnr, r.ekorg, r.werks, r.netpr, 'INR', r.aplfz, r.norbm]),
  },
  EBAN: {
    text: 'Purchase requisition',
    cols: cols(
      'BANFN:Purch. req.|BNFPO:Item|ESTKZ:Creation ind.|KNTTP:Acct assignment|MATNR:Material|MENGE:Quantity|LFDAT:Delivery date|WERKS:Plant|LGORT:Stor. location|EKGRP:Purch. group|PREIS:Valuation price|LIFNR:Desired supplier|STATU:Status|EBELN:Purchase order|EBELP:PO item',
    ),
    rows: (db) =>
      db.prs.flatMap((p) =>
        p.items.map((i) => [
          p.banfn,
          i.bnfpo,
          p.estkz,
          i.knttp,
          i.matnr,
          i.menge,
          i.lfdat,
          i.werks,
          i.lgort,
          i.ekgrp,
          i.preis,
          i.lifnr,
          i.ebeln ? 'B' : 'N',
          i.ebeln,
          i.ebelp,
        ]),
      ),
  },
  EKKO: {
    text: 'Purchase order header',
    cols: cols(
      'EBELN:Purchase order|BUKRS:Company code|BSTYP:Category|BSART:Type|LIFNR:Supplier|EKORG:Purch. org.|EKGRP:Purch. group|BEDAT:PO date|WAERS:Currency|FRGSX:Release strategy|FRGKE:Release ind.|RLWRT:Total value',
    ),
    rows: (db) =>
      db.pos.map((p) => [
        p.ebeln,
        p.bukrs,
        'F',
        p.bsart,
        p.lifnr,
        p.ekorg,
        p.ekgrp,
        p.bedat,
        'INR',
        p.frgke ? 'S1' : '',
        p.frgke,
        poValue(p),
      ]),
  },
  EKPO: {
    text: 'Purchase order item',
    cols: cols(
      'EBELN:Purchase order|EBELP:Item|KNTTP:Acct assignment|MATNR:Material|TXZ01:Short text|MENGE:Quantity|MEINS:Unit|NETPR:Net price|NETWR:Net value|WERKS:Plant|LGORT:Stor. location|WEBRE:GR-based IV|ELIKZ:Delivery completed|BANFN:Purch. req.|BNFPO:Req. item',
    ),
    rows: (db) =>
      db.pos.flatMap((p) =>
        p.items.map((i) => [
          p.ebeln,
          i.ebelp,
          i.knttp,
          i.matnr,
          i.txz01,
          i.menge,
          i.meins,
          i.netpr,
          round2(i.menge * i.netpr),
          i.werks,
          i.lgort,
          x(i.webre),
          x(i.wemng >= i.menge),
          i.banfn,
          i.bnfpo,
        ]),
      ),
  },
  EKET: {
    text: 'Purchase order schedule lines',
    cols: cols(
      'EBELN:Purchase order|EBELP:Item|ETENR:Schedule line|EINDT:Delivery date|MENGE:Scheduled qty|WEMNG:Delivered qty',
    ),
    rows: (db) =>
      db.pos.flatMap((p) => p.items.map((i) => [p.ebeln, i.ebelp, '0001', i.eindt, i.menge, i.wemng])),
  },
  EKBE: {
    text: 'Purchase order history',
    cols: cols(
      'EBELN:Purchase order|EBELP:Item|VGABE:Transaction (1=GR 2=IR)|BELNR:Document|BUZEI:Doc. item|BWART:Movement type|BUDAT:Posting date|MENGE:Quantity|DMBTR:Amount LC|AREWR:Clearing value|SHKZG:Debit/credit',
    ),
    rows: (db) =>
      db.pos.flatMap((p) =>
        p.items.flatMap((i) =>
          i.history.map((h) => [
            p.ebeln,
            i.ebelp,
            h.vgabe,
            h.belnr,
            h.buzei,
            h.bwart,
            h.budat,
            Math.abs(h.menge),
            Math.abs(h.dmbtr),
            Math.abs(h.arewr),
            h.menge >= 0 ? 'S' : 'H',
          ]),
        ),
      ),
  },
  MATDOC: {
    text: 'Material documents (S/4HANA single table)',
    cols: cols(
      'MBLNR:Material doc.|MJAHR:Year|ZEILE:Item|BWART:Movement type|MATNR:Material|WERKS:Plant|LGORT:Stor. location|UMLGO:Receiving SLoc|INSMK:Stock type|SHKZG:Debit/credit|MENGE:Quantity|MEINS:Unit|DMBTR:Amount LC|LIFNR:Supplier|EBELN:Purchase order|EBELP:PO item|AUFNR:Order|KOSTL:Cost center|SMBLN:Reference doc.|BUDAT:Posting date|BLART:Doc. type',
    ),
    rows: matItems,
  },
  MSEG: {
    text: 'Material document items (compatibility view on MATDOC)',
    cols: cols(
      'MBLNR:Material doc.|MJAHR:Year|ZEILE:Item|BWART:Movement type|MATNR:Material|WERKS:Plant|LGORT:Stor. location|MENGE:Quantity|MEINS:Unit|DMBTR:Amount LC',
    ),
    rows: (db) => matItems(db).map((r) => [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[10], r[11], r[12]]),
  },
  RBKP: {
    text: 'Invoice document header',
    cols: cols(
      'BELNR:Invoice doc.|GJAHR:Year|LIFNR:Supplier|XBLNR:Reference|BLDAT:Invoice date|BUDAT:Posting date|RMWWR:Gross amount|WAERS:Currency|ZLSPR:Payment block',
    ),
    rows: (db) =>
      db.invoices.map((i) => [i.belnr, i.gjahr, i.lifnr, i.xblnr, i.bldat, i.budat, i.rmwwr, 'INR', i.zlspr]),
  },
  RSEG: {
    text: 'Invoice document items',
    cols: cols(
      'BELNR:Invoice doc.|GJAHR:Year|BUZEI:Item|EBELN:Purchase order|EBELP:PO item|MATNR:Material|MENGE:Quantity|WRBTR:Amount',
    ),
    rows: (db) =>
      db.invoices.flatMap((i) =>
        i.items.map((it, n) => [
          i.belnr,
          i.gjahr,
          String(n + 1).padStart(6, '0'),
          it.ebeln,
          it.ebelp,
          it.matnr,
          it.menge,
          it.wrbtr,
        ]),
      ),
  },
  ACDOCA: {
    text: 'Universal journal entry line items',
    cols: cols(
      'RLDNR:Ledger|RBUKRS:Company code|GJAHR:Year|BELNR:Document|DOCLN:Line|BLART:Doc. type|BSCHL:Posting key|RACCT:G/L account|KTOSL:Transaction key|DRCRK:Debit/credit|HSL:Amount LC|MATNR:Material|RCNTR:Cost center|AUFNR:Order|LIFNR:Supplier|ZUONR:Assignment|AWREF:Source document|BUDAT:Posting date',
    ),
    rows: (db) =>
      db.accDocs.flatMap((d) =>
        d.lines.map((l) => [
          '0L',
          COMPANY.bukrs,
          d.gjahr,
          d.belnr,
          l.buzei,
          d.blart,
          l.bschl,
          l.hkont,
          l.ktosl.split('-')[0],
          l.shkzg,
          l.shkzg === 'S' ? l.dmbtr : -l.dmbtr,
          l.matnr,
          l.kostl,
          l.aufnr,
          l.lifnr,
          l.zuonr,
          d.awkey,
          d.budat,
        ]),
      ),
  },
  MAST: {
    text: 'Material to BOM link',
    cols: cols('MATNR:Material|WERKS:Plant|STLAN:BOM usage|STLNR:BOM|STLAL:Alternative'),
    rows: (db) => db.boms.map((b) => [b.matnr, b.werks, b.stlan, b.stlnr, '01']),
  },
  STKO: {
    text: 'BOM header',
    cols: cols(
      'STLTY:Category|STLNR:BOM|STLAL:Alternative|DATUV:Valid from|BMENG:Base quantity|STLST:Status',
    ),
    rows: (db) => db.boms.map((b) => ['M', b.stlnr, '01', b.datuv, b.bmeng, '01']),
  },
  STPO: {
    text: 'BOM item',
    cols: cols(
      'STLTY:Category|STLNR:BOM|POSNR:Item|POSTP:Item category|IDNRK:Component|MENGE:Quantity|MEINS:Unit',
    ),
    rows: (db) =>
      db.boms.flatMap((b) => b.items.map((i) => ['M', b.stlnr, i.posnr, i.postp, i.idnrk, i.menge, i.meins])),
  },
  CRHD: {
    text: 'Work center header',
    cols: cols(
      'ARBPL:Work center|WERKS:Plant|VERWE:Category|KTEXT:Description|VGWTS:Standard value key|STEUS:Control key|KOSTL:Cost center',
    ),
    rows: (db) => db.workCenters.map((w) => [w.arbpl, w.werks, w.verwe, w.ktext, w.vgwts, w.steus, w.kostl]),
  },
  PLKO: {
    text: 'Routing header',
    cols: cols(
      'PLNTY:Task list type|PLNNR:Group|PLNAL:Group counter|DATUV:Valid from|WERKS:Plant|VERWE:Usage|STATU:Status',
    ),
    rows: (db) => db.routings.map((r) => ['N', r.plnnr, r.plnal, r.datuv, r.werks, '1', '4']),
  },
  MAPL: {
    text: 'Assignment of routings to materials',
    cols: cols('MATNR:Material|WERKS:Plant|PLNTY:Task list type|PLNNR:Group|PLNAL:Group counter'),
    rows: (db) => db.routings.map((r) => [r.matnr, r.werks, 'N', r.plnnr, r.plnal]),
  },
  PLPO: {
    text: 'Routing operations',
    cols: cols(
      `PLNTY:Task list type|PLNNR:Group|VORNR:Operation|ARBPL:Work center|STEUS:Control key|LTXA1:Description|BMSCH:Base quantity|${opTime}`,
    ),
    rows: (db) =>
      db.routings.flatMap((r) =>
        r.ops.map((o) => [
          'N',
          r.plnnr,
          o.vornr,
          o.arbpl,
          o.steus,
          o.ltxa1,
          o.bmsch,
          o.vgw01,
          o.vgw02,
          o.vgw03,
        ]),
      ),
  },
  PBED: {
    text: 'Planned independent requirements data',
    cols: cols(
      'MATNR:Material|WERKS:Plant|VERSB:Version|BEDAE:Requirements type|ENTLI:Period|PDATU:Date|PLNMG:Planned qty',
    ),
    rows: (db) =>
      db.pirs.flatMap((p) =>
        p.entries.map((e) => [p.matnr, p.werks, p.versb, p.bedae, p.period, e.date, e.qty]),
      ),
  },
  PLAF: {
    text: 'Planned orders',
    cols: cols(
      'PLNUM:Planned order|MATNR:Material|PLWRK:Plant|PAART:Order type|BESKZ:Procurement type|GSMNG:Quantity|PSTTR:Start|PEDTR:Finish|AUFFX:Firmed',
    ),
    rows: (db) =>
      db.plannedOrders.map((p) => [
        p.plnum,
        p.matnr,
        PLANT.werks,
        p.paart,
        p.beskz,
        p.gsmng,
        p.psttr,
        p.pedtr,
        x(p.firm),
      ]),
  },
  AUFK: {
    text: 'Order master data',
    cols: cols(
      'AUFNR:Order|AUART:Order type|AUTYP:Category|ERDAT:Created on|WERKS:Plant|KTEXT:Description|STATUS:System status',
    ),
    rows: (db) =>
      db.prodOrders.map((o) => [o.aufnr, o.auart, '10', o.erdat, o.werks, o.matnr, orderStatus(o)]),
  },
  AFKO: {
    text: 'Order header: PP',
    cols: cols(
      'AUFNR:Order|PLNBEZ:Material|GAMNG:Total quantity|GMEIN:Unit|GSTRP:Basic start|GLTRP:Basic finish|PLANCOST:Planned costs|ACTCOST:Actual costs',
    ),
    rows: (db) =>
      db.prodOrders.map((o) => {
        const c = orderCosts(db, o);
        return [o.aufnr, o.matnr, o.gamng, o.gmein, o.gstrp, o.gltrp, c.plan, c.actual];
      }),
  },
  AFPO: {
    text: 'Order item',
    cols: cols(
      'AUFNR:Order|POSNR:Item|MATNR:Material|PSMNG:Order quantity|WEMNG:Delivered qty|LGORT:Stor. location|PLNUM:Planned order|ELIKZ:Delivery completed',
    ),
    rows: (db) =>
      db.prodOrders.map((o) => [
        o.aufnr,
        '0001',
        o.matnr,
        o.gamng,
        o.wemng,
        o.lgort,
        o.plnum,
        x(o.wemng >= o.gamng),
      ]),
  },
  AFVC: {
    text: 'Order operations',
    cols: cols(
      `AUFNR:Order|VORNR:Operation|ARBPL:Work center|STEUS:Control key|LTXA1:Description|BMSCH:Base quantity|${opTime}|LMNGA:Confirmed yield`,
    ),
    rows: (db) =>
      db.prodOrders.flatMap((o) =>
        o.ops.map((p) => [
          o.aufnr,
          p.vornr,
          p.arbpl,
          p.steus,
          p.ltxa1,
          p.bmsch,
          p.vgw01,
          p.vgw02,
          p.vgw03,
          p.lmnga,
        ]),
      ),
  },
  RESB: {
    text: 'Reservations / order components',
    cols: cols(
      'AUFNR:Order|RSPOS:Item|MATNR:Material|WERKS:Plant|LGORT:Stor. location|BDMNG:Required qty|ENMNG:Withdrawn qty|OPEN:Open qty|MEINS:Unit|BDTER:Requirement date|RGEKZ:Backflush|KZEAR:Final issue',
    ),
    rows: (db) =>
      db.prodOrders.flatMap((o) =>
        o.comps.map((c) => [
          o.aufnr,
          c.rspos,
          c.matnr,
          o.werks,
          c.lgort,
          c.bdmng,
          c.enmng,
          Math.max(0, round3(c.bdmng - c.enmng)),
          c.meins,
          o.gstrp,
          x(c.rgekz),
          x(c.enmng >= c.bdmng),
        ]),
      ),
  },
  AFRU: {
    text: 'Order confirmations',
    cols: cols(
      'RUECK:Confirmation|AUFNR:Order|VORNR:Operation|BUDAT:Posting date|LMNGA:Yield|XMNGA:Scrap|ISM01:Setup (min)|ISM02:Machine (min)|ISM03:Labor (min)|AUERU:Final confirmation',
    ),
    rows: (db) =>
      db.confirmations.map((c) => [
        c.rueck,
        c.aufnr,
        c.vornr,
        c.budat,
        c.lmnga,
        c.xmnga,
        c.ism01,
        c.ism02,
        c.ism03,
        x(c.final),
      ]),
  },
  AFFW: {
    text: 'Goods movements with errors from confirmations (COGI)',
    cols: cols(
      'AUFNR:Order|VORNR:Operation|RUECK:Confirmation|MATNR:Material|LGORT:Stor. location|BWART:Movement type|ERFMG:Quantity|ERFME:Unit|ERROR:Error text',
    ),
    rows: (db) =>
      db.cogi.map((c) => [c.aufnr, c.vornr, c.rueck, c.matnr, c.lgort, c.bwart, c.menge, c.meins, c.error]),
  },
};
