import { CheckBox } from '@ui5/webcomponents-react';
import { useState } from 'react';
import {
  BP_ROLES,
  changeSupplier,
  createSupplier,
  findSupplier,
  PAYMENT_TERMS,
  type Supplier,
} from '../../engine';
import { DataTable, Fld, flag, Group, Groups } from '../../shell/kit';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, run, useDb } from '../../store/store';
import type { ScreenProps } from '../types';

const EMPTY: Supplier = {
  lifnr: '',
  name: '',
  street: '',
  city: '',
  country: 'IN',
  roles: ['FLVN00', 'FLVN01'],
  akont: '',
  zterm: 'NT30',
  webre: true,
};

export function BusinessPartner({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [no, setNo] = useState(params.lifnr ?? '');
  const [form, setForm] = useState<Supplier | null>(null);
  const [edit, setEdit] = useState(false);
  const open = (lifnr: string): void => {
    const s = dryRun((d) => findSupplier(d, lifnr));
    if (!s) return;
    setNo(lifnr);
    setForm(s);
    setEdit(false);
  };
  const save = (): void => {
    if (!form) return;
    const isNew = !form.lifnr;
    const s = run((d) => (isNew ? createSupplier(d, form) : changeSupplier(d, form)));
    if (!s) return;
    message('S', isNew ? `Business partner ${s.lifnr} created` : 'Changes have been saved');
    setNo(s.lifnr);
    setForm(s);
    setEdit(false);
  };
  const set = (patch: Partial<Supplier>): void => setForm((f) => (f ? { ...f, ...patch } : f));
  const on = (key: 'name' | 'street' | 'city' | 'country' | 'akont' | 'zterm') =>
    edit ? (v: string) => set({ [key]: v }) : undefined;
  return (
    <TxFrame
      tcode={tcode}
      title={
        form
          ? form.lifnr
            ? `${edit ? 'Change' : 'Display'} Organization: ${form.lifnr}`
            : 'Create Organization'
          : 'Maintain Business Partner'
      }
      onSave={edit ? save : undefined}
      onBack={form ? () => setForm(null) : undefined}
      onEnter={form ? undefined : () => open(no)}
      actions={[
        {
          text: 'Create organization',
          icon: 'add',
          design: form ? 'Default' : 'Emphasized',
          onClick: () => {
            setForm(EMPTY);
            setEdit(true);
          },
        },
        ...(form?.lifnr
          ? [
              {
                text: edit ? 'Display' : 'Change',
                icon: edit ? 'display' : 'edit',
                onClick: () => (edit ? open(form.lifnr) : setEdit(true)),
              },
            ]
          : []),
      ]}
    >
      {form ? (
        <Groups>
          <Group title="BP roles">
            {Object.entries(BP_ROLES).map(([role, text]) => (
              <CheckBox
                key={role}
                text={`${role} ${text}`}
                checked={form.roles.includes(role)}
                disabled={!edit}
                onChange={() =>
                  set({ roles: Object.keys(BP_ROLES).filter((r) => (r === role) !== form.roles.includes(r)) })
                }
              />
            ))}
          </Group>
          <Group title="Address">
            <Fld f="NAME1" value={form.name} req onChange={on('name')} />
            <Fld f="STRAS" value={form.street} onChange={on('street')} />
            <Fld f="ORT01" value={form.city} req onChange={on('city')} />
            <Fld f="LAND1" value={form.country} upper onChange={on('country')} />
          </Group>
          <Group title="Company code 1000 (role FLVN00)">
            <Fld f="AKONT" value={form.akont} req f4="hkont" onChange={on('akont')} />
            <Fld f="ZTERM" kind="select" opts={PAYMENT_TERMS} value={form.zterm} onChange={on('zterm')} />
          </Group>
          <Group title="Purchasing organization 1000 (role FLVN01)">
            <Fld
              f="WEBRE"
              kind="check"
              value={flag(form.webre)}
              onChange={edit ? (v) => set({ webre: v === 'X' }) : undefined}
            />
          </Group>
        </Groups>
      ) : (
        <>
          <Groups>
            <Group title="Open business partner">
              <Fld f="PARTNER" value={no} f4="lifnr" onChange={setNo} />
            </Group>
          </Groups>
          <DataTable
            cols={[{ h: 'Supplier' }, { h: 'Name' }, { h: 'City' }, { h: 'Roles' }]}
            rows={db.suppliers.map((s) => [s.lifnr, s.name, s.city, s.roles.join(', ')])}
            onRow={(i) => open(db.suppliers[i].lifnr)}
          />
        </>
      )}
    </TxFrame>
  );
}
