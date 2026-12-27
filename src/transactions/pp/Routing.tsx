import { useState } from 'react';
import { fail, findRouting, getMaterial, saveRouting } from '../../engine';
import { DataTable, Fld, Group, Groups, Link, num, str, type FldProps, type Row } from '../../shell/kit';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, useDb } from '../../store/store';
import { matText, useOnOpen } from '../common';
import { modeOf, type ScreenProps } from '../types';

const blank = (n: number): Row => ({
  vornr: String(n * 10).padStart(4, '0'),
  arbpl: '',
  steus: 'PP01',
  ltxa1: '',
  bmsch: '1',
  vgw01: '',
  vgw02: '',
  vgw03: '',
});
const isUsed = (r: Row): boolean => Boolean(r.arbpl || r.ltxa1 || r.vgw01 || r.vgw02 || r.vgw03);

export function RoutingEditor({ tcode, params }: ScreenProps) {
  const db = useDb();
  const mode = modeOf(tcode);
  const [matnr, setMatnr] = useState(params.matnr ?? '');
  const [rows, setRows] = useState<Row[] | null>(null);
  const start = (): void => {
    const r = dryRun((d) => {
      const m = getMaterial(d, matnr);
      const old = findRouting(d, matnr);
      if (mode === 'create' && old)
        fail(`Routing group ${old.plnnr} already exists for material ${matnr} (use CA02)`);
      if (mode !== 'create' && !old) fail(`No routing exists for material ${matnr} in plant 1000`);
      if (!['FERT', 'HALB'].includes(m.mtart)) fail(`Routing not allowed for material type ${m.mtart}`);
      return old ?? null;
    });
    if (r === undefined) return;
    setRows(
      r
        ? r.ops.map((o) => ({
            ...o,
            bmsch: str(o.bmsch),
            vgw01: str(o.vgw01),
            vgw02: str(o.vgw02),
            vgw03: str(o.vgw03),
          }))
        : [1, 2, 3].map(blank),
    );
  };
  useOnOpen(() => {
    if (params.matnr && mode !== 'create') start();
  });
  const save = (): void => {
    if (!rows) return;
    const routing = run((d) =>
      saveRouting(
        d,
        matnr,
        rows.filter(isUsed).map((r) => ({
          vornr: r.vornr,
          arbpl: r.arbpl,
          steus: r.steus === 'PP02' ? 'PP02' : 'PP01',
          ltxa1: r.ltxa1,
          bmsch: num(r.bmsch),
          vgw01: num(r.vgw01),
          vgw02: num(r.vgw02),
          vgw03: num(r.vgw03),
        })),
        mode === 'create' ? 'create' : 'change',
      ),
    );
    if (!routing) return;
    message(
      'S',
      mode === 'create'
        ? `Routing was saved with group ${routing.plnnr} and material ${matnr}`
        : `Routing ${routing.plnnr} changed`,
    );
    setRows(null);
    setMatnr('');
  };
  const set = (i: number, patch: Row): void =>
    setRows((old) =>
      (old ?? []).map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        const wc = patch.arbpl ? db.workCenters.find((w) => w.arbpl === patch.arbpl) : undefined;
        return wc ? { ...next, steus: wc.steus, ltxa1: next.ltxa1 || wc.ktext } : next;
      }),
    );
  const verb = { create: 'Create', change: 'Change', display: 'Display' }[mode];
  const ro = mode === 'display';
  const cell = (r: Row, i: number, f: string, key: string, extra: Partial<FldProps> = {}) => (
    <Fld bare f={f} value={r[key]} {...extra} onChange={ro ? undefined : (v) => set(i, { [key]: v })} />
  );
  return (
    <TxFrame
      tcode={tcode}
      title={rows ? `${verb} Routing: Operation Overview` : `${verb} Routing: Initial Screen`}
      onEnter={rows ? undefined : start}
      onBack={rows ? () => setRows(null) : undefined}
      onSave={rows && !ro ? save : undefined}
      actions={
        rows
          ? ro
            ? []
            : [{ text: 'Add item', icon: 'add', onClick: () => setRows([...rows, blank(rows.length + 1)]) }]
          : [{ text: 'Continue', design: 'Emphasized', icon: 'navigation-right-arrow', onClick: start }]
      }
    >
      <Groups>
        <Group title="Routing">
          <Fld
            f="MATNR"
            value={matnr}
            req
            f4="matnr"
            desc={matText(db, matnr)}
            onChange={rows ? undefined : setMatnr}
          />
          <Fld f="WERKS" value="1000" />
          {rows && findRouting(db, matnr) ? (
            <Fld f="PLNNR" value={findRouting(db, matnr)?.plnnr ?? ''} />
          ) : null}
        </Group>
      </Groups>
      {rows ? (
        <DataTable
          cols={[
            { h: 'Operation', w: 5 },
            { h: 'Work center', w: 9 },
            { h: 'Control key', w: 7 },
            { h: 'Description', w: 12 },
            { h: 'Base qty', w: 5 },
            { h: 'Setup min', w: 5 },
            { h: 'Machine min', w: 5 },
            { h: 'Labor min', w: 5 },
            { h: '' },
          ]}
          rows={rows.map((r, i) => [
            cell(r, i, 'VORNR', 'vornr'),
            cell(r, i, 'ARBPL', 'arbpl', { f4: 'arbpl' }),
            cell(r, i, 'STEUS', 'steus', { kind: 'select', opts: { PP01: '', PP02: '' } }),
            cell(r, i, 'LTXA1', 'ltxa1'),
            cell(r, i, 'BMSCH', 'bmsch', { kind: 'num' }),
            cell(r, i, 'VGW01', 'vgw01', { kind: 'num' }),
            cell(r, i, 'VGW02', 'vgw02', { kind: 'num' }),
            cell(r, i, 'VGW03', 'vgw03', { kind: 'num' }),
            ro ? '' : <Link onClick={() => setRows(rows.filter((_, j) => j !== i))}>Delete</Link>,
          ])}
        />
      ) : null}
    </TxFrame>
  );
}
