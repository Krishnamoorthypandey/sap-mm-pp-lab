import { useState } from 'react';
import {
  COMPANY,
  CLIENT,
  fmtDate,
  getMaterial,
  onOrderQty,
  PLANT,
  reservedQty,
  SLOCS,
  totalStock,
  warehouseStock,
  type StockRow,
} from '../../engine';
import { Badge, cols, DataTable, Fld, Group, Groups, money, qty } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { dryRun, track, useDb } from '../../store/store';
import { matText, useOnOpen } from '../common';
import type { ScreenProps } from '../types';

export function StockOverview({ tcode, params }: ScreenProps) {
  const db = useDb();
  const [matnr, setMatnr] = useState(params.matnr ?? '');
  const [shown, setShown] = useState('');
  const open = (): void => {
    if (!dryRun((d) => getMaterial(d, matnr))) return;
    setShown(matnr);
    track(`mmbe:${matnr}`);
  };
  useOnOpen(() => {
    if (params.matnr) open();
  });
  const m = db.materials.find((x) => x.matnr === shown);
  const total = totalStock(db, shown);
  const onOrder = onOrderQty(db, shown);
  const reserved = reservedQty(db, shown);
  const level = (n: number, text: string): string => `${'\u2003'.repeat(n)}${text}`;
  const values = (s: Pick<StockRow, 'labst' | 'insme' | 'speme'>): string[] => [
    qty(s.labst),
    qty(s.insme),
    qty(s.speme),
  ];
  const sums = [...values(total), qty(onOrder), qty(reserved)];
  return (
    <TxFrame
      tcode={tcode}
      title="Stock Overview: Company Code/Plant/Storage Location/Batch"
      onExec={open}
      onBack={m ? () => setShown('') : undefined}
    >
      <Groups>
        <Group title="Database selections">
          <Fld f="MATNR" value={matnr} f4="matnr" req onChange={setMatnr} desc={matText(db, matnr)} />
          <Fld f="WERKS" value="1000" />
        </Group>
        {m ? (
          <Group title="Material">
            <Fld f="MTART" value={m.mtart} />
            <Fld f="MEINS" value={m.meins} />
          </Group>
        ) : null}
      </Groups>
      {m ? (
        <DataTable
          id="mmbe"
          cols={cols(
            'Client / company code / plant / storage location|Unrestricted use>|Quality inspection>|Blocked>|On order>|Reserved>',
          )}
          rows={[
            [level(0, `Client ${CLIENT}`), ...sums],
            [level(1, `${COMPANY.bukrs} ${COMPANY.butxt}`), ...sums],
            [level(2, `${PLANT.werks} ${PLANT.name1}`), ...sums],
            ...SLOCS.map((s) => {
              const row = db.stock.find((x) => x.matnr === shown && x.lgort === s.lgort);
              return [
                level(3, `${s.lgort} ${s.lgobe}`),
                ...values(row ?? { labst: 0, insme: 0, speme: 0 }),
                '',
                '',
              ];
            }),
          ]}
          rowClass={(i) => (i < 3 ? 'strong' : '')}
        />
      ) : null}
    </TxFrame>
  );
}

export function WarehouseStock({ tcode }: ScreenProps) {
  const db = useDb();
  const [filter, setFilter] = useState({ matnr: '', lgort: '' });
  const [used, setUsed] = useState<typeof filter | null>(null);
  const rows = used ? warehouseStock(db, used.matnr, used.lgort) : [];
  return (
    <TxFrame
      tcode={tcode}
      title="Display Warehouse Stocks of Material"
      onExec={() => {
        setUsed(filter);
        track('mb52');
      }}
    >
      <Groups>
        <Group title="Database selections">
          <Fld
            f="MATNR"
            value={filter.matnr}
            f4="matnr"
            onChange={(matnr) => setFilter({ ...filter, matnr })}
          />
          <Fld f="WERKS" value="1000" />
          <Fld
            f="LGORT"
            value={filter.lgort}
            f4="lgort"
            onChange={(lgort) => setFilter({ ...filter, lgort })}
          />
        </Group>
      </Groups>
      {used ? (
        <DataTable
          cols={cols(
            'Material|Description|SLoc|Storage location|Unrestricted>|In quality insp.>|Blocked>|Unit|Value INR>',
          )}
          rows={rows.map((r) => [
            r.matnr,
            r.text,
            r.lgort,
            r.sloc,
            qty(r.labst),
            qty(r.insme),
            qty(r.speme),
            r.meins,
            money(r.value),
          ])}
          foot={['Total', '', '', '', '', '', '', '', money(rows.reduce((a, r) => a + r.value, 0))]}
          onRow={(i) => openTx('MMBE', { matnr: rows[i].matnr })}
          empty="No stock found for the selection"
        />
      ) : null}
    </TxFrame>
  );
}

export function MaterialDocuments({ tcode }: ScreenProps) {
  const db = useDb();
  const [filter, setFilter] = useState({ matnr: '', lgort: '', bwart: '', from: '', to: '' });
  const [used, setUsed] = useState<typeof filter | null>(null);
  const rows = used
    ? [...db.matDocs]
        .reverse()
        .flatMap((d) => d.items.map((i) => ({ d, i })))
        .filter(
          ({ d, i }) =>
            (!used.matnr || i.matnr === used.matnr) &&
            (!used.lgort || i.lgort === used.lgort || i.umlgo === used.lgort) &&
            (!used.bwart || i.bwart === used.bwart) &&
            (!used.from || d.budat >= used.from) &&
            (!used.to || d.budat <= used.to),
        )
    : [];
  const set = (patch: Partial<typeof filter>): void => setFilter({ ...filter, ...patch });
  return (
    <TxFrame
      tcode={tcode}
      title="Material Document List"
      onExec={() => {
        setUsed(filter);
        track('mb51');
      }}
    >
      <Groups>
        <Group title="Item data">
          <Fld f="MATNR" value={filter.matnr} f4="matnr" onChange={(matnr) => set({ matnr })} />
          <Fld f="LGORT" value={filter.lgort} f4="lgort" onChange={(lgort) => set({ lgort })} />
          <Fld f="BWART" value={filter.bwart} onChange={(bwart) => set({ bwart })} />
        </Group>
        <Group title="Header data">
          <Fld
            f="BUDAT"
            label="Posting date from"
            kind="date"
            value={filter.from}
            onChange={(from) => set({ from })}
          />
          <Fld
            f="BUDAT"
            label="Posting date to"
            kind="date"
            value={filter.to}
            onChange={(to) => set({ to })}
          />
        </Group>
      </Groups>
      {used ? (
        <DataTable
          cols={cols(
            'Material doc.|Item|Posting date|Mvt|Material|SLoc|Quantity>|Amount INR>|Purchase order|Order|Status',
          )}
          rows={rows.map(({ d, i }) => [
            d.mblnr,
            i.zeile,
            fmtDate(d.budat),
            i.bwart,
            i.matnr,
            i.umlgo ? `${i.lgort} → ${i.umlgo}` : i.lgort,
            `${i.shkzg === 'H' ? '−' : ''}${qty(i.menge, i.meins)}`,
            i.dmbtr ? money(i.dmbtr) : '',
            i.ebeln,
            i.aufnr,
            d.cancelledBy ? (
              <Badge tone="warn">Cancelled</Badge>
            ) : d.cancels ? (
              <Badge tone="info">Reversal</Badge>
            ) : (
              ''
            ),
          ])}
          onRow={(n) => openTx('MIGO', { action: 'A04', doc: rows[n].d.mblnr })}
          empty="No material documents found"
        />
      ) : null}
    </TxFrame>
  );
}
