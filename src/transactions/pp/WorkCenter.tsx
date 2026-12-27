import { useState } from 'react';
import { capacityHours, fail, findWorkCenter, saveWorkCenter, type WorkCenter as Wc } from '../../engine';
import { Fld, Group, Groups, num, qty, str, Tabs, type FldProps } from '../../shell/kit';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run } from '../../store/store';
import { useOnOpen } from '../common';
import { modeOf, type ScreenProps } from '../types';

type Form = Record<keyof Wc, string>;
const EMPTY: Form = {
  arbpl: '',
  ktext: '',
  verwe: '0009',
  werks: '1000',
  vgwts: 'SAP1',
  steus: 'PP01',
  begin: '08:00',
  end: '16:00',
  ngrad: '85',
  count: '1',
  kostl: '4100',
  rate: '',
};
const toWc = (f: Form): Wc => ({ ...f, ngrad: num(f.ngrad), count: num(f.count), rate: num(f.rate) });

export function WorkCenter({ tcode, params }: ScreenProps) {
  const mode = modeOf(tcode);
  const [arbpl, setArbpl] = useState(params.arbpl ?? '');
  const [form, setForm] = useState<Form | null>(null);
  const [tab, setTab] = useState('basic');
  const start = (): void => {
    const wc = dryRun((d) => {
      if (mode !== 'create') return findWorkCenter(d, arbpl);
      if (!arbpl) fail('Fill in all required entry fields: Work center');
      if (d.workCenters.some((w) => w.arbpl === arbpl))
        fail(`Work center ${arbpl} already exists in plant 1000`);
      return null;
    });
    if (wc === undefined) return;
    setForm(
      wc ? { ...wc, ngrad: str(wc.ngrad), count: str(wc.count), rate: str(wc.rate) } : { ...EMPTY, arbpl },
    );
    setTab('basic');
  };
  useOnOpen(() => {
    if (params.arbpl) start();
  });
  const save = (): void => {
    if (!form) return;
    const wc = run((d) => saveWorkCenter(d, toWc(form), mode === 'create' ? 'create' : 'change'));
    if (!wc) return;
    message('S', `Work center ${wc.arbpl} ${mode === 'create' ? 'created' : 'changed'} in plant 1000`);
    setForm(null);
    setArbpl('');
  };
  const verb = { create: 'Create', change: 'Change', display: 'Display' }[mode];
  const fld = (f: string, key: keyof Form, extra: Partial<FldProps> = {}) => (
    <Fld
      f={f}
      value={form?.[key] ?? ''}
      {...extra}
      onChange={mode === 'display' || !form ? undefined : (v) => setForm({ ...form, [key]: v })}
    />
  );
  const hours = (): string => {
    try {
      return form ? `${qty(capacityHours(toWc(form)))} h per day` : '';
    } catch {
      return 'Enter valid times';
    }
  };
  return (
    <TxFrame
      tcode={tcode}
      title={form ? `${verb} Work Center ${form.arbpl}` : `${verb} Work Center: Initial Screen`}
      onEnter={form ? undefined : start}
      onBack={form ? () => setForm(null) : undefined}
      onSave={form && mode !== 'display' ? save : undefined}
      actions={
        form
          ? []
          : [{ text: 'Continue', design: 'Emphasized', icon: 'navigation-right-arrow', onClick: start }]
      }
    >
      {form ? (
        <Tabs
          tabs={{
            basic: 'Basic data',
            defaults: 'Default values',
            capacity: 'Capacities',
            costing: 'Costing',
          }}
          value={tab}
          onChange={setTab}
        >
          <Groups>
            {tab === 'basic' ? (
              <Group title="General data">
                {fld('KTEXT', 'ktext', { req: true })}
                {fld('VERWE', 'verwe', {
                  kind: 'select',
                  opts: { '0001': 'Machine', '0003': 'Labor', '0009': 'Production line' },
                })}
                {fld('VGWTS', 'vgwts', { kind: 'select', opts: { SAP1: 'Setup, machine, labor' } })}
              </Group>
            ) : tab === 'defaults' ? (
              <Group title="Operation defaults">
                {fld('STEUS', 'steus', {
                  kind: 'select',
                  opts: { PP01: 'In-house production', PP02: 'External processing' },
                })}
              </Group>
            ) : tab === 'capacity' ? (
              <Group title="Available capacity">
                {fld('BEGZT', 'begin', { req: true })}
                {fld('ENDZT', 'end', { req: true })}
                {fld('NGRAD', 'ngrad', { kind: 'num', req: true, desc: '%' })}
                {fld('AZNOR', 'count', { kind: 'num', req: true })}
                <Fld f="NGRAD" label="Capacity" value={hours()} />
              </Group>
            ) : (
              <Group title="Link to cost center / activity types">
                {fld('KOSTL', 'kostl', { req: true, f4: 'kostl' })}
                {fld('TARIF', 'rate', { kind: 'num', req: true, desc: 'INR per hour' })}
              </Group>
            )}
          </Groups>
        </Tabs>
      ) : (
        <Groups>
          <Group title="Work center">
            <Fld f="WERKS" value="1000" />
            <Fld
              f="ARBPL"
              value={arbpl}
              req
              upper
              f4={mode === 'create' ? undefined : 'arbpl'}
              onChange={setArbpl}
            />
          </Group>
        </Groups>
      )}
    </TxFrame>
  );
}
