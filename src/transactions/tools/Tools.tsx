import { useState } from 'react';
import { fail, fmtDate, TABLES } from '../../engine';
import { DataTable, Fld, Group, Groups, Link, num } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, message, track, useDb } from '../../store/store';
import { AccLines, isoOrDate, useOnOpen } from '../common';
import type { ScreenProps } from '../types';

export function AccountingDocument({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [no, setNo] = useState(params.belnr ?? '');
  const [shown, setShown] = useState('');
  const open = (belnr = no): void => {
    const doc = dryRun((d) => {
      if (!belnr) fail('Fill in all required entry fields: Document number');
      return (
        d.accDocs.find((x) => x.belnr === belnr) ??
        fail(`Document ${belnr} does not exist in company code 1000`)
      );
    });
    if (!doc) return;
    setNo(belnr);
    setShown(belnr);
    track(`fb03:${doc.blart}`);
  };
  useOnOpen(() => {
    if (params.belnr) open();
  });
  const doc = db.accDocs.find((d) => d.belnr === shown);
  const list = [...db.accDocs].reverse().slice(0, 50);
  return (
    <TxFrame
      tcode={tcode}
      title={doc ? 'Display Document: Data Entry View' : 'Display Document: Initial Screen'}
      onEnter={() => open()}
      onBack={doc ? () => setShown('') : undefined}
      actions={[
        {
          text: 'Display document',
          icon: 'display',
          design: doc ? 'Default' : 'Emphasized',
          onClick: () => open(),
        },
        ...(doc
          ? [
              {
                text: 'Source document',
                icon: 'document',
                onClick: () =>
                  doc.awtyp === 'MKPF'
                    ? openTx('MIGO', { action: 'A04', doc: doc.awkey })
                    : openTx('MIR4', { belnr: doc.awkey }),
              },
            ]
          : []),
      ]}
    >
      <Groups>
        <Group title="Document">
          <Fld f="BELNR" value={no} req f4="belnr" onChange={setNo} />
          <Fld f="BUKRS" value="1000" />
          {doc ? (
            <Fld
              f="BELNR"
              label="Document type"
              value={doc.blart}
              desc={{ WE: 'Goods receipt', WA: 'Goods issue / movement', RE: 'Invoice receipt' }[doc.blart]}
            />
          ) : null}
        </Group>
        {doc ? (
          <Group title="Header">
            <Fld f="BUDAT" kind="date" value={doc.budat} />
            <Fld f="BLDAT" kind="date" value={doc.bldat} />
            <Fld f="XBLNR" value={doc.xblnr} />
            <Fld f="MBLNR" label="Source document" value={doc.awkey} />
          </Group>
        ) : null}
      </Groups>
      {doc ? (
        <AccLines lines={doc.lines} />
      ) : (
        <DataTable
          cols={[
            { h: 'Document' },
            { h: 'Type' },
            { h: 'Posting date' },
            { h: 'Source document' },
            { h: 'Reference' },
          ]}
          rows={list.map((d) => [
            <Link onClick={() => open(d.belnr)}>{d.belnr}</Link>,
            d.blart,
            fmtDate(d.budat),
            d.awkey,
            d.xblnr,
          ])}
        />
      )}
    </TxFrame>
  );
}

export function TableBrowser({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [table, setTable] = useState(params.table ?? '');
  const [max, setMax] = useState('200');
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState('');
  const exec = (): void => {
    const name = table.trim();
    if (!name) return message('E', 'Fill in all required entry fields: Table');
    if (!TABLES[name])
      return message('E', `Table ${name} is not available in this lab. Press F4 for the list`);
    setShown(name);
    track(`se16n:${name}`);
  };
  const def = TABLES[shown];
  const words = search.trim().toLowerCase();
  const rows = def
    ? def
        .rows(db)
        .filter((r) => !words || r.join(' ').toLowerCase().includes(words))
        .slice(0, Math.max(1, num(max) || 200))
    : [];
  return (
    <TxFrame
      tcode={tcode}
      title="General Table Display"
      onExec={exec}
      onBack={def ? () => setShown('') : undefined}
    >
      <Groups>
        <Group title="Table">
          <Fld f="TABNAME" value={table} req f4="table" desc={TABLES[table]?.text} onChange={setTable} />
          <Fld f="MAXROWS" kind="num" value={max} onChange={setMax} />
          {def ? <Fld f="TABNAME" label="Filter rows" value={search} onChange={setSearch} /> : null}
        </Group>
      </Groups>
      {def ? (
        <>
          <p className="empty">{`${shown} – ${def.text}: ${rows.length} entries`}</p>
          <DataTable
            id="se16n"
            cols={def.cols.map(([name, label]) => ({
              h: `${name} ${label}`,
              num: rows.length > 0 && typeof rows[0][def.cols.findIndex((c) => c[0] === name)] === 'number',
            }))}
            rows={rows.map((r) => r.map(isoOrDate))}
            empty="No values found"
          />
        </>
      ) : null}
    </TxFrame>
  );
}
