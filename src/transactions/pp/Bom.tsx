import { useState } from 'react';
import { explodeBom, fail, findBom, fmtDate, getMaterial, saveBom, type Db } from '../../engine';
import { Badge, cols, DataTable, Fld, Group, Groups, Link, num, qty, str, type Row } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, track, useDb } from '../../store/store';
import { matText, matUnit, useOnOpen } from '../common';
import { modeOf, type ScreenProps } from '../types';

const POSTP = { L: 'Stock item', N: 'Non-stock item' };
const blank = (n: number): Row => ({
  posnr: String(n * 10).padStart(4, '0'),
  postp: 'L',
  idnrk: '',
  menge: '',
});

export function BomEditor({ tcode, params }: ScreenProps) {
  const db = useDb();
  const mode = modeOf(tcode);
  const [matnr, setMatnr] = useState(params.matnr ?? '');
  const [usage, setUsage] = useState('1');
  const [stage, setStage] = useState(false);
  const [bmeng, setBmeng] = useState('1');
  const [rows, setRows] = useState<Row[]>([]);
  const start = (): void => {
    const ok = dryRun((d) => {
      const m = getMaterial(d, matnr);
      if (usage !== '1') fail(`BOM usage ${usage || '_'} is not defined (use 1 production)`);
      const bom = findBom(d, matnr);
      if (mode === 'create' && bom)
        fail(`BOM already exists for material ${matnr}, plant 1000, usage 1 (use CS02)`);
      if (mode !== 'create' && !bom) fail(`No BOM exists for material ${matnr}, plant 1000, usage 1`);
      if (!['FERT', 'HALB'].includes(m.mtart)) fail(`BOM not allowed for material type ${m.mtart}`);
      return bom ?? null;
    });
    if (ok === undefined) return;
    setBmeng(ok ? str(ok.bmeng) : '1');
    setRows(
      ok
        ? ok.items.map((i) => ({ posnr: i.posnr, postp: i.postp, idnrk: i.idnrk, menge: str(i.menge) }))
        : [1, 2, 3, 4].map(blank),
    );
    setStage(true);
  };
  useOnOpen(() => {
    if (params.matnr && mode !== 'create') start();
  });
  const save = (): void => {
    const bom = run((d) =>
      saveBom(
        d,
        matnr,
        num(bmeng),
        rows
          .filter((r) => r.idnrk)
          .map((r) => ({
            posnr: r.posnr,
            postp: r.postp === 'N' ? 'N' : 'L',
            idnrk: r.idnrk,
            menge: num(r.menge),
          })),
        mode === 'create' ? 'create' : 'change',
      ),
    );
    if (!bom) return;
    message(
      'S',
      mode === 'create'
        ? `Creating BOM for material ${matnr} (BOM ${bom.stlnr})`
        : `BOM for material ${matnr} changed`,
    );
    setStage(false);
    setMatnr('');
  };
  const verb = { create: 'Create', change: 'Change', display: 'Display' }[mode];
  const ro = mode === 'display';
  const set = (i: number, patch: Row): void =>
    setRows((old) => old.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const bom = findBom(db, matnr);
  return (
    <TxFrame
      tcode={tcode}
      title={stage ? `${verb} Material BOM: General Item Overview` : `${verb} Material BOM: Initial Screen`}
      onEnter={stage ? undefined : start}
      onBack={stage ? () => setStage(false) : undefined}
      onSave={stage && !ro ? save : undefined}
      actions={
        stage
          ? [
              ...(ro
                ? []
                : [
                    {
                      text: 'Add item',
                      icon: 'add',
                      onClick: () => setRows([...rows, blank(rows.length + 1)]),
                    },
                  ]),
              ...(mode === 'create'
                ? []
                : [{ text: 'Explode (CS11)', icon: 'org-chart', onClick: () => openTx('CS11', { matnr }) }]),
            ]
          : [{ text: 'Continue', design: 'Emphasized', icon: 'navigation-right-arrow', onClick: start }]
      }
    >
      <Groups>
        <Group title="Bill of material">
          <Fld
            f="MATNR"
            value={matnr}
            req
            f4="matnr"
            desc={matText(db, matnr)}
            onChange={stage ? undefined : setMatnr}
          />
          <Fld f="WERKS" value="1000" />
          <Fld f="STLAN" value={usage} req desc="1 Production" onChange={stage ? undefined : setUsage} />
        </Group>
        {stage ? (
          <Group title="Header">
            <Fld
              f="BMENG"
              kind="num"
              value={bmeng}
              req
              desc={matUnit(db, matnr)}
              onChange={ro ? undefined : setBmeng}
            />
            {bom ? <Fld f="STLAN" label="Valid from" value={fmtDate(bom.datuv)} /> : null}
          </Group>
        ) : null}
      </Groups>
      {stage ? (
        <DataTable
          cols={[
            { h: 'Item', w: 6 },
            { h: 'Category', w: 9 },
            { h: 'Component', w: 11 },
            { h: 'Description' },
            { h: 'Quantity', w: 6 },
            { h: 'Unit' },
            { h: 'Assembly' },
            { h: '' },
          ]}
          rows={rows.map((r, i) => {
            const on = (key: string) => (ro ? undefined : (v: string) => set(i, { [key]: v }));
            return [
              <Fld bare f="POSNR" value={r.posnr} onChange={on('posnr')} />,
              <Fld bare f="POSTP" kind="select" opts={POSTP} value={r.postp} onChange={on('postp')} />,
              <Fld bare f="IDNRK" value={r.idnrk} f4="matnr" onChange={on('idnrk')} />,
              matText(db, r.idnrk),
              <Fld bare f="MENGE" kind="num" value={r.menge} onChange={on('menge')} />,
              matUnit(db, r.idnrk),
              findBom(db, r.idnrk) ? <Badge tone="info">Has BOM</Badge> : '',
              ro ? '' : <Link onClick={() => setRows(rows.filter((_, j) => j !== i))}>Delete</Link>,
            ];
          })}
          empty="No items"
        />
      ) : null}
    </TxFrame>
  );
}

export function BomExplosion({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [form, setForm] = useState({ matnr: params.matnr ?? '', menge: '1' });
  const [used, setUsed] = useState<typeof form | null>(null);
  const exec = (): void => {
    if (!dryRun((d) => (getMaterial(d, form.matnr), explodeBom(d, form.matnr, num(form.menge))))) return;
    setUsed(form);
    track(`cs11:${form.matnr}`);
  };
  const explode = (d: Db) => (used ? explodeBom(d, used.matnr, num(used.menge)) : []);
  const rows = explode(db);
  return (
    <TxFrame tcode={tcode} title="Explode BOM: Level by Level" onExec={exec}>
      <Groups>
        <Group title="Selection">
          <Fld
            f="MATNR"
            value={form.matnr}
            req
            f4="matnr"
            desc={matText(db, form.matnr)}
            onChange={(matnr) => setForm({ ...form, matnr })}
          />
          <Fld f="WERKS" value="1000" />
          <Fld
            f="EMENG"
            kind="num"
            value={form.menge}
            req
            onChange={(menge) => setForm({ ...form, menge })}
          />
        </Group>
      </Groups>
      {used ? (
        <>
          <DataTable
            id="cs11"
            cols={cols(
              'Level|Item|Component|Description|Required quantity>|Unrestricted stock>|Shortage>|Assembly',
            )}
            rows={rows.map((r) => [
              `${'.'.repeat(r.level)}${r.level}`,
              r.posnr,
              r.matnr,
              r.text,
              qty(r.menge, r.meins),
              qty(r.stock, r.meins),
              r.shortage ? (
                <span className="neg">{qty(r.shortage, r.meins)}</span>
              ) : (
                <span className="pos">0</span>
              ),
              r.assembly ? 'X' : '',
            ])}
            onRow={(i) => openTx('MD04', { matnr: rows[i].matnr })}
          />
          <p className="empty">
            Gross explosion: stock of the assemblies does not reduce the quantities below them. MRP does the
            net calculation.
          </p>
        </>
      ) : null}
    </TxFrame>
  );
}
