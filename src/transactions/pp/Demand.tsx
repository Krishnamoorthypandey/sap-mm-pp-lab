import { useState } from 'react';
import { addDays, fail, fmtDate, getMaterial, pirBuckets, savePir } from '../../engine';
import { DataTable, Fld, Group, Groups, num, str } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, useDb } from '../../store/store';
import { matText, useOnOpen } from '../common';
import { modeOf, type ScreenProps } from '../types';

const bucketText = (period: 'M' | 'W', date: string): string =>
  period === 'M'
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : `${fmtDate(date)} – ${fmtDate(addDays(date, 6))}`;

export function Demand({ tcode, params }: ScreenProps) {
  const db = useDb();
  const mode = modeOf(tcode);
  const [matnr, setMatnr] = useState(params.matnr ?? '');
  const [period, setPeriod] = useState<'M' | 'W'>('M');
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const start = (): void => {
    const pir = dryRun((d) => {
      const m = getMaterial(d, matnr);
      if (!m.views.includes('D1') || !m.dismm)
        fail(`MRP data not maintained for material ${matnr} in plant 1000`);
      if (m.dismm === 'ND') fail(`Material ${matnr} is not planned (MRP type ND)`);
      const old = d.pirs.find((p) => p.matnr === matnr);
      if (mode === 'create' && old)
        fail(`Planned independent requirements already exist for ${matnr}, version 00 (use MD62)`);
      if (mode !== 'create' && !old) fail(`No planned independent requirements exist for material ${matnr}`);
      return old ?? null;
    });
    if (pir === undefined) return;
    if (pir) setPeriod(pir.period);
    setValues(Object.fromEntries((pir?.entries ?? []).map((e) => [e.date, str(e.qty)])));
  };
  useOnOpen(() => {
    if (params.matnr && mode !== 'create') start();
  });
  const buckets = pirBuckets(period);
  const save = (): void => {
    if (!values) return;
    const known = [...new Set([...Object.keys(values), ...buckets])].sort();
    const ok = run((d) =>
      savePir(
        d,
        matnr,
        period,
        known.map((date) => ({ date, qty: num(values[date]) })),
        mode === 'create' ? 'create' : 'change',
      ),
    );
    if (!ok) return;
    message('S', `Planned independent requirements for ${matnr} saved. Run MRP (MD02) next`);
    setValues(null);
  };
  const verb = { create: 'Create', change: 'Change', display: 'Display' }[mode];
  const total = buckets.reduce((a, b) => a + num(values?.[b]), 0);
  return (
    <TxFrame
      tcode={tcode}
      title={`${verb} Planned Independent Requirements${values ? ': Planning Table' : ': Initial Screen'}`}
      onEnter={values ? undefined : start}
      onBack={values ? () => setValues(null) : undefined}
      onSave={values && mode !== 'display' ? save : undefined}
      actions={
        values
          ? [{ text: 'Stock/requirements list', icon: 'lead', onClick: () => openTx('MD04', { matnr }) }]
          : [{ text: 'Continue', design: 'Emphasized', icon: 'navigation-right-arrow', onClick: start }]
      }
    >
      <Groups>
        <Group title="Planned independent requirements for">
          <Fld
            f="MATNR"
            value={matnr}
            req
            f4="matnr"
            desc={matText(db, matnr)}
            onChange={values ? undefined : setMatnr}
          />
          <Fld f="WERKS" value="1000" />
        </Group>
        <Group title="Define version and horizon">
          <Fld f="VERSB" value="00 Requirements plan (active)" />
          <Fld f="BEDAE" value="LSF Make-to-stock production" />
          <Fld
            f="ENTLI"
            kind="select"
            opts={{ M: 'Monthly', W: 'Weekly' }}
            value={period}
            onChange={values || mode !== 'create' ? undefined : (v) => setPeriod(v === 'W' ? 'W' : 'M')}
          />
        </Group>
      </Groups>
      {values ? (
        <DataTable
          id="pir"
          cols={[{ h: 'Period' }, { h: 'Requirement date' }, { h: 'Planned quantity', w: 8 }]}
          rows={buckets.map((b, i) => [
            bucketText(period, b),
            i === 0 ? 'today (current period)' : fmtDate(b),
            <Fld
              bare
              f="PLNMG"
              kind="num"
              value={values[b] ?? ''}
              onChange={mode === 'display' ? undefined : (v) => setValues({ ...values, [b]: v })}
            />,
          ])}
          foot={['Total', '', String(total)]}
        />
      ) : null}
    </TxFrame>
  );
}
