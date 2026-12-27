import { useState } from 'react';
import {
  findInvoice,
  fmtDate,
  invoiceBalance,
  postInvoice,
  proposeInvoice,
  releaseInvoice,
  simulateInvoice,
  today,
  type AccLine,
  type InvoiceProposal,
} from '../../engine';
import { Badge, cols, DataTable, Fld, Group, Groups, Link, money, num, qty, str } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, useDb } from '../../store/store';
import { AccLines, supplierText, useOnOpen } from '../common';
import type { ScreenProps } from '../types';

type Line = Omit<InvoiceProposal, 'menge' | 'wrbtr'> & { menge: string; wrbtr: string };

export function InvoiceEntry({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [head, setHead] = useState({ bldat: today(), budat: today(), xblnr: '', gross: '' });
  const [ebeln, setEbeln] = useState(params.ebeln ?? '');
  const [lines, setLines] = useState<Line[]>([]);
  const [sim, setSim] = useState<AccLine[] | null>(null);
  const [last, setLast] = useState<{ belnr: string; fi: string } | null>(null);
  const load = (): void => {
    if (lines.some((l) => l.ebeln === ebeln))
      return message('W', `Purchase order ${ebeln} is already in the list`);
    const items = dryRun((d) => proposeInvoice(d, ebeln));
    if (!items) return;
    setLines([...lines, ...items.map((i) => ({ ...i, menge: str(i.menge), wrbtr: str(i.wrbtr) }))]);
    setSim(null);
  };
  useOnOpen(() => {
    if (params.ebeln) load();
  });
  const input = () => ({
    bldat: head.bldat,
    budat: head.budat,
    xblnr: head.xblnr,
    gross: num(head.gross),
    items: lines.map((l) => ({ ebeln: l.ebeln, ebelp: l.ebelp, menge: num(l.menge), wrbtr: num(l.wrbtr) })),
  });
  const balance = invoiceBalance(
    num(head.gross),
    lines.map((l) => ({ wrbtr: num(l.wrbtr) })),
  );
  const green = balance === 0 && lines.length > 0;
  const lifnr = db.pos.find((p) => p.ebeln === lines[0]?.ebeln)?.lifnr ?? '';
  const post = (): void => {
    const inv = run((d) => postInvoice(d, input()));
    if (!inv) return;
    if (inv.zlspr)
      message('W', `Document no. ${inv.belnr} created and blocked for payment (price variance above 5 %)`);
    else message('S', `Document no. ${inv.belnr} created`);
    setLast({ belnr: inv.belnr, fi: inv.fiBelnr });
    setLines([]);
    setSim(null);
    setEbeln('');
    setHead({ ...head, xblnr: '', gross: '' });
  };
  const simulate = (): void => {
    const r = dryRun((d) => simulateInvoice(d, input()));
    if (!r) return;
    setSim(r.lines);
    if (balance !== 0) message('W', `Balance not zero: ${money(balance)} INR. Posting is not possible yet`);
    else if (r.blocked) message('W', 'Price variance above 5 %: the invoice will be blocked for payment');
    else message('S', 'Simulation is O.K. You can post the document');
  };
  const set = (i: number, patch: Partial<Line>): void => {
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    setSim(null);
  };
  return (
    <TxFrame
      tcode={tcode}
      title="Enter Incoming Invoice: Company Code 1000"
      onSave={post}
      onEnter={() => {
        if (ebeln && !lines.some((l) => l.ebeln === ebeln)) load();
      }}
      actions={[
        { text: 'Load PO', icon: 'download', onClick: load },
        { text: 'Simulate', icon: 'simulate', onClick: simulate },
        { text: 'Post', icon: 'accept', design: 'Positive', onClick: post },
      ]}
    >
      <Groups>
        <Group title="Basic data">
          <Fld
            f="BLDAT"
            label="Invoice date"
            kind="date"
            value={head.bldat}
            req
            onChange={(bldat) => setHead({ ...head, bldat })}
          />
          <Fld
            f="BUDAT"
            kind="date"
            value={head.budat}
            req
            onChange={(budat) => setHead({ ...head, budat })}
          />
          <Fld f="XBLNR" value={head.xblnr} req upper onChange={(xblnr) => setHead({ ...head, xblnr })} />
          <Fld
            f="RMWWR"
            kind="num"
            value={head.gross}
            req
            desc="INR"
            onChange={(gross) => setHead({ ...head, gross })}
          />
        </Group>
        <Group title="PO reference and balance">
          <Fld f="EBELN" value={ebeln} f4="ebeln" onChange={setEbeln} />
          <Fld f="LIFNR" value={lifnr && `${lifnr} ${supplierText(db, lifnr)}`} />
          <p className={`balance ${green ? 'pos' : 'neg'}`} id="miro-balance">
            {`Balance ${money(balance)} INR `}
            <Badge tone={green ? 'good' : 'bad'}>{green ? 'Green' : 'Red'}</Badge>
          </p>
        </Group>
      </Groups>
      {lines.length ? (
        <DataTable
          cols={[
            ...cols('PO|Item|Material|Description'),
            { h: 'Amount INR', w: 7 },
            { h: 'Quantity', w: 6 },
            ...cols('Unit|To be invoiced>|PO price>|'),
          ]}
          rows={lines.map((l, i) => [
            l.ebeln,
            l.ebelp,
            l.matnr,
            l.text,
            <Fld bare f="WRBTR" kind="num" value={l.wrbtr} onChange={(wrbtr) => set(i, { wrbtr })} />,
            <Fld bare f="MENGE" kind="num" value={l.menge} onChange={(menge) => set(i, { menge })} />,
            l.meins,
            qty(l.open),
            money(l.netpr),
            <Link onClick={() => setLines(lines.filter((_, j) => j !== i))}>Delete</Link>,
          ])}
        />
      ) : (
        <p className="empty">
          Enter a purchase order and press Enter. Received but not invoiced quantities are proposed.
        </p>
      )}
      {sim ? (
        <Group title="Simulated accounting entry">
          <AccLines lines={sim} />
        </Group>
      ) : null}
      {last ? (
        <Group title="Last posting">
          <div className="btns" id="last-posting">
            <Link
              onClick={() => openTx('MIR4', { belnr: last.belnr })}
            >{`Display invoice ${last.belnr}`}</Link>
            <Link
              onClick={() => openTx('FB03', { belnr: last.fi })}
            >{`Display accounting document ${last.fi}`}</Link>
          </div>
        </Group>
      ) : null}
    </TxFrame>
  );
}

export function InvoiceDisplay({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [no, setNo] = useState(params.belnr ?? '');
  const [shown, setShown] = useState('');
  const open = (): void => {
    if (dryRun((d) => findInvoice(d, no))) setShown(no);
  };
  useOnOpen(() => {
    if (params.belnr) open();
  });
  const inv = db.invoices.find((i) => i.belnr === shown);
  const blocked = db.invoices.filter((i) => i.zlspr);
  return (
    <TxFrame
      tcode={tcode}
      title={inv ? `Display Invoice Document ${inv.belnr}` : 'Display Invoice Document'}
      onEnter={open}
      onBack={inv ? () => setShown('') : undefined}
      actions={[
        { text: 'Display document', icon: 'display', design: inv ? 'Default' : 'Emphasized', onClick: open },
        ...(inv
          ? [
              {
                text: 'Release payment block',
                icon: 'unlocked',
                disabled: !inv.zlspr,
                onClick: () =>
                  run((d) => releaseInvoice(d, shown)) &&
                  message('S', `Payment block of invoice ${shown} removed (MRBR)`),
              },
              {
                text: 'Accounting document',
                icon: 'accounting-document-verification',
                onClick: () => openTx('FB03', { belnr: inv.fiBelnr }),
              },
            ]
          : []),
      ]}
    >
      <Groups>
        <Group title="Document">
          <Fld f="RBELN" value={no} f4="invoice" req onChange={setNo} />
          {inv ? <Fld f="LIFNR" value={`${inv.lifnr} ${supplierText(db, inv.lifnr)}`} /> : null}
          {inv ? (
            <Fld
              f="ZLSPR"
              value=""
              desc={
                inv.zlspr ? (
                  <Badge tone="bad">R Blocked for payment</Badge>
                ) : (
                  <Badge tone="good">Free for payment</Badge>
                )
              }
            />
          ) : null}
        </Group>
        {inv ? (
          <Group title="Basic data">
            <Fld f="BLDAT" label="Invoice date" kind="date" value={inv.bldat} />
            <Fld f="BUDAT" kind="date" value={inv.budat} />
            <Fld f="XBLNR" value={inv.xblnr} />
            <Fld f="RMWWR" value={`${money(inv.rmwwr)} INR`} />
          </Group>
        ) : null}
      </Groups>
      {inv ? (
        <DataTable
          cols={cols('Purchase order|Item|Material|Quantity>|Amount INR>|PO price>|Price variance>')}
          rows={inv.items.map((i) => {
            const po = db.pos.find((p) => p.ebeln === i.ebeln)?.items.find((x) => x.ebelp === i.ebelp);
            const expected = (po?.netpr ?? 0) * i.menge;
            return [
              <Link onClick={() => openTx('ME23N', { ebeln: i.ebeln })}>{i.ebeln}</Link>,
              i.ebelp,
              i.matnr,
              qty(i.menge, po?.meins),
              money(i.wrbtr),
              money(po?.netpr ?? 0),
              expected ? `${(((i.wrbtr - expected) / expected) * 100).toFixed(1)} %` : '',
            ];
          })}
        />
      ) : (
        <Group title="Invoices blocked for payment">
          <DataTable
            cols={cols('Invoice|Supplier|Reference|Posting date|Amount INR>')}
            rows={blocked.map((i) => [
              i.belnr,
              supplierText(db, i.lifnr),
              i.xblnr,
              fmtDate(i.budat),
              money(i.rmwwr),
            ])}
            onRow={(i) => {
              setNo(blocked[i].belnr);
              setShown(blocked[i].belnr);
            }}
            empty="No blocked invoices"
          />
        </Group>
      )}
    </TxFrame>
  );
}
