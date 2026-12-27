import { CheckBox } from '@ui5/webcomponents-react';
import { useState } from 'react';
import {
  cancelMatDoc,
  findMatDoc,
  fmtDate,
  MOVEMENTS,
  postGoods,
  proposeFromOrder,
  proposeFromPo,
  returnDelivery,
  returnedQty,
  STOCK_TYPES,
  today,
  type Db,
  type GmItem,
  type GmProposal,
  type GmResult,
  type MatDoc,
  type StockType,
} from '../../engine';
import { AccLines, matText, matUnit, useOnOpen } from '../common';
import { Badge, cols, DataTable, Fld, Group, Groups, Link, money, num, qty, str } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, useDb } from '../../store/store';
import type { ScreenProps } from '../types';

const ACTIONS: Record<string, { text: string; refs: string[] }> = {
  A01: { text: 'Goods Receipt', refs: ['R01', 'R08', 'R10'] },
  A02: { text: 'Return Delivery', refs: ['R02'] },
  A03: { text: 'Cancellation', refs: ['R02'] },
  A04: { text: 'Display', refs: ['R02'] },
  A07: { text: 'Goods Issue', refs: ['R08', 'R10'] },
  A08: { text: 'Transfer Posting', refs: ['R10'] },
};
const REFS: Record<string, string> = {
  R01: 'Purchase Order',
  R02: 'Material Document',
  R08: 'Order',
  R10: 'Other',
};
const REF_HELP: Record<string, string> = { R01: 'ebeln', R02: 'mblnr', R08: 'aufnr' };
const MOVES: Record<string, string[]> = {
  A01R01: ['101'],
  A01R08: ['101'],
  A01R10: ['501', '561', '502', '562'],
  A02R02: ['122'],
  A07R08: ['261', '262'],
  A07R10: ['201', '551', '202', '552'],
  A08R10: ['311', '321', '343', '344', '312', '322'],
};

interface Line {
  ok: boolean;
  matnr: string;
  text: string;
  menge: string;
  meins: string;
  lgort: string;
  umlgo: string;
  insmk: StockType;
  kostl: string;
  ebeln: string;
  ebelp: string;
  aufnr: string;
  zeile: string;
  open: string;
}
const LINE: Line = {
  ok: false,
  matnr: '',
  text: '',
  menge: '',
  meins: '',
  lgort: '',
  umlgo: '',
  insmk: '',
  kostl: '',
  ebeln: '',
  ebelp: '',
  aufnr: '',
  zeile: '',
  open: '',
};
const toLine = (p: GmProposal): Line => ({
  ...LINE,
  ...p,
  lgort: p.lgort ?? '',
  insmk: p.insmk ?? '',
  menge: str(p.menge),
  open: qty(p.open, p.meins),
  umlgo: '',
  zeile: '',
});

function DocumentView({ doc }: { doc: MatDoc }) {
  const db = useDb();
  const acc = db.accDocs.find((d) => d.belnr === doc.belnr);
  return (
    <>
      <Groups>
        <Group title={`Material document ${doc.mblnr} ${doc.mjahr}`}>
          <Fld f="BUDAT" kind="date" value={doc.budat} />
          <Fld f="LFSNR" value={doc.xblnr} />
          <Fld f="BKTXT" value={doc.bktxt} />
          <Fld f="MBLNR" label="Created with" value={doc.tcode} />
          {doc.cancelledBy ? (
            <Fld
              f="MBLNR"
              label="Cancelled by"
              value=""
              desc={
                <Link onClick={() => openTx('MIGO', { action: 'A04', doc: doc.cancelledBy })}>
                  {doc.cancelledBy}
                </Link>
              }
            />
          ) : null}
          {doc.cancels ? (
            <Fld
              f="MBLNR"
              label="Cancels document"
              value=""
              desc={
                <Link onClick={() => openTx('MIGO', { action: 'A04', doc: doc.cancels })}>{doc.cancels}</Link>
              }
            />
          ) : null}
        </Group>
      </Groups>
      <DataTable
        id="matdoc-items"
        cols={cols(
          'Item|Mvt|Material|Description|Quantity>|SLoc|Receiving SLoc|Stock type|Amount INR>|Purchase order|Order|Cost center',
        )}
        rows={doc.items.map((i) => [
          i.zeile,
          <Badge tone={i.shkzg === 'S' ? 'good' : 'warn'}>{i.bwart}</Badge>,
          i.matnr,
          matText(db, i.matnr),
          qty(i.menge, i.meins),
          i.lgort,
          i.umlgo,
          STOCK_TYPES[i.insmk],
          i.dmbtr ? money(i.dmbtr) : '',
          i.ebeln ? (
            <Link onClick={() => openTx('ME23N', { ebeln: i.ebeln })}>{`${i.ebeln}/${i.ebelp}`}</Link>
          ) : (
            ''
          ),
          i.aufnr ? <Link onClick={() => openTx('CO03', { aufnr: i.aufnr })}>{i.aufnr}</Link> : '',
          i.kostl,
        ])}
      />
      {acc ? (
        <Group title={`Accounting document ${acc.belnr} (${acc.blart})`}>
          <AccLines lines={acc.lines} />
        </Group>
      ) : (
        <p className="empty">No accounting document: the movement does not change the stock value.</p>
      )}
    </>
  );
}

export function Migo({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [action, setAction] = useState(ACTIONS[params.action] ? params.action : 'A01');
  const refs = ACTIONS[action].refs;
  const [refKey, setRef] = useState(params.ref ?? (params.bwart ? 'R10' : ''));
  const ref = refs.includes(refKey) ? refKey : refs[0];
  const moves = MOVES[action + ref] ?? [];
  const [moveKey, setMove] = useState(params.bwart ?? '');
  const bwart = moves.includes(moveKey) ? moveKey : (moves[0] ?? '');
  const [doc, setDoc] = useState(params.doc ?? '');
  const [head, setHead] = useState({ budat: today(), xblnr: '', bktxt: '' });
  const [lines, setLines] = useState<Line[]>(ref === 'R10' ? [LINE] : []);
  const [shown, setShown] = useState('');
  const [last, setLast] = useState<GmResult | null>(null);
  const free = ref === 'R10';

  const reset = (nextFree: boolean): void => {
    setLines(nextFree ? [LINE] : []);
    setShown('');
  };
  const load = (): void => {
    if (free) return;
    if (action === 'A04' || action === 'A03') {
      if (dryRun((d) => findMatDoc(d, doc))) setShown(doc);
      return;
    }
    const result = dryRun((d): Line[] => {
      if (ref === 'R01') return proposeFromPo(d, doc).map(toLine);
      if (ref === 'R08') return proposeFromOrder(d, doc, action === 'A01' ? '101' : '261').map(toLine);
      const source = findMatDoc(d, doc);
      return source.items.map((i) => {
        const rest = i.menge - returnedQty(d, source.mblnr, i.zeile);
        return {
          ...LINE,
          ...i,
          ok: false,
          text: matText(d, i.matnr),
          menge: str(rest),
          open: qty(rest, i.meins),
          umlgo: '',
        };
      });
    });
    if (result) setLines(result);
  };
  useOnOpen(() => {
    if (params.doc) load();
  });

  const set = (i: number, patch: Partial<Line>): void =>
    setLines((old) =>
      old.map((l, j) => {
        if (j !== i) return l;
        const next = { ...l, ...patch };
        const m = patch.matnr === undefined ? undefined : db.materials.find((x) => x.matnr === patch.matnr);
        return m ? { ...next, text: m.maktx, meins: m.meins, lgort: m.lgpro } : next;
      }),
    );
  const execute = (d: Db): GmResult => {
    const header = { budat: head.budat, xblnr: head.xblnr, bktxt: head.bktxt };
    if (action === 'A03') return cancelMatDoc(d, shown || doc, header);
    const ok = lines.filter((l) => l.ok);
    if (action === 'A02')
      return ok.length
        ? returnDelivery(
            d,
            doc,
            ok.map((l) => ({ zeile: l.zeile, menge: num(l.menge) })),
            header,
          )
        : postGoods(d, header, []);
    return postGoods(
      d,
      header,
      ok.map((l): GmItem => ({
        bwart,
        matnr: l.matnr,
        menge: num(l.menge),
        lgort: l.lgort,
        umlgo: l.umlgo,
        insmk: l.insmk,
        kostl: l.kostl,
        ebeln: l.ebeln,
        ebelp: l.ebelp,
        aufnr: l.aufnr,
      })),
    );
  };
  const check = (): void => {
    if (dryRun(execute)) message('S', 'Document is O.K.');
  };
  const post = (): void => {
    const r = run(execute);
    if (!r) return;
    message('S', `Material document ${r.mblnr} posted`);
    setLast(r);
    reset(free);
    setDoc('');
    setHead({ ...head, xblnr: '', bktxt: '' });
  };
  const display = action === 'A04';
  const shownDoc = db.matDocs.find((d) => d.mblnr === shown);
  const allOk = lines.length > 0 && lines.every((l) => l.ok);
  const transfer = ['311', '312'].includes(bwart);
  const receipt = action === 'A01';
  const cost = ['201', '202'].includes(bwart);
  const fixedMaterial = !free;
  return (
    <TxFrame
      tcode={tcode}
      title={`${ACTIONS[action].text} ${REFS[ref]}`}
      onSave={display ? undefined : post}
      onEnter={free ? check : load}
      actions={[
        ...(free
          ? []
          : [{ text: 'Load document', icon: 'download', design: 'Emphasized' as const, onClick: load }]),
        ...(display
          ? []
          : [
              { text: 'Check', icon: 'inspection', onClick: check },
              { text: 'Post', icon: 'accept', design: 'Positive' as const, onClick: post },
            ]),
        ...(free ? [{ text: 'Add item', icon: 'add', onClick: () => setLines([...lines, LINE]) }] : []),
        ...(lines.length > 1 && !display && action !== 'A03'
          ? [
              {
                text: allOk ? 'Deselect all' : 'All items OK',
                icon: 'multi-select',
                onClick: () => setLines(lines.map((l) => ({ ...l, ok: !allOk }))),
              },
            ]
          : []),
      ]}
    >
      <Groups>
        <Group title="Transaction">
          <Fld
            f="ACTION"
            kind="select"
            opts={Object.fromEntries(Object.entries(ACTIONS).map(([k, a]) => [k, a.text]))}
            value={action}
            onChange={(a) => {
              setAction(a);
              reset(ACTIONS[a].refs.includes(refKey) ? refKey === 'R10' : ACTIONS[a].refs[0] === 'R10');
              setLast(null);
            }}
          />
          <Fld
            f="REFDOC"
            kind="select"
            opts={Object.fromEntries(refs.map((r) => [r, REFS[r]]))}
            value={ref}
            onChange={(r) => {
              setRef(r);
              setDoc('');
              reset(r === 'R10');
            }}
          />
          {free ? null : (
            <Fld
              f={{ R01: 'EBELN', R02: 'MBLNR', R08: 'AUFNR' }[ref] ?? 'MBLNR'}
              value={doc}
              req
              f4={REF_HELP[ref]}
              onChange={setDoc}
            />
          )}
          {moves.length ? (
            <Fld
              f="BWART"
              kind="select"
              opts={Object.fromEntries(moves.map((m) => [m, MOVEMENTS[m].text]))}
              value={bwart}
              onChange={setMove}
            />
          ) : null}
        </Group>
        {display ? null : (
          <Group title="Header">
            <Fld
              f="BUDAT"
              kind="date"
              value={head.budat}
              req
              onChange={(budat) => setHead({ ...head, budat })}
            />
            <Fld f="LFSNR" value={head.xblnr} onChange={(xblnr) => setHead({ ...head, xblnr })} />
            <Fld f="BKTXT" value={head.bktxt} onChange={(bktxt) => setHead({ ...head, bktxt })} />
          </Group>
        )}
      </Groups>
      {last ? (
        <Group title="Last posting">
          <div className="btns" id="last-posting">
            <Link
              onClick={() => openTx('MIGO', { action: 'A04', doc: last.mblnr })}
            >{`Display material document ${last.mblnr}`}</Link>
            {last.belnr ? (
              <Link
                onClick={() => openTx('FB03', { belnr: last.belnr })}
              >{`Display accounting document ${last.belnr}`}</Link>
            ) : null}
          </div>
        </Group>
      ) : null}
      {shownDoc ? (
        <>
          {action === 'A03' ? (
            <p className="empty">All items of this document will be cancelled. Press Post to continue.</p>
          ) : null}
          <DocumentView doc={shownDoc} />
        </>
      ) : null}
      {lines.length ? (
        <DataTable
          id="migo-items"
          cols={[
            { h: 'OK' },
            { h: 'Line' },
            { h: 'Material', w: fixedMaterial ? 0 : 11 },
            { h: 'Description' },
            { h: 'Quantity', w: 6 },
            { h: 'Unit' },
            ...(fixedMaterial ? [{ h: 'Open', num: true }] : []),
            { h: 'SLoc', w: 6 },
            ...(transfer ? [{ h: 'Receiving SLoc *', w: 7 }] : []),
            ...(receipt ? [{ h: 'Stock type', w: 12 }] : []),
            ...(cost ? [{ h: 'Cost center *', w: 7 }] : []),
            { h: 'Mvt' },
          ]}
          rows={lines.map((l, i) => {
            const consumption = l.ebeln !== '' && l.kostl !== '';
            return [
              <span data-f="ITEMOK">
                <CheckBox
                  checked={l.ok}
                  accessibleName={`Item OK ${i + 1}`}
                  onChange={(e) => set(i, { ok: e.target.checked })}
                />
              </span>,
              String(i + 1),
              fixedMaterial ? (
                l.matnr
              ) : (
                <Fld bare f="MATNR" value={l.matnr} f4="matnr" onChange={(matnr) => set(i, { matnr })} />
              ),
              l.text,
              <Fld bare f="MENGE" kind="num" value={l.menge} onChange={(menge) => set(i, { menge })} />,
              l.meins || matUnit(db, l.matnr),
              ...(fixedMaterial ? [l.open] : []),
              consumption || action === 'A02' ? (
                l.lgort
              ) : (
                <Fld bare f="LGORT" value={l.lgort} f4="lgort" onChange={(lgort) => set(i, { lgort })} />
              ),
              ...(transfer
                ? [<Fld bare f="UMLGO" value={l.umlgo} f4="lgort" onChange={(umlgo) => set(i, { umlgo })} />]
                : []),
              ...(receipt
                ? [
                    consumption ? (
                      `Consumption ${l.kostl}`
                    ) : (
                      <Fld
                        bare
                        f="INSMK"
                        kind="select"
                        opts={STOCK_OPTS}
                        value={l.insmk || 'U'}
                        onChange={(v) => set(i, { insmk: v === 'X' ? 'X' : v === 'S' ? 'S' : '' })}
                      />
                    ),
                  ]
                : []),
              ...(cost
                ? [<Fld bare f="KOSTL" value={l.kostl} f4="kostl" onChange={(kostl) => set(i, { kostl })} />]
                : []),
              bwart,
            ];
          })}
        />
      ) : null}
      {!lines.length && !shownDoc && !last ? (
        <p className="empty">{`Enter a number (F4 for the list) and press Enter. Posting date ${fmtDate(head.budat)}.`}</p>
      ) : null}
    </TxFrame>
  );
}
const STOCK_OPTS = { U: 'Unrestricted-use', X: 'Quality inspection', S: 'Blocked' };
