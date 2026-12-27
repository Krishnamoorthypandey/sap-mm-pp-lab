import type { ComponentType } from 'react';
import { BusinessPartner } from './mm/BusinessPartner';
import { InfoRecord } from './mm/InfoRecord';
import { InvoiceDisplay, InvoiceEntry } from './mm/Invoice';
import { MaterialMaster } from './mm/MaterialMaster';
import { Migo } from './mm/Migo';
import { PurchaseOrderCreate, PurchaseOrderDetail, PurchaseOrderList } from './mm/PurchaseOrder';
import { RequisitionCreate, RequisitionDisplay, RequisitionList } from './mm/Requisition';
import { MaterialDocuments, StockOverview, WarehouseStock } from './mm/Stock';
import { BomEditor, BomExplosion } from './pp/Bom';
import { Cogi, Confirmation } from './pp/Confirmation';
import { Demand } from './pp/Demand';
import { MrpRun, StockRequirements } from './pp/Mrp';
import { ConvertPlannedOrder, OrderCreate, OrderDetail } from './pp/Order';
import { OrderInfoSystem } from './pp/OrderInfo';
import { RoutingEditor } from './pp/Routing';
import { WorkCenter } from './pp/WorkCenter';
import { AccountingDocument, TableBrowser } from './tools/Tools';
import type { ScreenProps } from './types';

const all = (
  codes: string[],
  screen: ComponentType<ScreenProps>,
): Record<string, ComponentType<ScreenProps>> => Object.fromEntries(codes.map((c) => [c, screen]));

export const SCREENS: Record<string, ComponentType<ScreenProps>> = {
  ...all(['MM01', 'MM02', 'MM03'], MaterialMaster),
  BP: BusinessPartner,
  ...all(['ME11', 'ME12', 'ME13'], InfoRecord),
  ME51N: RequisitionCreate,
  ME53N: RequisitionDisplay,
  ME5A: RequisitionList,
  ME21N: PurchaseOrderCreate,
  ...all(['ME22N', 'ME23N', 'ME29N'], PurchaseOrderDetail),
  ME2N: PurchaseOrderList,
  MIGO: Migo,
  MMBE: StockOverview,
  MB52: WarehouseStock,
  MB51: MaterialDocuments,
  MIRO: InvoiceEntry,
  MIR4: InvoiceDisplay,
  ...all(['CS01', 'CS02', 'CS03'], BomEditor),
  CS11: BomExplosion,
  ...all(['CR01', 'CR02', 'CR03'], WorkCenter),
  ...all(['CA01', 'CA02', 'CA03'], RoutingEditor),
  ...all(['MD61', 'MD62', 'MD63'], Demand),
  ...all(['MD01', 'MD02', 'MD03'], MrpRun),
  MD04: StockRequirements,
  CO01: OrderCreate,
  ...all(['CO02', 'CO03'], OrderDetail),
  CO40: ConvertPlannedOrder,
  CO11N: Confirmation,
  COGI: Cogi,
  COOIS: OrderInfoSystem,
  FB03: AccountingDocument,
  SE16N: TableBrowser,
};
