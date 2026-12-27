import { useState } from 'react';
import {
  addDays,
  changeOrder,
  checkAvailability,
  convertPlannedOrder,
  createOrder,
  findMaterial,
  findPlannedOrder,
  fmtDate,
  operationStatus,
  orderCosts,
  orderOf,
  orderStatus,
  releaseOrder,
  revokeTeco,
  tecoOrder,
  today,
  totalStock,
  type MissingPart,
  type ProdOrder,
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
} from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame, type TxAction } from '../../shell/TxFrame';
import { dryRun, message, run, track, useDb } from '../../store/store';
import { matText, useOnOpen } from '../common';
import type { ScreenProps } from '../types';

const reportMissing = (missing: MissingPart[]): void =>
  missing.forEach((m) =>
    message(
      'W',
      `Missing part ${m.matnr}: required ${qty(m.required, m.meins)}, available ${qty(m.available, m.meins)}`,
    ),
  );

const Status = ({ order }: { order: ProdOrder }) => (
  <span id="order-status">
    {orderStatus(order)
      .split(' ')
      .map((s) => (
        <Badge
          key={s}
          tone={
            s === 'MSPT'
              ? 'bad'
              : s === 'TECO'
                ? 'info'
                : ['REL', 'CNF', 'DLV', 'MACM'].includes(s)
                  ? 'good'
                  : 'plain'
          }
        >
          {s}
        </Badge>
      ))}
  </span>
);

function OrderTabs({ order }: { order: ProdOrder }) {
  const db = useDb();
  const [tab, setTab] = useState('ops');
  const costs = orderCosts(db, order);
  const moves = db.matDocs.flatMap((d) =>
    d.items.filter((i) => i.aufnr === order.aufnr).map((i) => ({ d, i })),
  );
  const confs = db.confirmations.filter((c) => c.aufnr === order.aufnr);
  const failed = db.cogi.filter((c) => c.aufnr === order.aufnr);
  return (
    <Tabs
      tabs={{
        ops: 'Operations',
        comps: 'Components',
        costs: 'Costs',
        docs: 'Goods movements and confirmations',
      }}
      value={tab}
      onChange={(t) => {
        setTab(t);
        if (t === 'costs') track(`costs:${order.aufnr}`);
      }}
    >
      {tab === 'ops' ? (
        <DataTable
          cols={cols(
            'Operation|Work center|Control key|Description|Setup min>|Machine min>|Labor min>|Base qty>|Yield>|Scrap>|Status',
          )}
          rows={order.ops.map((o) => [
            o.vornr,
            o.arbpl,
            o.steus,
            o.ltxa1,
            qty(o.vgw01),
            qty(o.vgw02),
            qty(o.vgw03),
            qty(o.bmsch),
            qty(o.lmnga),
            qty(o.xmnga),
            <Badge tone={o.final ? 'good' : 'plain'}>{order.released ? operationStatus(o) : 'CRTD'}</Badge>,
          ])}
        />
      ) : tab === 'comps' ? (
        <DataTable
          cols={cols('Item|Component|Description|Category|Required>|Withdrawn>|Stock>|SLoc|Backflush')}
          rows={order.comps.map((c) => {
            const stock = totalStock(db, c.matnr).labst;
            const short = c.bdmng - c.enmng > stock;
            return [
              c.rspos,
              c.matnr,
              matText(db, c.matnr),
              c.postp,
              qty(c.bdmng, c.meins),
              qty(c.enmng, c.meins),
              <span className={short ? 'neg' : ''}>{qty(stock, c.meins)}</span>,
              c.lgort,
              c.rgekz ? 'X' : '',
            ];
          })}
          empty="The order has no components"
        />
      ) : tab === 'costs' ? (
        <DataTable
          id="order-costs"
          cols={cols('Cost type|Origin|Text|Planned INR>|Actual INR>|Difference>')}
          rows={[
            ...costs.lines.map((l) => [
              l.type,
              l.key,
              l.text,
              money(l.plan),
              money(l.actual),
              money(l.actual - l.plan),
            ]),
            [
              'Total debit',
              '',
              'Materials and activities',
              money(costs.plan),
              money(costs.actual),
              money(costs.actual - costs.plan),
            ],
            ['Credit', order.matnr, 'Goods receipt at standard price', '', money(-costs.grCredit), ''],
          ]}
          rowClass={(i) => (i === costs.lines.length ? 'strong' : '')}
          foot={['Variance', '', 'Actual costs − goods receipt', '', money(costs.variance), '']}
        />
      ) : (
        <>
          <DataTable
            cols={cols('Material doc.|Date|Mvt|Material|Quantity>|Amount INR>|Created with')}
            rows={moves.map(({ d, i }) => [
              d.mblnr,
              fmtDate(d.budat),
              i.bwart,
              i.matnr,
              qty(i.menge, i.meins),
              money(i.dmbtr),
              d.tcode,
            ])}
            onRow={(n) => openTx('MIGO', { action: 'A04', doc: moves[n].d.mblnr })}
            empty="No goods movements posted"
          />
          <p />
          <DataTable
            cols={cols('Confirmation|Date|Operation|Yield>|Scrap>|Setup>|Machine>|Labor>|Final')}
            rows={confs.map((c) => [
              c.rueck,
              fmtDate(c.budat),
              c.vornr,
              qty(c.lmnga),
              qty(c.xmnga),
              qty(c.ism01),
              qty(c.ism02),
              qty(c.ism03),
              c.final ? 'X' : '',
            ])}
            empty="No confirmations entered"
          />
          {failed.length ? (
            <p>
              <Badge tone="bad">{`${failed.length} failed goods movement(s)`}</Badge>
              <Link onClick={() => openTx('COGI')}>Open COGI</Link>
            </p>
          ) : null}
        </>
      )}
    </Tabs>
  );
}

export function OrderCreate({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [form, setForm] = useState({ matnr: params.matnr ?? '', gamng: '', gltrp: '' });
  const [preview, setPreview] = useState<ProdOrder | null>(null);
  const m = findMaterial(db, form.matnr);
  const finish = form.gltrp || addDays(today(), m?.dzeit ?? 0);
  const input = () => ({ matnr: form.matnr, gamng: num(form.gamng), gltrp: finish });
  const next = (): void => {
    const r = dryRun((d) => createOrder(d, input()));
    if (!r) return;
    r.warnings.forEach((w) => message(w.type, w.text));
    setPreview(r.order);
  };
  const save = (): void => {
    const r = run((d) => createOrder(d, input()));
    if (!r) return;
    r.warnings.forEach((w) => message(w.type, w.text));
    openTx('CO02', { aufnr: r.order.aufnr }, true);
    message('S', `Order number ${r.order.aufnr} saved`);
  };
  return (
    <TxFrame
      tcode={tcode}
      title={preview ? 'Production Order Create: Header' : 'Create Production Order: Initial Screen'}
      onEnter={preview ? undefined : next}
      onSave={save}
      onBack={preview ? () => setPreview(null) : undefined}
      actions={
        preview
          ? []
          : [{ text: 'Continue', design: 'Emphasized', icon: 'navigation-right-arrow', onClick: next }]
      }
    >
      <Groups>
        <Group title="Order">
          <Fld
            f="MATNR"
            value={form.matnr}
            req
            f4="matnr"
            desc={m?.maktx}
            onChange={preview ? undefined : (matnr) => setForm({ ...form, matnr })}
          />
          <Fld f="WERKS" value="1000" />
          <Fld f="AUART" value="PP01 Standard production order" />
        </Group>
        <Group title="Quantity and dates">
          <Fld
            f="GAMNG"
            kind="num"
            value={form.gamng}
            req
            desc={m?.meins}
            onChange={preview ? undefined : (gamng) => setForm({ ...form, gamng })}
          />
          <Fld
            f="GLTRP"
            kind="date"
            value={finish}
            req
            onChange={preview ? undefined : (gltrp) => setForm({ ...form, gltrp })}
          />
          <Fld
            f="GSTRP"
            kind="date"
            value={m ? addDays(finish, -m.dzeit) : ''}
            desc={m ? 'backward scheduling' : ''}
          />
        </Group>
      </Groups>
      {preview ? <OrderTabs order={preview} /> : null}
    </TxFrame>
  );
}

export function OrderDetail({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [no, setNo] = useState(params.aufnr ?? '');
  const [shown, setShown] = useState('');
  const [form, setForm] = useState({ gamng: '', gltrp: '' });
  const change = tcode === 'CO02';
  const load = (): void => {
    const o = dryRun((d) => orderOf(d, no));
    if (!o) return;
    setShown(no);
    setForm({ gamng: str(o.gamng), gltrp: o.gltrp });
  };
  useOnOpen(() => {
    if (params.aufnr) load();
  });
  const o = db.prodOrders.find((x) => x.aufnr === shown);
  const release = (): void => {
    const r = run((d) => releaseOrder(d, shown));
    if (!r) return;
    reportMissing(r.missing);
    if (r.missing.length) message('W', `Order ${shown} released with missing parts (status MSPT)`);
    else message('S', `Order ${shown} released. All components are available (MACM)`);
  };
  const actions: TxAction[] = [
    { text: 'Display order', icon: 'display', design: o ? 'Default' : 'Emphasized', onClick: load },
  ];
  if (o && change)
    actions.push(
      { text: 'Release', icon: 'flag', design: 'Positive', disabled: o.released, onClick: release },
      {
        text: 'Check material',
        icon: 'inventory',
        disabled: o.teco,
        onClick: () => {
          const missing = run((d) => checkAvailability(d, shown));
          if (!missing) return;
          reportMissing(missing);
          message(
            missing.length ? 'W' : 'S',
            missing.length
              ? `Order ${shown}: ${missing.length} missing part(s)`
              : 'All materials are available',
          );
        },
      },
      {
        text: 'TECO',
        icon: 'complete',
        disabled: o.teco,
        onClick: () =>
          run((d) => tecoOrder(d, shown)) && message('S', `Order ${shown} technically completed (TECO)`),
      },
      {
        text: 'Revoke TECO',
        icon: 'undo',
        disabled: !o.teco,
        onClick: () =>
          run((d) => revokeTeco(d, shown)) && message('S', `Technical completion of order ${shown} revoked`),
      },
    );
  if (o && !change)
    actions.push({ text: 'Change', icon: 'edit', onClick: () => openTx('CO02', { aufnr: shown }) });
  if (o?.released && !o.teco)
    actions.push({
      text: 'Confirm',
      icon: 'time-entry-request',
      onClick: () => openTx('CO11N', { aufnr: shown }),
    });
  const editable = change && o && !o.teco;
  const save = (): void => {
    if (run((d) => changeOrder(d, shown, { gamng: num(form.gamng), gltrp: form.gltrp })))
      message('S', `Order number ${shown} saved`);
  };
  return (
    <TxFrame
      tcode={tcode}
      title={
        o
          ? `Production Order ${change ? 'Change' : 'Display'}: ${o.aufnr}`
          : `Production Order ${change ? 'Change' : 'Display'}: Initial Screen`
      }
      onEnter={() => {
        if (no !== shown) load();
      }}
      onBack={o ? () => setShown('') : undefined}
      onSave={editable ? save : undefined}
      actions={actions}
    >
      <Groups>
        <Group title="Order">
          <Fld f="AUFNR" value={no} req f4="aufnr" onChange={setNo} />
          {o ? (
            <>
              <Fld f="STTXT" value="" desc={<Status order={o} />} />
              <Fld f="MATNR" value={o.matnr} desc={matText(db, o.matnr)} />
              {o.plnum ? <Fld f="PLNUM" value={o.plnum} /> : null}
            </>
          ) : null}
        </Group>
        {o ? (
          <Group title="Quantities and dates">
            <Fld
              f="GAMNG"
              kind="num"
              value={form.gamng}
              desc={o.gmein}
              onChange={editable ? (gamng) => setForm({ ...form, gamng }) : undefined}
            />
            <Fld f="WEMNG" value={qty(o.wemng, o.gmein)} />
            <Fld f="GSTRP" kind="date" value={o.gstrp} />
            <Fld
              f="GLTRP"
              kind="date"
              value={form.gltrp}
              onChange={editable ? (gltrp) => setForm({ ...form, gltrp }) : undefined}
            />
          </Group>
        ) : null}
      </Groups>
      {o ? <OrderTabs order={o} /> : null}
    </TxFrame>
  );
}

export function ConvertPlannedOrder({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [no, setNo] = useState(params.plnum ?? '');
  const convert = (): void => {
    const r = run((d) => convertPlannedOrder(d, no));
    if (!r) return;
    r.warnings.forEach((w) => message(w.type, w.text));
    openTx('CO02', { aufnr: r.order.aufnr }, true);
    message('S', `Order number ${r.order.aufnr} saved (planned order ${no} converted)`);
  };
  const list = db.plannedOrders.filter((p) => p.paart === 'LA');
  const p = db.plannedOrders.find((x) => x.plnum === no);
  return (
    <TxFrame
      tcode={tcode}
      title="Create Production Order from Planned Order"
      onSave={convert}
      onEnter={() => dryRun((d) => findPlannedOrder(d, no))}
      actions={[{ text: 'Convert', design: 'Emphasized', icon: 'switch-views', onClick: convert }]}
    >
      <Groups>
        <Group title="Planned order">
          <Fld f="PLNUM" value={no} req f4="plnum" onChange={setNo} />
          <Fld f="AUART" value="PP01 Standard production order" />
          {p ? <Fld f="MATNR" value={p.matnr} desc={`${qty(p.gsmng)} · finish ${fmtDate(p.pedtr)}`} /> : null}
        </Group>
      </Groups>
      <DataTable
        cols={cols('Planned order|Material|Description|Quantity>|Start|Finish')}
        rows={list.map((x) => [
          x.plnum,
          x.matnr,
          matText(db, x.matnr),
          qty(x.gsmng),
          fmtDate(x.psttr),
          fmtDate(x.pedtr),
        ])}
        onRow={(i) => setNo(list[i].plnum)}
        rowClass={(i) => (list[i].plnum === no ? 'sel' : '')}
        empty="There are no in-house planned orders. Run MRP first (MD02)"
      />
    </TxFrame>
  );
}
