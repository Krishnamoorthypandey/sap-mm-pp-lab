import { useState } from 'react';
import {
  confirmOperation,
  deleteCogi,
  openConfirmQty,
  operationStatus,
  orderStatus,
  orderOf,
  proposeActivities,
  repostCogi,
  today,
  type Db,
} from '../../engine';
import {
  Badge,
  cols,
  DataTable,
  Fld,
  Group,
  Groups,
  Link,
  num,
  qty,
  str,
  type FldProps,
} from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, useDb } from '../../store/store';
import { matText, useOnOpen } from '../common';
import type { ScreenProps } from '../types';

const TYPES = { P: 'Partial confirmation', F: 'Final confirmation', A: 'Automatic final confirmation' };
interface Form {
  vornr: string;
  type: 'P' | 'F' | 'A';
  lmnga: string;
  xmnga: string;
  ism01: string;
  ism02: string;
  ism03: string;
  budat: string;
}

function propose(db: Db, aufnr: string, vornr: string): Form {
  const o = orderOf(db, aufnr);
  const op = o.ops.find((x) => x.vornr === vornr) ?? o.ops.find((x) => !x.final) ?? o.ops[0];
  const open = op.final ? 0 : openConfirmQty(o, op.vornr);
  const act = proposeActivities(op, open);
  return {
    vornr: op.vornr,
    type: 'F',
    lmnga: str(open),
    xmnga: '',
    ism01: str(op.final ? 0 : act.setup),
    ism02: str(act.machine),
    ism03: str(act.labor),
    budat: today(),
  };
}

export function Confirmation({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [aufnr, setAufnr] = useState(params.aufnr ?? '');
  const [form, setForm] = useState<Form | null>(null);
  const load = (no = aufnr, vornr = ''): void => {
    const f = dryRun((d) => propose(d, no, vornr));
    if (f) setForm(f);
  };
  useOnOpen(() => {
    if (params.aufnr) load();
  });
  const o = form ? db.prodOrders.find((x) => x.aufnr === aufnr) : undefined;
  /** New yield or scrap: propose the activities again from the routing. */
  const setQty = (patch: Partial<Form>): void => {
    if (!form || !o) return;
    const next = { ...form, ...patch };
    const op = o.ops.find((x) => x.vornr === form.vornr);
    if (!op) return;
    const act = proposeActivities(op, num(next.lmnga) + num(next.xmnga));
    setForm({ ...next, ism02: str(act.machine), ism03: str(act.labor) });
  };
  const save = (): void => {
    if (!form) return message('E', 'Enter an order and press Enter');
    const r = run((d) =>
      confirmOperation(d, {
        aufnr,
        vornr: form.vornr,
        type: form.type,
        yield: num(form.lmnga),
        scrap: num(form.xmnga),
        setup: num(form.ism01),
        machine: num(form.ism02),
        labor: num(form.ism03),
        budat: form.budat,
      }),
    );
    if (!r) return;
    r.warnings.forEach((w) => message(w.type, w.text));
    r.failed.forEach((f) => message('E', f));
    const good = r.backflush ? 1 : 0;
    if (r.failed.length)
      message(
        'W',
        `Confirmation ${r.confirmation.rueck} saved (goods movements: ${good}, failed: ${r.failed.length}). Process COGI`,
      );
    else
      message(
        'S',
        `Confirmation ${r.confirmation.rueck} saved for order ${aufnr} (goods movements: ${good}, failed: 0)`,
      );
    setTimeout(() => load(aufnr), 0);
  };
  const fld = (f: string, key: keyof Form, extra: Partial<FldProps> = {}) => (
    <Fld
      f={f}
      kind="num"
      value={form?.[key] ?? ''}
      {...extra}
      onChange={form ? (v) => setForm({ ...form, [key]: v }) : undefined}
    />
  );
  return (
    <TxFrame
      tcode={tcode}
      title="Enter Time Ticket for Production Order"
      onSave={save}
      onEnter={form ? undefined : () => load()}
      onBack={form ? () => setForm(null) : undefined}
      actions={[
        {
          text: 'Load order',
          icon: 'download',
          design: form ? 'Default' : 'Emphasized',
          onClick: () => load(),
        },
        ...(o ? [{ text: 'Display order', icon: 'display', onClick: () => openTx('CO03', { aufnr }) }] : []),
      ]}
    >
      <Groups>
        <Group title="Confirmation">
          <Fld f="AUFNR" value={aufnr} req f4="aufnr" onChange={(v) => (setAufnr(v), setForm(null))} />
          {o && form ? (
            <>
              <Fld f="MATNR" value={o.matnr} desc={`${matText(db, o.matnr)}, ${qty(o.gamng, o.gmein)}`} />
              <Fld
                f="VORNR"
                kind="select"
                value={form.vornr}
                opts={Object.fromEntries(o.ops.map((x) => [x.vornr, `${x.ltxa1} (${operationStatus(x)})`]))}
                onChange={(v) => load(aufnr, v)}
              />
              <Fld
                f="AUERU"
                kind="select"
                opts={TYPES}
                value={form.type}
                onChange={(v) => setForm({ ...form, type: v === 'P' ? 'P' : v === 'A' ? 'A' : 'F' })}
              />
              <Fld f="STTXT" value={orderStatus(o)} />
            </>
          ) : null}
        </Group>
        {o && form ? (
          <Group title="Quantities and activities">
            <Fld
              f="LMNGA"
              kind="num"
              value={form.lmnga}
              desc={o.gmein}
              onChange={(lmnga) => setQty({ lmnga })}
            />
            <Fld
              f="XMNGA"
              kind="num"
              value={form.xmnga}
              desc={o.gmein}
              onChange={(xmnga) => setQty({ xmnga })}
            />
            {fld('ISM01', 'ism01')}
            {fld('ISM02', 'ism02')}
            {fld('ISM03', 'ism03')}
            {fld('BUDAT', 'budat', { kind: 'date' })}
          </Group>
        ) : null}
      </Groups>
      {o ? (
        <DataTable
          cols={cols('Operation|Work center|Description|Order quantity>|Confirmed yield>|Scrap>|Status')}
          rows={o.ops.map((x) => [
            x.vornr,
            x.arbpl,
            x.ltxa1,
            qty(o.gamng),
            qty(x.lmnga),
            qty(x.xmnga),
            <Badge tone={x.final ? 'good' : 'plain'}>{operationStatus(x)}</Badge>,
          ])}
        />
      ) : null}
    </TxFrame>
  );
}

export function Cogi({ tcode }: ScreenProps) {
  const db = useDb();
  return (
    <TxFrame tcode={tcode} title="Automatic Goods Movements: Error Handling">
      <DataTable
        id="cogi"
        cols={cols('Order|Operation|Confirmation|Material|SLoc|Mvt|Quantity>|Error text|Action')}
        rows={db.cogi.map((c) => [
          <Link onClick={() => openTx('CO03', { aufnr: c.aufnr })}>{c.aufnr}</Link>,
          c.vornr,
          c.rueck,
          c.matnr,
          c.lgort,
          c.bwart,
          qty(c.menge, c.meins),
          <span className="neg">{c.error}</span>,
          <span className="btns">
            <Link
              onClick={() => {
                const r = run((d) => repostCogi(d, c.id));
                if (r) message('S', `Goods movement reposted: material document ${r.mblnr} posted`);
              }}
            >
              Repost
            </Link>
            <Link onClick={() => openTx('MMBE', { matnr: c.matnr })}>Stock</Link>
            <Link
              onClick={() => {
                run((d) => deleteCogi(d, c.id));
                message(
                  'W',
                  `Entry deleted: ${c.matnr} was not issued, so stock and order costs may be wrong`,
                );
              }}
            >
              Delete
            </Link>
          </span>,
        ])}
        empty="No failed goods movements"
      />
    </TxFrame>
  );
}
