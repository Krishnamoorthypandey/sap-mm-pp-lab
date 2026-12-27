import { useState } from 'react';
import {
  changeInfoRecord,
  createInfoRecord,
  fail,
  findInfoRecord,
  type InfoRecord as Rec,
} from '../../engine';
import { Fld, Group, Groups, num, str } from '../../shell/kit';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, track, useDb } from '../../store/store';
import { matText, matUnit, supplierText } from '../common';
import { modeOf, type ScreenProps } from '../types';

export function InfoRecord({ tcode, params }: ScreenProps) {
  const db = useDb();
  const mode = modeOf(tcode);
  const [key, setKey] = useState({
    lifnr: params.lifnr ?? '',
    matnr: params.matnr ?? '',
    ekorg: '1000',
    werks: '1000',
  });
  const [form, setForm] = useState<{ infnr: string; netpr: string; aplfz: string; norbm: string } | null>(
    null,
  );
  const next = (): void => {
    const rec = dryRun((d) => {
      if (mode === 'create') {
        // Same checks as when saving, so mistakes show up on the initial screen.
        createInfoRecord(d, { ...key, netpr: 1, aplfz: 1, norbm: 1 });
        return null;
      }
      if (!key.lifnr || !key.matnr) fail('Fill in all required entry fields: Supplier, Material');
      return (
        findInfoRecord(d, key.matnr, key.lifnr) ??
        fail(`Info record for supplier ${key.lifnr} and material ${key.matnr} does not exist`)
      );
    });
    if (rec === undefined) return;
    if (rec)
      setForm({ infnr: rec.infnr, netpr: str(rec.netpr), aplfz: str(rec.aplfz), norbm: str(rec.norbm) });
    else
      setForm({
        infnr: '',
        netpr: '',
        aplfz: str(db.materials.find((m) => m.matnr === key.matnr)?.plifz ?? 0),
        norbm: '1',
      });
    if (mode === 'display') track('me13');
  };
  const save = (): void => {
    if (!form) return;
    const data: Rec = {
      ...key,
      infnr: form.infnr,
      netpr: num(form.netpr),
      aplfz: num(form.aplfz),
      norbm: num(form.norbm),
    };
    const rec = run((d) => (mode === 'create' ? createInfoRecord(d, data) : changeInfoRecord(d, data)));
    if (!rec) return;
    message('S', `Purchasing info record ${rec.infnr} 1000 ${mode === 'create' ? 'created' : 'changed'}`);
    setForm(null);
    setKey({ ...key, matnr: '', lifnr: '' });
  };
  const verb = { create: 'Create', change: 'Change', display: 'Display' }[mode];
  const edit = (k: 'netpr' | 'aplfz' | 'norbm') =>
    mode === 'display' || !form ? undefined : (v: string) => setForm({ ...form, [k]: v });
  const unit = matUnit(db, key.matnr);
  return (
    <TxFrame
      tcode={tcode}
      title={form ? `${verb} Info Record: Purch. Organization Data` : `${verb} Info Record: Initial Screen`}
      onEnter={form ? undefined : next}
      onBack={form ? () => setForm(null) : undefined}
      onSave={form && mode !== 'display' ? save : undefined}
      actions={
        form
          ? []
          : [{ text: 'Continue', design: 'Emphasized', icon: 'navigation-right-arrow', onClick: next }]
      }
    >
      <Groups>
        <Group title="Key">
          <Fld
            f="LIFNR"
            value={key.lifnr}
            req
            f4="lifnr"
            desc={supplierText(db, key.lifnr)}
            onChange={form ? undefined : (lifnr) => setKey({ ...key, lifnr })}
          />
          <Fld
            f="MATNR"
            value={key.matnr}
            req
            f4="matnr"
            desc={matText(db, key.matnr)}
            onChange={form ? undefined : (matnr) => setKey({ ...key, matnr })}
          />
          <Fld
            f="EKORG"
            value={key.ekorg}
            req
            f4="ekorg"
            onChange={form ? undefined : (ekorg) => setKey({ ...key, ekorg })}
          />
          <Fld
            f="WERKS"
            value={key.werks}
            req
            f4="werks"
            onChange={form ? undefined : (werks) => setKey({ ...key, werks })}
          />
          {form?.infnr ? <Fld f="INFNR" value={form.infnr} /> : null}
        </Group>
        {form ? (
          <Group title="Control and conditions">
            <Fld
              f="NETPR"
              kind="num"
              value={form.netpr}
              req
              desc={`INR per ${unit}`}
              onChange={edit('netpr')}
            />
            <Fld f="APLFZ" kind="num" value={form.aplfz} req desc="days" onChange={edit('aplfz')} />
            <Fld f="NORBM" kind="num" value={form.norbm} req desc={unit} onChange={edit('norbm')} />
          </Group>
        ) : null}
      </Groups>
    </TxFrame>
  );
}
