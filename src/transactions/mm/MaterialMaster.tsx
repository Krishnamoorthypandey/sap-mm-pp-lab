import { CheckBox } from '@ui5/webcomponents-react';
import { useState, type ReactNode } from 'react';
import {
  ALL_VIEWS,
  changeMaterial,
  copyMaterial,
  createMaterial,
  currentPrice,
  emptyMaterial,
  findMaterial,
  getMaterial,
  INDUSTRY_SECTORS,
  LOT_SIZES,
  MATERIAL_GROUPS,
  MATERIAL_TYPES,
  MRP_TYPES,
  PROC_TYPES,
  SPECIAL_PROC,
  UNITS,
  VALUATION_CLASSES,
  VIEWS,
  type Material,
  type View,
} from '../../engine';
import { Fld, flag, Group, Groups, money, num, qty, str, Tabs, type FldProps } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, track, useDb } from '../../store/store';
import { useOnOpen } from '../common';
import { modeOf, type ScreenProps } from '../types';

type Form = Record<keyof Omit<Material, 'views' | 'lbkum' | 'salk3'>, string>;
const NUMBERS = ['webaz', 'minbe', 'bstfe', 'mabst', 'dzeit', 'plifz', 'eisbe', 'stprs', 'verpr'] as const;

const toForm = (m: Material): Form => ({
  ...m,
  rgekz: flag(m.rgekz),
  webaz: str(m.webaz),
  minbe: str(m.minbe),
  bstfe: str(m.bstfe),
  mabst: str(m.mabst),
  dzeit: str(m.dzeit),
  plifz: str(m.plifz),
  eisbe: str(m.eisbe),
  stprs: str(m.stprs),
  verpr: str(m.verpr),
});
const fromForm = (f: Form, base: Material): Material => {
  const next: Material = {
    ...base,
    ...f,
    rgekz: f.rgekz === 'X',
    dismm: f.dismm as Material['dismm'],
    disls: f.disls as Material['disls'],
    beskz: f.beskz as Material['beskz'],
    vprsv: f.vprsv as Material['vprsv'],
    webaz: 0,
    minbe: 0,
    bstfe: 0,
    mabst: 0,
    dzeit: 0,
    plifz: 0,
    eisbe: 0,
    stprs: 0,
    verpr: 0,
  };
  for (const key of NUMBERS) next[key] = num(f[key]);
  return next;
};
const withBlank = (o: Record<string, string>): Record<string, string> => ({ '': '', ...o });

export function MaterialMaster({ tcode, params }: ScreenProps) {
  const db = useDb();
  const mode = modeOf(tcode);
  const [stage, setStage] = useState<'init' | 'views' | 'data'>('init');
  const [head, setHead] = useState({ matnr: params.matnr ?? '', mbrsh: 'M', mtart: 'ROH', ref: '' });
  const [views, setViews] = useState<View[]>([]);
  const [org, setOrg] = useState({ werks: '1000', lgort: '' });
  const [base, setBase] = useState<Material>(() => emptyMaterial());
  const [form, setForm] = useState<Form>(() => toForm(emptyMaterial()));
  const [tab, setTab] = useState<View>('K');
  const existing = findMaterial(db, head.matnr);
  const choices = mode === 'create' ? ALL_VIEWS : (existing?.views ?? []);

  const start = (): void => {
    if (mode !== 'create') {
      const m = dryRun((d) => getMaterial(d, head.matnr));
      if (!m) return;
      setBase(m);
      setForm(toForm(m));
      setViews(m.views);
      setStage('views');
      return;
    }
    const m = dryRun((d) => {
      const known = findMaterial(d, head.matnr);
      if (known) return { material: known, extend: true };
      if (!head.matnr.trim()) getMaterial(d, '');
      const blank = { ...emptyMaterial(head.matnr, head.mtart), mbrsh: head.mbrsh };
      return { material: head.ref ? copyMaterial(d, blank, head.ref) : blank, extend: false };
    });
    if (!m) return;
    if (m.extend) {
      const missing = ALL_VIEWS.filter((v) => !m.material.views.includes(v));
      if (!missing.length)
        return message('E', 'The material is already maintained for this transaction/event');
      message('I', `Material ${head.matnr} already exists and will be extended`);
      setViews(missing);
    } else
      setViews([
        'K',
        'E',
        'D1',
        'D2',
        ...(['HALB', 'FERT'].includes(head.mtart) ? (['A'] as const) : []),
        'B',
      ]);
    setBase(m.material);
    setForm(toForm(m.material));
    setStage('views');
  };
  useOnOpen(() => {
    if (params.matnr && mode !== 'create') start();
  });
  const toData = (): void => {
    if (!views.length) return message('E', 'Select at least one view');
    if (org.werks !== '1000') return message('E', `Plant ${org.werks || '____'} does not exist`);
    if (org.lgort && mode === 'create') setForm({ ...form, lgpro: org.lgort });
    setTab(views[0]);
    setStage('data');
    if (mode === 'display') track(`mm03:${head.matnr}`);
  };
  const save = (): void => {
    if (mode === 'create') {
      const r = run((d) => createMaterial(d, fromForm(form, base), views));
      if (!r) return;
      message('S', `Material ${r.material.matnr} ${r.extended ? 'extended' : 'created'}`);
    } else {
      const m = run((d) => changeMaterial(d, fromForm(form, base)));
      if (!m) return;
      message('S', `Material ${m.matnr} changed`);
    }
    setHead({ ...head, matnr: '', ref: '' });
    setStage('init');
  };

  const ro = mode === 'display';
  const extending = mode === 'create' && existing !== undefined;
  const fld = (f: keyof Form, extra: Partial<FldProps> = {}) => (
    <Fld
      f={f.toUpperCase()}
      value={form[f]}
      kind={(NUMBERS as readonly string[]).includes(f) ? 'num' : undefined}
      {...extra}
      onChange={ro ? undefined : (v) => setForm((old) => ({ ...old, [f]: v }))}
    />
  );
  const fixed = (f: string, value: string) => <Fld f={f} value={value} />;
  const sel = (f: keyof Form, opts: Record<string, string>, req = false) =>
    fld(f, { kind: 'select', opts: withBlank(opts), req });

  const TAB: Record<View, ReactNode> = {
    K: (
      <Groups>
        <Group title="General data">
          {fld('maktx', { req: true })}
          {extending ? fixed('MEINS', form.meins) : sel('meins', UNITS, true)}
          {fld('matkl', { req: true, f4: 'matkl', desc: MATERIAL_GROUPS[form.matkl] })}
          {fixed('MTART', `${form.mtart} ${MATERIAL_TYPES[form.mtart] ?? ''}`)}
          {fixed('MBRSH', `${form.mbrsh} ${INDUSTRY_SECTORS[form.mbrsh] ?? ''}`)}
        </Group>
      </Groups>
    ),
    E: (
      <Groups>
        <Group title="Purchasing data">
          {fld('ekgrp', { req: true, f4: 'ekgrp' })}
          {fld('webaz', { desc: 'days' })}
          {fixed('MEINS', form.meins)}
        </Group>
      </Groups>
    ),
    D1: (
      <Groups>
        <Group title="MRP procedure">
          {sel('dismm', MRP_TYPES, true)}
          {fld('dispo', { f4: 'dispo', req: form.dismm !== 'ND' })}
          {fld('minbe', { req: form.dismm === 'VB', desc: form.meins })}
        </Group>
        <Group title="Lot size data">
          {sel('disls', LOT_SIZES, form.dismm !== 'ND')}
          {fld('bstfe', { req: form.disls === 'FX', desc: form.meins })}
          {fld('mabst', { req: form.disls === 'HB', desc: form.meins })}
        </Group>
      </Groups>
    ),
    D2: (
      <Groups>
        <Group title="Procurement">
          {sel('beskz', PROC_TYPES, true)}
          {sel('sobsl', SPECIAL_PROC)}
          {fld('rgekz', { kind: 'check' })}
          {fld('lgpro', { f4: 'lgort', req: true })}
        </Group>
        <Group title="Scheduling and net requirements">
          {fld('dzeit', { req: form.beskz !== 'F', desc: 'days' })}
          {fld('plifz', { req: form.beskz === 'F', desc: 'days' })}
          {fld('webaz', { desc: 'days' })}
          {fld('eisbe', { desc: form.meins })}
        </Group>
      </Groups>
    ),
    A: (
      <Groups>
        <Group title="Work scheduling">
          {fld('fevor', { f4: 'fevor', req: true })}
          {fld('dzeit', { desc: 'days' })}
          {fld('lgpro', { f4: 'lgort' })}
        </Group>
      </Groups>
    ),
    B: (
      <Groups>
        <Group title="Current valuation">
          {fld('bklas', {
            kind: 'select',
            req: true,
            opts: withBlank(
              Object.fromEntries(Object.entries(VALUATION_CLASSES).map(([k, v]) => [k, v.text])),
            ),
          })}
          {sel('vprsv', { S: 'Standard price', V: 'Moving average price' }, true)}
          {fld('stprs', { req: form.vprsv === 'S', desc: 'INR' })}
          {fld('verpr', { req: form.vprsv === 'V', desc: 'INR' })}
        </Group>
        <Group title="Stock value">
          <Fld f="LBKUM" value={qty(base.lbkum, base.meins)} />
          <Fld f="SALK3" value={`${money(base.salk3)} INR`} />
          <Fld
            f="VERPR"
            label="Average value per unit"
            value={`${money(base.lbkum ? base.salk3 / base.lbkum : currentPrice(base))} INR`}
          />
        </Group>
      </Groups>
    ),
  };
  const verb = { create: 'Create', change: 'Change', display: 'Display' }[mode];
  return (
    <TxFrame
      tcode={tcode}
      title={stage === 'init' ? `${verb} Material (Initial Screen)` : `${verb} Material ${head.matnr}`}
      onEnter={stage === 'init' ? start : stage === 'views' ? toData : undefined}
      onSave={stage === 'data' && !ro ? save : undefined}
      onBack={stage === 'init' ? undefined : () => setStage(stage === 'data' ? 'views' : 'init')}
      actions={
        stage === 'init'
          ? [{ text: 'Select views', icon: 'navigation-right-arrow', design: 'Emphasized', onClick: start }]
          : stage === 'views'
            ? [
                { text: 'Continue', icon: 'navigation-right-arrow', design: 'Emphasized', onClick: toData },
                {
                  text: 'Select all',
                  onClick: () => setViews(choices.filter((v) => !(extending && existing?.views.includes(v)))),
                },
              ]
            : [
                {
                  text: 'Stock overview',
                  icon: 'inventory',
                  onClick: () => openTx('MMBE', { matnr: head.matnr }),
                },
              ]
      }
    >
      {stage === 'init' ? (
        <Groups>
          <Group title="Material">
            <Fld
              f="MATNR"
              value={head.matnr}
              req
              upper
              f4={mode === 'create' ? undefined : 'matnr'}
              onChange={(matnr) => setHead({ ...head, matnr })}
            />
            {mode === 'create' ? (
              <>
                <Fld
                  f="MBRSH"
                  kind="select"
                  opts={INDUSTRY_SECTORS}
                  value={head.mbrsh}
                  onChange={(mbrsh) => setHead({ ...head, mbrsh })}
                />
                <Fld
                  f="MTART"
                  kind="select"
                  req
                  opts={MATERIAL_TYPES}
                  value={head.mtart}
                  onChange={(mtart) => setHead({ ...head, mtart })}
                />
              </>
            ) : null}
          </Group>
          {mode === 'create' ? (
            <Group title="Copy from">
              <Fld f="REFMAT" value={head.ref} f4="matnr" onChange={(ref) => setHead({ ...head, ref })} />
            </Group>
          ) : null}
        </Groups>
      ) : stage === 'views' ? (
        <Groups>
          <Group title="Select view(s)">
            {choices.map((v) => {
              const maintained = extending && existing?.views.includes(v);
              return (
                <div key={v} data-view={v}>
                  <CheckBox
                    text={`${VIEWS[v]}${maintained ? ' (already maintained)' : ''}`}
                    checked={views.includes(v)}
                    disabled={maintained}
                    onChange={() =>
                      setViews(ALL_VIEWS.filter((x) => (x === v ? !views.includes(v) : views.includes(x))))
                    }
                  />
                </div>
              );
            })}
          </Group>
          <Group title="Organizational levels">
            <Fld f="WERKS" value={org.werks} f4="werks" req onChange={(werks) => setOrg({ ...org, werks })} />
            <Fld f="LGORT" value={org.lgort} f4="lgort" onChange={(lgort) => setOrg({ ...org, lgort })} />
          </Group>
        </Groups>
      ) : (
        <Tabs
          tabs={Object.fromEntries(views.map((v) => [v, VIEWS[v]]))}
          value={tab}
          onChange={(k) => setTab(k as View)}
        >
          {TAB[tab]}
        </Tabs>
      )}
    </TxFrame>
  );
}
