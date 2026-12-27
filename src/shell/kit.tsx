/** Building blocks of the transaction screens: fields, groups, tables, tabs. */
import {
  CheckBox,
  DatePicker,
  Icon,
  Input,
  Option,
  Select,
  Tab,
  TabContainer,
  type InputDomRef,
  type Ui5CustomEvent,
} from '@ui5/webcomponents-react';
import '@ui5/webcomponents-icons/dist/value-help.js';
import type { KeyboardEvent, ReactNode } from 'react';
import { fmtDate, fmtNum, fmtQty, isDate } from '../engine';
import { FIELD_HELP } from './fieldHelp';
import { openDialog } from './ui';

export type Row = Record<string, string>;
export const num = (s: string | undefined): number => (s?.trim() ? Number(s.replace(/,/g, '')) : 0);
export const str = (n: number): string => (n ? String(n) : '');
export const flag = (b: boolean): string => (b ? 'X' : '');

export interface FldProps {
  /** Technical field name; drives label, F1 help and test hooks. */
  f: string;
  value: string;
  onChange?: (value: string) => void;
  label?: string;
  kind?: 'text' | 'num' | 'date' | 'check' | 'select';
  opts?: Record<string, string>;
  /** Value help id; defaults to none. */
  f4?: string;
  upper?: boolean;
  req?: boolean;
  desc?: ReactNode;
  /** Only the control, for table cells. */
  bare?: boolean;
  onEnter?: () => void;
}

const optionText = (key: string, text: string): string => (key ? `${key} ${text}`.trim() : text);

export function Fld(p: FldProps) {
  const label = p.label ?? FIELD_HELP[p.f]?.label ?? p.f;
  const ro = !p.onChange;
  const change = p.onChange ?? (() => undefined);
  const help4 = p.f4;
  const showF4 = (): void => {
    if (help4 && !ro) openDialog({ kind: 'f4', help: help4, pick: change });
  };
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'F1') {
      e.preventDefault();
      e.stopPropagation();
      openDialog({ kind: 'f1', field: p.f });
    }
    if (e.key === 'F4' && help4) {
      e.preventDefault();
      e.stopPropagation();
      showF4();
    }
  };
  const text = (v: string): void => change(p.upper || help4 ? v.toUpperCase() : v);
  let control: ReactNode;
  if (p.kind === 'check')
    control = (
      <CheckBox
        checked={p.value === 'X'}
        disabled={ro}
        accessibleName={label}
        onChange={(e) => change(e.target.checked ? 'X' : '')}
      />
    );
  else if (ro)
    control = (
      <span className="ro" title={p.value}>
        {p.kind === 'date'
          ? fmtDate(p.value)
          : p.kind === 'select'
            ? optionText(p.value, p.opts?.[p.value] ?? '')
            : p.value || '\u00a0'}
      </span>
    );
  else if (p.kind === 'select')
    control = (
      <Select
        value={p.value}
        accessibleName={label}
        required={p.req}
        onChange={(e) => change(e.detail.selectedOption.getAttribute('data-key') ?? '')}
      >
        {Object.entries(p.opts ?? {}).map(([key, t]) => (
          <Option key={key} value={key} data-key={key} selected={key === p.value}>
            {optionText(key, t)}
          </Option>
        ))}
      </Select>
    );
  else if (p.kind === 'date')
    control = (
      <DatePicker
        value={isDate(p.value) ? fmtDate(p.value) : p.value}
        formatPattern="dd.MM.yyyy"
        placeholder="dd.mm.yyyy"
        accessibleName={label}
        required={p.req}
        onChange={(e) => {
          const parts = e.detail.value.split('.');
          const iso =
            parts.length === 3
              ? `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`
              : e.detail.value;
          change(iso);
        }}
      />
    );
  else
    control = (
      <Input
        value={p.value}
        type={p.kind === 'num' ? 'Number' : 'Text'}
        accessibleName={label}
        required={p.req}
        onInput={(e: Ui5CustomEvent<InputDomRef>) => text(e.target.value)}
        icon={
          help4 ? (
            <Icon name="value-help" mode="Interactive" accessibleName={`F4 ${label}`} onClick={showF4} />
          ) : undefined
        }
      />
    );
  if (p.bare)
    return (
      <span className="cell" data-f={p.f} onKeyDown={onKey}>
        {control}
      </span>
    );
  return (
    <div className="fld" data-f={p.f} onKeyDown={onKey}>
      <button
        type="button"
        className="fld-label"
        title="F1 help"
        onClick={() => openDialog({ kind: 'f1', field: p.f })}
      >
        {label}
        {p.req && !ro ? <span className="req">*</span> : null}
      </button>
      <div className="fld-control">
        {control}
        {p.desc ? <span className="fld-desc">{p.desc}</span> : null}
      </div>
    </div>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="group">
      <h3>{title}</h3>
      <div className="group-body">{children}</div>
    </section>
  );
}
export const Groups = ({ children }: { children: ReactNode }) => <div className="groups">{children}</div>;

export interface Col {
  h: string;
  num?: boolean;
  /** Minimum width in rem, for editable columns. */
  w?: number;
}
/** "Material|Quantity>" → columns; ">" marks a right-aligned number column. */
export const cols = (spec: string): Col[] =>
  spec.split('|').map((s) => ({ h: s.replace('>', ''), num: s.endsWith('>') }));

export interface TableProps {
  cols: Col[];
  rows: ReactNode[][];
  onRow?: (index: number) => void;
  rowClass?: (index: number) => string;
  foot?: ReactNode[];
  empty?: string;
  id?: string;
}
export function DataTable({ cols: c, rows, onRow, rowClass, foot, empty, id }: TableProps) {
  if (!rows.length) return <p className="empty">{empty ?? 'No data found'}</p>;
  const cls = (i: number): string | undefined => (c[i]?.num ? 'n' : undefined);
  return (
    <div className="tbl" id={id} tabIndex={0} role="region" aria-label="Table, scrolls sideways">
      <table>
        <thead>
          <tr>
            {c.map((x, i) => (
              <th key={i} className={cls(i)} style={x.w ? { minWidth: `${x.w}rem` } : undefined}>
                {x.h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={i}
              className={`${rowClass?.(i) ?? ''}${onRow ? ' click' : ''}`}
              tabIndex={onRow ? 0 : undefined}
              onClick={onRow ? () => onRow(i) : undefined}
              onKeyDown={onRow ? (e) => e.key === 'Enter' && onRow(i) : undefined}
            >
              {r.map((cell, j) => (
                <td key={j} className={cls(j)}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot ? (
          <tfoot>
            <tr>
              {foot.map((x, i) => (
                <td key={i} className={cls(i)}>
                  {x}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

/** IconTabBar: only the selected tab is rendered. */
export function Tabs(p: {
  tabs: Record<string, string>;
  value: string;
  onChange: (key: string) => void;
  children: ReactNode;
}) {
  return (
    <TabContainer
      onTabSelect={(e) => p.onChange(Object.keys(p.tabs)[e.detail.tabIndex])}
      contentBackgroundDesign="Transparent"
    >
      {Object.entries(p.tabs).map(([key, text]) => (
        <Tab key={key} text={text} selected={key === p.value} data-tab={key}>
          {key === p.value ? p.children : null}
        </Tab>
      ))}
    </TabContainer>
  );
}

export const Link = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    className="link"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
  >
    {children}
  </button>
);
export const Badge = ({
  tone,
  children,
}: {
  tone: 'good' | 'bad' | 'warn' | 'info' | 'plain';
  children: ReactNode;
}) => <span className={`badge ${tone}`}>{children}</span>;
export const money = (n: number): string => fmtNum(n);
export const qty = (n: number, unit = ''): string => `${fmtQty(n)}${unit ? ` ${unit}` : ''}`;
export { fmtDate };
