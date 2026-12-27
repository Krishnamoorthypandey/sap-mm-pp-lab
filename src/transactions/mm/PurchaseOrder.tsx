import { CheckBox } from '@ui5/webcomponents-react';
import { useState } from 'react';
import {
  cancelRelease,
  changePo,
  createPo,
  defaultDelivery,
  findInfoRecord,
  findPo,
  fmtDate,
  openPrItems,
  poValue,
  PURCH_GROUPS,
  releasePo,
  releaseText,
  today,
  type Db,
  type OpenPrItem,
  type PurchaseOrder,
} from '../../engine';
import {
  Badge,
  cols,
  DataTable,
  Fld,
  Group,
  Groups,
  Link,
  money,
  num,
  qty,
  str,
  Tabs,
  type Row,
} from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame, type TxAction } from '../../shell/TxFrame';
import { dryRun, message, run, track, useDb } from '../../store/store';
import { matText, matUnit, supplierText, useOnOpen } from '../common';
import type { ScreenProps } from '../types';
import { Estkz, KNTTP } from './Requisition';

const ROW: Row = {
  knttp: '',
  matnr: '',
  menge: '',
  netpr: '',
  eindt: '',
  lgort: '',
  kostl: '',
  banfn: '',
  bnfpo: '',
  werks: '1000',
};
const price = (db: Db, matnr: string, lifnr: string): string =>
  str(findInfoRecord(db, matnr, lifnr)?.netpr ?? 0);
const fromPr = (db: Db, i: OpenPrItem, lifnr: string): Row => ({
  ...ROW,
  knttp: i.knttp,
  matnr: i.matnr,
  menge: str(i.menge),
  netpr: price(db, i.matnr, lifnr),
  eindt: i.lfdat < today() ? today() : i.lfdat,
  lgort: i.lgort,
  kostl: i.kostl,
  banfn: i.banfn,
  bnfpo: i.bnfpo,
});

export function PurchaseOrderCreate({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [head, setHead] = useState({
    bsart: 'NB',
    lifnr: '',
    ekorg: '1000',
    ekgrp: '001',
    bukrs: '1000',
    bedat: today(),
  });
  const [rows, setRows] = useState<Row[]>([ROW]);
  const [overview, setOverview] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const open = openPrItems(db);
  const keyOf = (i: { banfn: string; bnfpo: string }): string => `${i.banfn}/${i.bnfpo}`;

  const adopt = (items: OpenPrItem[]): void => {
    if (!items.length) return message('E', 'Select at least one requisition item');
    const lifnr = head.lifnr || items.find((i) => i.lifnr)?.lifnr || '';
    const kept = rows.filter((r) => r.matnr);
    const fresh = items.filter(
      (i) => !kept.some((r) => keyOf({ banfn: r.banfn, bnfpo: r.bnfpo }) === keyOf(i)),
    );
    if (!fresh.length) return message('W', 'The requisition items are already in the purchase order');
    setHead({ ...head, lifnr, ekgrp: items[0].ekgrp });
    setRows([...kept, ...fresh.map((i) => fromPr(db, i, lifnr))]);
    setPicked([]);
    setOverview(false);
    message('S', `${fresh.length} requisition item(s) adopted. Check supplier and price`);
  };
  useOnOpen(() => {
    if (!params.banfn) return;
    adopt(open.filter((i) => i.banfn === params.banfn && (!params.bnfpo || i.bnfpo === params.bnfpo)));
  });

  const setSupplier = (lifnr: string): void => {
    setHead({ ...head, lifnr });
    setRows((old) =>
      old.map((r) =>
        r.matnr && (!r.netpr || r.auto !== '') ? { ...r, netpr: price(db, r.matnr, lifnr) || r.netpr } : r,
      ),
    );
  };
  const set = (i: number, patch: Row): void =>
    setRows((old) =>
      old.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        const m = db.materials.find((x) => x.matnr === next.matnr);
        if ('netpr' in patch) next.auto = '';
        if (!('matnr' in patch) || !m) return next;
        return {
          ...next,
          eindt: defaultDelivery(db, m.matnr),
          lgort: m.lgpro,
          netpr: price(db, m.matnr, head.lifnr),
        };
      }),
    );
  const input = () => ({
    ...head,
    items: rows
      .filter((r) => r.matnr || r.menge)
      .map((r) => ({
        ...r,
        matnr: r.matnr,
        knttp: r.knttp === 'K' ? ('K' as const) : ('' as const),
        menge: num(r.menge),
        netpr: num(r.netpr),
      })),
  });
  const save = (): void => {
    const po = run((d) => createPo(d, input()));
    if (!po) return;
    if (po.frgke === 'B')
      message('I', `Purchase order ${po.ebeln} is subject to release (strategy S1): release it in ME29N`);
    message('S', `Standard PO created under the number ${po.ebeln}`);
    setRows([ROW]);
    setHead({ ...head, lifnr: '' });
  };
  const total = rows.reduce((a, r) => a + num(r.menge) * num(r.netpr), 0);
  const cell = (i: number, f: string, key: string, extra: { kind?: 'num' | 'date'; f4?: string } = {}) => (
    <Fld bare f={f} value={rows[i][key]} onChange={(v) => set(i, { [key]: v })} {...extra} />
  );
  return (
    <TxFrame
      tcode={tcode}
      title="Create Purchase Order"
      onSave={save}
      onEnter={() =>
        dryRun((d) => createPo(d, input())) &&
        message('S', 'No errors found. You can save the purchase order')
      }
      actions={[
        { text: 'Document overview / adopt PR', icon: 'list', onClick: () => setOverview(!overview) },
        { text: 'Add item', icon: 'add', onClick: () => setRows([...rows, ROW]) },
      ]}
    >
      {overview ? (
        <Group title="Open purchase requisitions">
          <DataTable
            id="pr-overview"
            cols={cols('|Requisition|Item|Created by|Material|Quantity>|Delivery date|Supplier')}
            rows={open.map((i) => [
              <CheckBox
                accessibleName={`Select ${keyOf(i)}`}
                checked={picked.includes(keyOf(i))}
                onChange={() =>
                  setPicked((p) =>
                    p.includes(keyOf(i)) ? p.filter((x) => x !== keyOf(i)) : [...p, keyOf(i)],
                  )
                }
              />,
              i.banfn,
              i.bnfpo,
              <Estkz value={i.estkz} />,
              i.matnr,
              qty(i.menge, matUnit(db, i.matnr)),
              fmtDate(i.lfdat),
              i.lifnr,
            ])}
            empty="There are no open purchase requisitions"
          />
          <p className="btns">
            <Link onClick={() => adopt(open.filter((i) => picked.includes(keyOf(i))))}>
              Adopt selected items
            </Link>
          </p>
        </Group>
      ) : null}
      <Groups>
        <Group title="Header">
          <Fld
            f="BSART"
            kind="select"
            opts={{ NB: 'Standard PO' }}
            value={head.bsart}
            onChange={(bsart) => setHead({ ...head, bsart })}
          />
          <Fld
            f="LIFNR"
            value={head.lifnr}
            req
            f4="lifnr"
            desc={supplierText(db, head.lifnr)}
            onChange={setSupplier}
          />
          <Fld f="BEDAT" kind="date" value={head.bedat} onChange={(bedat) => setHead({ ...head, bedat })} />
        </Group>
        <Group title="Organizational data">
          <Fld
            f="EKORG"
            value={head.ekorg}
            req
            f4="ekorg"
            onChange={(ekorg) => setHead({ ...head, ekorg })}
          />
          <Fld
            f="EKGRP"
            kind="select"
            opts={Object.fromEntries(PURCH_GROUPS.map((g) => [g.ekgrp, g.eknam]))}
            value={head.ekgrp}
            onChange={(ekgrp) => setHead({ ...head, ekgrp })}
          />
          <Fld
            f="BUKRS"
            value={head.bukrs}
            req
            f4="bukrs"
            onChange={(bukrs) => setHead({ ...head, bukrs })}
          />
        </Group>
      </Groups>
      <DataTable
        cols={[
          { h: 'Item' },
          { h: 'Acct', w: 8 },
          { h: 'Material *', w: 11 },
          { h: 'Short text' },
          { h: 'PO quantity *', w: 6 },
          { h: 'Unit' },
          { h: 'Net price *', w: 7 },
          { h: 'Delivery date', w: 10 },
          { h: 'Plant', w: 6 },
          { h: 'SLoc', w: 6 },
          { h: 'Cost center', w: 7 },
          { h: 'Requisition' },
          { h: 'Net value', num: true },
          { h: '' },
        ]}
        rows={rows.map((r, i) => [
          String((i + 1) * 10),
          r.banfn ? (
            r.knttp
          ) : (
            <Fld
              bare
              f="KNTTP"
              kind="select"
              opts={KNTTP}
              value={r.knttp}
              onChange={(v) => set(i, { knttp: v })}
            />
          ),
          r.banfn ? r.matnr : cell(i, 'MATNR', 'matnr', { f4: 'matnr' }),
          matText(db, r.matnr),
          cell(i, 'MENGE', 'menge', { kind: 'num' }),
          matUnit(db, r.matnr),
          cell(i, 'NETPR', 'netpr', { kind: 'num' }),
          cell(i, 'EINDT', 'eindt', { kind: 'date' }),
          cell(i, 'WERKS', 'werks', { f4: 'werks' }),
          cell(i, 'LGORT', 'lgort', { f4: 'lgort' }),
          r.knttp === 'K' ? cell(i, 'KOSTL', 'kostl', { f4: 'kostl' }) : '',
          r.banfn ? `${r.banfn}/${r.bnfpo}` : '',
          money(num(r.menge) * num(r.netpr)),
          rows.length > 1 || r.banfn ? (
            <Link onClick={() => setRows(rows.length > 1 ? rows.filter((_, j) => j !== i) : [ROW])}>
              Delete
            </Link>
          ) : (
            ''
          ),
        ])}
        foot={['', '', '', 'Total net value', '', '', '', '', '', '', '', '', money(total), '']}
      />
    </TxFrame>
  );
}

const ReleaseBadge = ({ po }: { po: PurchaseOrder }) => (
  <Badge tone={po.frgke === 'B' ? 'bad' : po.frgke === 'R' ? 'good' : 'plain'}>{releaseText(po)}</Badge>
);

function History({ po }: { po: PurchaseOrder }) {
  const rows = po.items.flatMap((i) => i.history.map((h) => ({ i, h })));
  return (
    <DataTable
      id="po-history"
      cols={cols('Item|Event|Mvt|Document|Posting date|Quantity>|Amount INR>')}
      rows={rows.map(({ i, h }) => [
        i.ebelp,
        h.vgabe === '1' ? 'WE Goods receipt' : 'RE Invoice receipt',
        h.bwart,
        <Link
          onClick={() =>
            h.vgabe === '1'
              ? openTx('MIGO', { action: 'A04', doc: h.belnr })
              : openTx('MIR4', { belnr: h.belnr })
          }
        >
          {h.belnr}
        </Link>,
        fmtDate(h.budat),
        qty(h.menge, i.meins),
        money(h.dmbtr),
      ])}
      empty="No goods receipts or invoices yet"
    />
  );
}

/** ME22N change, ME23N display and ME29N release share this screen. */
export function PurchaseOrderDetail({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [no, setNo] = useState(params.ebeln ?? '');
  const [shown, setShown] = useState('');
  const [edit, setEdit] = useState<Row[]>([]);
  const [tab, setTab] = useState('items');
  const change = tcode === 'ME22N';
  const load = (ebeln = no): void => {
    const po = dryRun((d) => findPo(d, ebeln));
    if (!po) return;
    setShown(ebeln);
    setEdit(
      po.items.map((i) => ({ ebelp: i.ebelp, menge: str(i.menge), netpr: str(i.netpr), eindt: i.eindt })),
    );
    if (tcode === 'ME23N') track('me23n');
  };
  useOnOpen(() => {
    if (params.ebeln) load();
  });
  const po = db.pos.find((p) => p.ebeln === shown);
  const save = (): void => {
    const r = run((d) =>
      changePo(
        d,
        shown,
        edit.map((e) => ({ ebelp: e.ebelp, menge: num(e.menge), netpr: num(e.netpr), eindt: e.eindt })),
      ),
    );
    if (!r) return;
    if (r.releaseReset)
      message('W', `Release of ${shown} was reset because the value increased: release it again in ME29N`);
    message('S', `Standard PO ${shown} changed`);
  };
  const actions: TxAction[] = [
    {
      text: 'Other purchase order',
      icon: 'display',
      design: po ? 'Default' : 'Emphasized',
      onClick: () => load(),
    },
  ];
  if (po && tcode === 'ME29N') {
    actions.push(
      {
        text: 'Release',
        icon: 'accept',
        design: 'Positive',
        disabled: po.frgke !== 'B',
        onClick: () =>
          run((d) => releasePo(d, shown)) &&
          message('S', `Purchase order ${shown} released with release code 01`),
      },
      {
        text: 'Cancel release',
        icon: 'decline',
        disabled: po.frgke !== 'R',
        onClick: () =>
          run((d) => cancelRelease(d, shown)) && message('S', `Release of purchase order ${shown} cancelled`),
      },
    );
  } else if (po) {
    actions.push(
      change
        ? { text: 'Display', icon: 'display', onClick: () => openTx('ME23N', { ebeln: shown }) }
        : { text: 'Change', icon: 'edit', onClick: () => openTx('ME22N', { ebeln: shown }) },
      {
        text: 'Goods receipt',
        icon: 'shipping-status',
        onClick: () => openTx('MIGO', { action: 'A01', ref: 'R01', doc: shown }),
      },
    );
    if (po.frgke === 'B')
      actions.push({
        text: 'Release in ME29N',
        icon: 'approvals',
        onClick: () => openTx('ME29N', { ebeln: shown }),
      });
  }
  const cell = (i: number, f: string, key: string, kind: 'num' | 'date') => (
    <Fld
      bare
      f={f}
      kind={kind}
      value={edit[i]?.[key] ?? ''}
      onChange={(v) => setEdit(edit.map((r, j) => (j === i ? { ...r, [key]: v } : r)))}
    />
  );
  const verb = change ? 'Change' : tcode === 'ME29N' ? 'Release' : 'Display';
  return (
    <TxFrame
      tcode={tcode}
      title={po ? `${verb} Purchase Order: Standard PO ${po.ebeln}` : `${verb} Purchase Order`}
      onEnter={() => {
        if (no !== shown) load();
      }}
      onSave={change && po ? save : undefined}
      onBack={po ? () => setShown('') : undefined}
      actions={actions}
    >
      <Groups>
        <Group title="Document">
          <Fld f="EBELN" value={no} f4="ebeln" req onChange={setNo} />
        </Group>
        {po ? (
          <Group title="Header">
            <Fld f="LIFNR" value={`${po.lifnr} ${supplierText(db, po.lifnr)}`} />
            <Fld f="BEDAT" kind="date" value={po.bedat} />
            <Fld f="EKGRP" value={po.ekgrp} />
            <Fld f="FRGKE" value="" desc={<ReleaseBadge po={po} />} />
            <Fld f="NETPR" label="Total net value" value={`${money(poValue(po))} INR`} />
          </Group>
        ) : null}
      </Groups>
      {po ? (
        <Tabs tabs={{ items: 'Items', history: 'Purchase order history' }} value={tab} onChange={setTab}>
          {tab === 'items' ? (
            <DataTable
              cols={[
                ...cols('Item|Acct|Material|Short text'),
                { h: 'Quantity', num: !change, w: change ? 6 : 0 },
                { h: 'Unit' },
                { h: 'Net price', num: !change, w: change ? 7 : 0 },
                { h: 'Delivery date', w: change ? 10 : 0 },
                ...cols('Net value>|SLoc|Requisition|Received>|Invoiced>'),
              ]}
              rows={po.items.map((i, n) => [
                i.ebelp,
                i.knttp ? `K ${i.kostl}` : '',
                i.matnr,
                i.txz01,
                change ? cell(n, 'MENGE', 'menge', 'num') : qty(i.menge),
                i.meins,
                change ? cell(n, 'NETPR', 'netpr', 'num') : money(i.netpr),
                change ? cell(n, 'EINDT', 'eindt', 'date') : fmtDate(i.eindt),
                money(i.menge * i.netpr),
                i.lgort,
                i.banfn ? <Link onClick={() => openTx('ME53N', { banfn: i.banfn })}>{i.banfn}</Link> : '',
                qty(i.wemng),
                qty(i.remng),
              ])}
            />
          ) : (
            <History po={po} />
          )}
        </Tabs>
      ) : null}
    </TxFrame>
  );
}

export function PurchaseOrderList({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [filter, setFilter] = useState({ lifnr: '', matnr: '', open: params.open ?? '' });
  const [used, setUsed] = useState<typeof filter | null>(params.open ? filter : null);
  const rows = used
    ? db.pos
        .filter((p) => !used.lifnr || p.lifnr === used.lifnr)
        .flatMap((p) => p.items.map((i) => ({ p, i })))
        .filter(({ i }) => (!used.matnr || i.matnr === used.matnr) && (!used.open || i.wemng < i.menge))
    : [];
  return (
    <TxFrame
      tcode={tcode}
      title="Purchasing Documents per Document Number"
      onExec={() => {
        setUsed(filter);
        track('me2n');
      }}
    >
      <Groups>
        <Group title="Selection">
          <Fld
            f="LIFNR"
            value={filter.lifnr}
            f4="lifnr"
            onChange={(lifnr) => setFilter({ ...filter, lifnr })}
          />
          <Fld
            f="MATNR"
            value={filter.matnr}
            f4="matnr"
            onChange={(matnr) => setFilter({ ...filter, matnr })}
          />
          <Fld
            f="SELMOD"
            label="Open items only"
            kind="check"
            value={filter.open}
            onChange={(open) => setFilter({ ...filter, open })}
          />
        </Group>
      </Groups>
      {used ? (
        <DataTable
          cols={cols(
            'Purchase order|Item|Supplier|Material|Quantity>|Net price>|Net value>|Delivery date|Still to deliver>|Still to invoice>|Release',
          )}
          rows={rows.map(({ p, i }) => [
            p.ebeln,
            i.ebelp,
            `${p.lifnr} ${supplierText(db, p.lifnr)}`,
            i.matnr,
            qty(i.menge, i.meins),
            money(i.netpr),
            money(i.menge * i.netpr),
            fmtDate(i.eindt),
            qty(Math.max(0, i.menge - i.wemng), i.meins),
            qty(Math.max(0, i.menge - i.remng), i.meins),
            <ReleaseBadge po={p} />,
          ])}
          onRow={(n) => openTx('ME23N', { ebeln: rows[n].p.ebeln })}
          empty="No suitable purchasing documents found"
        />
      ) : null}
    </TxFrame>
  );
}
