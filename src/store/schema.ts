import type { Db, Msg } from '../engine';

export const STORAGE_KEY = 'mmpp_lab_v2';
export const SCHEMA_VERSION = 2;

export type Theme = 'sap_horizon' | 'sap_horizon_dark';
export interface LogEntry extends Msg {
  time: string;
}
export interface LearnState {
  /** Things the user did that leave no trace in the data. */
  events: string[];
  /** Lab tasks that were completed at least once. */
  done: string[];
  /** Manual ticks of the reading lesson. */
  ticks: string[];
  /** Finished days of the 21-day plan. */
  days: number[];
  lesson: number;
}
export interface AppState {
  version: number;
  db: Db;
  learn: LearnState;
  theme: Theme;
  log: LogEntry[];
}

type Raw = Record<string, unknown>;
const isObject = (x: unknown): x is Raw => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Each entry upgrades a stored state from version n to n + 1. */
const MIGRATIONS: Record<number, (old: Raw) => Raw> = {};

/** Migration hook: returns a usable state, or null when the data cannot be used. */
export function migrate(input: unknown): AppState | null {
  if (!isObject(input) || typeof input.version !== 'number') return null;
  let raw: Raw = input;
  while (typeof raw.version === 'number' && raw.version < SCHEMA_VERSION) {
    const step = MIGRATIONS[raw.version];
    if (!step) return null;
    raw = step(raw);
  }
  if (raw.version !== SCHEMA_VERSION || !isObject(raw.db) || !isObject(raw.learn) || !Array.isArray(raw.log))
    return null;
  const db = raw.db;
  const lists = [
    'materials',
    'stock',
    'suppliers',
    'infoRecords',
    'prs',
    'pos',
    'matDocs',
    'accDocs',
    'invoices',
    'boms',
  ];
  lists.push(
    'workCenters',
    'routings',
    'pirs',
    'plannedOrders',
    'prodOrders',
    'confirmations',
    'cogi',
    'planFile',
  );
  const learn = raw.learn;
  if (!isObject(db.nr) || lists.some((k) => !Array.isArray(db[k]))) return null;
  if (['events', 'done', 'ticks', 'days'].some((k) => !Array.isArray(learn[k]))) return null;
  return raw as unknown as AppState;
}
