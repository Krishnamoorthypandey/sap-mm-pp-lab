import type { Db, ProdOrder } from './types';
import { fail } from './util';

export function orderOf(db: Db, aufnr: string): ProdOrder {
  if (!aufnr) fail('Fill in all required entry fields: Order');
  return db.prodOrders.find((o) => o.aufnr === aufnr) ?? fail(`Order ${aufnr} does not exist`);
}
/** Goods movements and confirmations need a released order that is not technically completed. */
export function checkOrderForGoods(o: ProdOrder): void {
  if (!o.released) fail(`Order ${o.aufnr} is not released (system status CRTD): release it in CO02`);
  if (o.teco) fail(`Order ${o.aufnr} is technically completed (system status TECO is active)`);
}
