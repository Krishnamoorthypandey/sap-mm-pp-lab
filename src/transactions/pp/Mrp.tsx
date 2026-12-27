import { useState } from 'react';
import {
  convertPlannedOrder,
  convertToPr,
  EXCEPTIONS,
  fmtDate,
  getMaterial,
  runMrp,
  stockRequirementsList,
  type MrpElement,
  type MrpParams,
  type MrpResultRow,
} from '../../engine';
import { Badge, cols, DataTable, Fld, Group, Groups, Link, qty } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, track, useDb } from '../../store/store';
import { matText, useOnOpen } from '../common';
import type { ScreenProps } from '../types';

const Exceptions = ({ list }: { list: string[] }) => (
  <>
    {list.map((e) => (
      <Badge key={e} tone={e === '96' || e === '07' ? 'bad' : 'warn'}>{`${e} ${EXCEPTIONS[e]}`}</Badge>
    ))}
  </>
);
const SCOPE: Record<string, MrpParams['scope']> = { MD01: 'plant', MD02: 'multi', MD03: 'single' };
const TITLE: Record<string, string> = {
  MD01: 'MRP Run',
  MD02: 'Single-Item, Multi-Level',
  MD03: 'Single-Item, Single-Level',
};

export function MrpRun({ tcode, params }: ScreenProps) {
  const db = useDb();
  const scope = SCOPE[tcode];
  const [matnr, setMatnr] = useState(params.matnr ?? '');
  const [key, setKey] = useState({ processing: 'NETCH', createPr: '1', planningMode: '1', scheduling: '1' });
  const [result, setResult] = useState<MrpResultRow[] | null>(null);
  const exec = (): void => {
    const rows = run((d) =>
      runMrp(d, {
        scope,
        matnr,
        processing: key.processing === 'NEUPL' ? 'NEUPL' : 'NETCH',
        createPr: key.createPr === '3' ? '3' : '1',
        planningMode: key.planningMode === '3' ? '3' : '1',
      }),
    );
    if (!rows) return;
    setResult(rows);
    if (scope === 'multi') track(`md02:${matnr}`);
    const count = rows.reduce((a, r) => a + r.created.length, 0);
    if (!rows.length)
      message(
        'I',
        'No materials with changes since the last run (NETCH). Use NEUPL to plan everything again',
      );
    else
      message(
        'S',
        `MRP finished: ${rows.length} material(s) planned, ${count} procurement proposal(s) created`,
      );
  };
  const created = (result ?? []).flatMap((r) => r.created.map((c) => ({ r, c })));
  return (
    <TxFrame tcode={tcode} title={TITLE[tcode]} onExec={exec}>
      <Groups>
        <Group title="Scope of planning">
          {scope === 'plant' ? null : (
            <Fld f="MATNR" value={matnr} req f4="matnr" desc={matText(db, matnr)} onChange={setMatnr} />
          )}
          <Fld f="WERKS" value="1000" />
        </Group>
        <Group title="MRP control parameters">
          <Fld
            f="VERSL"
            kind="select"
            opts={{ NETCH: 'Net change planning', NEUPL: 'Regenerative planning' }}
            value={key.processing}
            onChange={(processing) => setKey({ ...key, processing })}
          />
          <Fld
            f="BANER"
            kind="select"
            opts={{
              '1': 'Purchase requisitions',
              '2': 'Requisitions in opening period',
              '3': 'Planned orders',
            }}
            value={key.createPr}
            onChange={(createPr) => setKey({ ...key, createPr })}
          />
          <Fld
            f="PLMOD"
            kind="select"
            opts={{ '1': 'Adapt planning data', '3': 'Delete and recreate' }}
            value={key.planningMode}
            onChange={(planningMode) => setKey({ ...key, planningMode })}
          />
          <Fld
            f="TRMPL"
            kind="select"
            opts={{ '1': 'Basic dates', '2': 'Lead time scheduling' }}
            value={key.scheduling}
            onChange={(scheduling) => setKey({ ...key, scheduling })}
          />
        </Group>
      </Groups>
      {result ? (
        <>
          <Group title="Planned materials">
            <DataTable
              id="mrp-result"
              cols={cols(
                'Low-level code|Material|Description|Proposals deleted>|Proposals created>|Exceptions',
              )}
              rows={result.map((r) => [
                String(r.llc).padStart(3, '0'),
                r.matnr,
                r.text,
                r.deleted,
                r.created.length,
                <Exceptions list={r.exc} />,
              ])}
              onRow={(i) => openTx('MD04', { matnr: result[i].matnr })}
            />
          </Group>
          <Group title="New procurement proposals">
            <DataTable
              cols={cols('MRP element|Number|Material|Quantity>|Start|Finish|Exceptions')}
              rows={created.map(({ r, c }) => [
                c.kind,
                c.ref,
                r.matnr,
                qty(c.qty),
                fmtDate(c.start),
                fmtDate(c.finish),
                <Exceptions list={c.exc} />,
              ])}
              empty="All requirements are covered: no proposals necessary"
            />
          </Group>
        </>
      ) : null}
    </TxFrame>
  );
}

const DISPLAY: Partial<Record<MrpElement['kind'], (e: MrpElement, matnr: string) => void>> = {
  IndReq: (_, matnr) => openTx('MD63', { matnr }),
  POitem: (e) => openTx('ME23N', { ebeln: e.ref }),
  PurRqs: (e) => openTx('ME53N', { banfn: e.ref }),
  PrdOrd: (e) => openTx('CO03', { aufnr: e.ref }),
  OrdRes: (e) => openTx('CO03', { aufnr: e.ref }),
};

export function StockRequirements({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [matnr, setMatnr] = useState(params.matnr ?? '');
  const [shown, setShown] = useState('');
  const open = (): void => {
    if (!dryRun((d) => stockRequirementsList(d, matnr))) return;
    setShown(matnr);
    track(`md04:${matnr}`);
  };
  useOnOpen(() => {
    if (params.matnr) open();
  });
  const m = shown ? getMaterial(db, shown) : undefined;
  const rows = shown ? stockRequirementsList(db, shown) : [];
  const convert = (plnum: string): void => {
    const r = run((d) => convertPlannedOrder(d, plnum));
    if (!r) return;
    r.warnings.forEach((w) => message(w.type, w.text));
    message('S', `Order number ${r.order.aufnr} saved (planned order ${plnum} converted)`);
  };
  const toPr = (plnum: string): void => {
    const banfn = run((d) => convertToPr(d, plnum));
    if (banfn) message('S', `Purchase requisition number ${banfn} created from planned order ${plnum}`);
  };
  const action = (e: MrpElement) => {
    if (e.kind === 'PlOrd.')
      return e.planType === 'LA' ? (
        <Link onClick={() => convert(e.ref)}>→ Production order</Link>
      ) : (
        <Link onClick={() => toPr(e.ref)}>→ Purch. req.</Link>
      );
    const show = DISPLAY[e.kind];
    return (
      <span className="btns">
        {e.kind === 'PurRqs' ? (
          <Link onClick={() => openTx('ME21N', { banfn: e.ref, bnfpo: e.refItem })}>→ PO</Link>
        ) : null}
        {show ? <Link onClick={() => show(e, shown)}>Display</Link> : null}
      </span>
    );
  };
  return (
    <TxFrame
      tcode={tcode}
      title={
        shown
          ? `Stock/Requirements List as of ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
          : 'Stock/Requirements List: Initial Screen'
      }
      onEnter={open}
      onBack={shown ? () => setShown('') : undefined}
      actions={[
        { text: 'Display list', icon: 'display', design: shown ? 'Default' : 'Emphasized', onClick: open },
        ...(shown
          ? [
              { text: 'Material', icon: 'product', onClick: () => openTx('MM03', { matnr: shown }) },
              { text: 'Run MRP', icon: 'refresh', onClick: () => openTx('MD02', { matnr: shown }) },
            ]
          : []),
      ]}
    >
      <Groups>
        <Group title="Selection">
          <Fld f="MATNR" value={matnr} req f4="matnr" desc={matText(db, matnr)} onChange={setMatnr} />
          <Fld f="WERKS" value="1000" />
        </Group>
        {m ? (
          <Group title="Planning data">
            <Fld f="DISMM" value={`${m.dismm}${m.dismm === 'VB' ? `, reorder point ${m.minbe}` : ''}`} />
            <Fld
              f="DISLS"
              value={`${m.disls || '–'}${m.disls === 'FX' ? ` ${m.bstfe}` : m.disls === 'HB' ? ` ${m.mabst}` : ''}`}
            />
            <Fld f="BESKZ" value={m.beskz} />
            <Fld
              f="PLIFZ"
              label="Lead time"
              value={m.beskz === 'F' ? `${m.plifz} + ${m.webaz} days` : `${m.dzeit} days in-house`}
            />
          </Group>
        ) : null}
      </Groups>
      {shown ? (
        <DataTable
          id="md04"
          cols={cols(
            'Date|MRP element|MRP element data|Info|Rec./reqd qty>|Available qty>|Exceptions|Action',
          )}
          rows={rows.map((e) => [
            fmtDate(e.date),
            e.kind,
            e.ref ? `${e.ref}${e.refItem ? `/${e.refItem}` : ''}` : '',
            e.text,
            e.kind === 'Stock' ? '' : qty(e.qty),
            <span className={e.avail < 0 ? 'neg' : ''}>{qty(e.avail)}</span>,
            <Exceptions list={e.exc} />,
            action(e),
          ])}
          rowClass={(i) => (i === 0 ? 'strong' : '')}
        />
      ) : null}
    </TxFrame>
  );
}
