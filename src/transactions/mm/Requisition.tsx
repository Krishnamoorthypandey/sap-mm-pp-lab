import { useState } from 'react';
import { createPr, defaultDelivery, findPr, fmtDate, infoRecordsFor, prItems, type Db } from '../../engine';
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
  type Row,
} from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, track, useDb } from '../../store/store';
import { matText, matUnit, supplierText, useOnOpen } from '../common';
import type { ScreenProps } from '../types';

export const KNTTP = { '': 'Stock', K: 'Cost center' };
const ROW: Row = {
  knttp: '',
  matnr: '',
  menge: '',
  lfdat: '',
  lgort: '',
  ekgrp: '',
  preis: '',
  kostl: '',
  lifnr: '',
  werks: '1000',
};

/** Proposes the fields that SAP takes from the material master and the info record. */
export function prDefaults(db: Db, row: Row): Row {
  const m = db.materials.find((x) => x.matnr === row.matnr);
  if (!m) return row;
  const sources = infoRecordsFor(db, m.matnr);
  return {
    ...row,
    lfdat: defaultDelivery(db, m.matnr),
    lgort: m.lgpro,
    ekgrp: m.ekgrp,
    preis: str(sources[0]?.netpr ?? (m.verpr || m.stprs)),
    lifnr: sources.length === 1 ? sources[0].lifnr : '',
  };
}

export function RequisitionCreate({ tcode }: ScreenProps) {
  const db = useDb();
  const [rows, setRows] = useState<Row[]>([ROW]);
  const set = (i: number, patch: Row): void =>
    setRows((old) =>
      old.map((r, j) =>
        j !== i ? r : 'matnr' in patch ? prDefaults(db, { ...r, ...patch }) : { ...r, ...patch },
      ),
    );
  const input = () =>
    rows
      .filter((r) => r.matnr || r.menge)
      .map((r) => ({
        ...r,
        knttp: r.knttp === 'K' ? ('K' as const) : ('' as const),
        matnr: r.matnr,
        menge: num(r.menge),
        preis: num(r.preis),
      }));
  const save = (): void => {
    const pr = run((d) => createPr(d, input()));
    if (!pr) return;
    message('S', `Purchase requisition number ${pr.banfn} created`);
    setRows([ROW]);
  };
  const cell = (i: number, f: string, key: string, extra: { kind?: 'num' | 'date'; f4?: string } = {}) => (
    <Fld bare f={f} value={rows[i][key]} onChange={(v) => set(i, { [key]: v })} {...extra} />
  );
  return (
    <TxFrame
      tcode={tcode}
      title="Create Purchase Requisition"
      onSave={save}
      onEnter={() =>
        dryRun((d) => createPr(d, input())) && message('S', 'No errors found. You can save the requisition')
      }
      actions={[{ text: 'Add item', icon: 'add', onClick: () => setRows([...rows, ROW]) }]}
    >
      <DataTable
        cols={[
          { h: 'Item' },
          { h: 'Acct', w: 8 },
          { h: 'Material *', w: 11 },
          { h: 'Short text' },
          { h: 'Quantity *', w: 6 },
          { h: 'Unit' },
          { h: 'Delivery date', w: 10 },
          { h: 'Plant', w: 6 },
          { h: 'SLoc', w: 6 },
          { h: 'Purch. group', w: 6 },
          { h: 'Valuation price', w: 6 },
          { h: 'Cost center', w: 7 },
          { h: 'Desired supplier', w: 8 },
          { h: '' },
        ]}
        rows={rows.map((r, i) => [
          String((i + 1) * 10),
          <Fld
            bare
            f="KNTTP"
            kind="select"
            opts={KNTTP}
            value={r.knttp}
            onChange={(v) => set(i, { knttp: v })}
          />,
          cell(i, 'MATNR', 'matnr', { f4: 'matnr' }),
          matText(db, r.matnr),
          cell(i, 'MENGE', 'menge', { kind: 'num' }),
          matUnit(db, r.matnr),
          cell(i, 'LFDAT', 'lfdat', { kind: 'date' }),
          cell(i, 'WERKS', 'werks', { f4: 'werks' }),
          cell(i, 'LGORT', 'lgort', { f4: 'lgort' }),
          cell(i, 'EKGRP', 'ekgrp', { f4: 'ekgrp' }),
          cell(i, 'PREIS', 'preis', { kind: 'num' }),
          r.knttp === 'K' ? cell(i, 'KOSTL', 'kostl', { f4: 'kostl' }) : '',
          cell(i, 'LIFNR', 'lifnr', { f4: 'lifnr' }),
          rows.length > 1 ? <Link onClick={() => setRows(rows.filter((_, j) => j !== i))}>Delete</Link> : '',
        ])}
      />
    </TxFrame>
  );
}

export const Estkz = ({ value }: { value: string }) =>
  value === 'B' ? <Badge tone="info">B MRP</Badge> : <Badge tone="plain">R Manual</Badge>;

export function RequisitionDisplay({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [no, setNo] = useState(params.banfn ?? '');
  const [shown, setShown] = useState('');
  const open = (): void => {
    if (dryRun((d) => findPr(d, no))) setShown(no);
  };
  useOnOpen(() => {
    if (params.banfn) open();
  });
  const pr = db.prs.find((p) => p.banfn === shown);
  const openItem = pr?.items.find((i) => !i.ebeln);
  return (
    <TxFrame
      tcode={tcode}
      title={pr ? `Display Purchase Requisition ${pr.banfn}` : 'Display Purchase Requisition'}
      onEnter={open}
      onBack={pr ? () => setShown('') : undefined}
      actions={[
        { text: 'Display', icon: 'display', design: 'Emphasized', onClick: open },
        ...(pr && openItem
          ? [{ text: 'Create PO', icon: 'cart', onClick: () => openTx('ME21N', { banfn: pr.banfn }) }]
          : []),
      ]}
    >
      <Groups>
        <Group title="Document">
          <Fld f="BANFN" value={no} f4="banfn" req onChange={setNo} />
          {pr ? <Fld f="ESTKZ" value={pr.estkz === 'B' ? 'B Created by MRP' : 'R Created manually'} /> : null}
        </Group>
      </Groups>
      {pr ? (
        <DataTable
          cols={cols(
            'Item|Acct|Material|Short text|Quantity>|Delivery date|SLoc|Purch. group|Price>|Cost center|Desired supplier|Purchase order',
          )}
          rows={pr.items.map((i) => [
            i.bnfpo,
            i.knttp,
            i.matnr,
            matText(db, i.matnr),
            qty(i.menge, matUnit(db, i.matnr)),
            fmtDate(i.lfdat),
            i.lgort,
            i.ekgrp,
            money(i.preis),
            i.kostl,
            i.lifnr && `${i.lifnr} ${supplierText(db, i.lifnr)}`,
            i.ebeln ? (
              <Link onClick={() => openTx('ME23N', { ebeln: i.ebeln })}>{i.ebeln}</Link>
            ) : (
              <Badge tone="warn">Open</Badge>
            ),
          ])}
        />
      ) : null}
    </TxFrame>
  );
}

export function RequisitionList({ tcode }: ScreenProps) {
  const db = useDb();
  const [filter, setFilter] = useState({ matnr: '', open: '' });
  const [used, setUsed] = useState<typeof filter | null>(null);
  const rows = used
    ? prItems(db).filter((i) => (!used.matnr || i.matnr === used.matnr) && (!used.open || !i.ebeln))
    : [];
  return (
    <TxFrame
      tcode={tcode}
      title="List Display of Purchase Requisitions"
      onExec={() => {
        setUsed(filter);
        track('me5a');
      }}
    >
      <Groups>
        <Group title="Selection">
          <Fld
            f="MATNR"
            value={filter.matnr}
            f4="matnr"
            onChange={(matnr) => setFilter({ ...filter, matnr })}
          />
          <Fld
            f="SELMOD"
            label="Only open requisitions"
            kind="check"
            value={filter.open}
            onChange={(open) => setFilter({ ...filter, open })}
          />
        </Group>
      </Groups>
      {used ? (
        <DataTable
          cols={cols(
            'Requisition|Item|Created by|Material|Short text|Quantity>|Delivery date|Desired supplier|Status|Action',
          )}
          rows={rows.map((i) => [
            <Link onClick={() => openTx('ME53N', { banfn: i.banfn })}>{i.banfn}</Link>,
            i.bnfpo,
            <Estkz value={i.estkz} />,
            i.matnr,
            matText(db, i.matnr),
            qty(i.menge, matUnit(db, i.matnr)),
            fmtDate(i.lfdat),
            i.lifnr,
            i.ebeln ? <Badge tone="good">PO created</Badge> : <Badge tone="warn">Open</Badge>,
            i.ebeln ? (
              <Link onClick={() => openTx('ME23N', { ebeln: i.ebeln })}>{i.ebeln}</Link>
            ) : (
              <Link onClick={() => openTx('ME21N', { banfn: i.banfn, bnfpo: i.bnfpo })}>→ PO</Link>
            ),
          ])}
          empty="No suitable purchase requisitions found"
        />
      ) : null}
    </TxFrame>
  );
}
