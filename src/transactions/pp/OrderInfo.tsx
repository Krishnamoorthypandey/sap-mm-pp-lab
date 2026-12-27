import { useState } from 'react';
import { fmtDate, operationStatus, orderStatus } from '../../engine';
import { cols, DataTable, Fld, Group, Groups, qty } from '../../shell/kit';
import { openTx } from '../../shell/ui';
import { TxFrame } from '../../shell/TxFrame';
import { useDb } from '../../store/store';
import { matText } from '../common';
import type { ScreenProps } from '../types';

const LISTS = { H: 'Order headers', C: 'Components', O: 'Operations' };

export function OrderInfoSystem({ tcode }: ScreenProps) {
  const db = useDb();
  const [filter, setFilter] = useState({ list: 'H', matnr: '', open: '' });
  const [used, setUsed] = useState<typeof filter | null>(filter);
  const orders = used
    ? db.prodOrders.filter((o) => (!used.matnr || o.matnr === used.matnr) && (!used.open || !o.teco))
    : [];
  const comps = orders.flatMap((o) => o.comps.map((c) => ({ o, c })));
  const ops = orders.flatMap((o) => o.ops.map((p) => ({ o, p })));
  const show = (aufnr: string): void => openTx('CO03', { aufnr });
  const empty = 'No production orders found';
  return (
    <TxFrame tcode={tcode} title="Production Order Information System" onExec={() => setUsed(filter)}>
      <Groups>
        <Group title="Selection">
          <Fld
            f="LISTTYPE"
            kind="select"
            opts={LISTS}
            value={filter.list}
            onChange={(list) => setFilter({ ...filter, list })}
          />
          <Fld
            f="MATNR"
            value={filter.matnr}
            f4="matnr"
            onChange={(matnr) => setFilter({ ...filter, matnr })}
          />
          <Fld
            f="SELMOD"
            label="Exclude TECO orders"
            kind="check"
            value={filter.open}
            onChange={(open) => setFilter({ ...filter, open })}
          />
        </Group>
      </Groups>
      {used?.list === 'C' ? (
        <DataTable
          cols={cols('Order|Item|Component|Description|Required>|Withdrawn>|Requirement date|SLoc|Backflush')}
          rows={comps.map(({ o, c }) => [
            o.aufnr,
            c.rspos,
            c.matnr,
            matText(db, c.matnr),
            qty(c.bdmng, c.meins),
            qty(c.enmng, c.meins),
            fmtDate(o.gstrp),
            c.lgort,
            c.rgekz ? 'X' : '',
          ])}
          onRow={(i) => show(comps[i].o.aufnr)}
          empty={empty}
        />
      ) : used?.list === 'O' ? (
        <DataTable
          cols={cols('Order|Operation|Work center|Description|Order quantity>|Yield>|Scrap>|Status')}
          rows={ops.map(({ o, p }) => [
            o.aufnr,
            p.vornr,
            p.arbpl,
            p.ltxa1,
            qty(o.gamng),
            qty(p.lmnga),
            qty(p.xmnga),
            operationStatus(p),
          ])}
          onRow={(i) => show(ops[i].o.aufnr)}
          empty={empty}
        />
      ) : used ? (
        <DataTable
          cols={cols(
            'Order|Material|Description|Type|Quantity>|Delivered>|Basic start|Basic finish|System status',
          )}
          rows={orders.map((o) => [
            o.aufnr,
            o.matnr,
            matText(db, o.matnr),
            o.auart,
            qty(o.gamng, o.gmein),
            qty(o.wemng),
            fmtDate(o.gstrp),
            fmtDate(o.gltrp),
            orderStatus(o),
          ])}
          onRow={(i) => show(orders[i].aufnr)}
          empty={empty}
        />
      ) : null}
    </TxFrame>
  );
}
