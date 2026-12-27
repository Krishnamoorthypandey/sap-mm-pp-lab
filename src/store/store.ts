import { useSyncExternalStore } from 'react';
import { SapError, seedDb, transact, type Db, type Msg, type MsgType } from '../engine';
import { LAB_TASKS } from '../learning/lessons';
import { migrate, SCHEMA_VERSION, STORAGE_KEY, type AppState, type LearnState, type Theme } from './schema';

const emptyLearn = (): LearnState => ({ events: [], done: [], ticks: [], days: [], lesson: 1 });
const initial = (): AppState => ({
  version: SCHEMA_VERSION,
  db: seedDb(),
  learn: emptyLearn(),
  theme: 'sap_horizon',
  log: [],
});

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const state = raw ? migrate(JSON.parse(raw)) : null;
    if (state) return state;
  } catch {
    // Unreadable data: start with fresh practice data.
  }
  return initial();
}

let state: AppState = load();
let status: Msg | null = null;
const listeners = new Set<() => void>();
const emit = (): void => listeners.forEach((l) => l());
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function setState(next: Partial<AppState>): void {
  state = { ...state, ...next };
  // Latch lab tasks: once the check found the data, the task stays ticked.
  const open = LAB_TASKS.filter((t) => !state.learn.done.includes(t.id));
  const done = open.filter((t) => t.check(state.db, (e) => state.learn.events.includes(e))).map((t) => t.id);
  if (done.length) state = { ...state, learn: { ...state.learn, done: [...state.learn.done, ...done] } };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    status = { type: 'W', text: 'Browser storage is full: data is not saved. Export a backup in Settings' };
  }
  emit();
}

export const useApp = (): AppState => useSyncExternalStore(subscribe, () => state);
export const useDb = (): Db => useApp().db;
export const useStatus = (): Msg | null => useSyncExternalStore(subscribe, () => status);
export const getState = (): AppState => state;

// ---------- messages ----------
export function message(type: MsgType, text: string): void {
  status = { type, text };
  const entry = { type, text, time: new Date().toISOString() };
  setState({ log: [entry, ...state.log].slice(0, 200) });
}
export function clearStatus(): void {
  status = null;
  emit();
}

// ---------- posting ----------
/** Runs an engine call as one transaction. Errors go to the status bar and change nothing. */
export function run<T>(fn: (db: Db) => T): T | undefined {
  try {
    const { db, result } = transact(state.db, fn);
    setState({ db });
    return result;
  } catch (err) {
    if (!(err instanceof SapError)) throw err;
    message('E', err.message);
    return undefined;
  }
}
/** Same as `run`, but without saving: for Check, Simulate and previews. */
export function dryRun<T>(fn: (db: Db) => T): T | undefined {
  try {
    return transact(state.db, fn).result;
  } catch (err) {
    if (!(err instanceof SapError)) throw err;
    message('E', err.message);
    return undefined;
  }
}

// ---------- learning ----------
const patchLearn = (patch: Partial<LearnState>): void => setState({ learn: { ...state.learn, ...patch } });
const toggle = <T>(list: T[], value: T): T[] =>
  list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
/** Records something the user did that leaves no trace in the data (opened a report, used F1 …). */
export function track(event: string): void {
  if (!state.learn.events.includes(event)) patchLearn({ events: [...state.learn.events, event] });
}
export const setLesson = (lesson: number): void => patchLearn({ lesson });
export const toggleTick = (id: string): void => patchLearn({ ticks: toggle(state.learn.ticks, id) });
export const toggleDay = (day: number): void => patchLearn({ days: toggle(state.learn.days, day) });

// ---------- settings ----------
export const setTheme = (theme: Theme): void => setState({ theme });
export function resetData(alsoLearning: boolean): void {
  status = { type: 'S', text: 'Practice data was reset' };
  setState({ db: seedDb(), log: [], ...(alsoLearning ? { learn: emptyLearn() } : {}) });
}
export const exportJson = (): string => JSON.stringify(state, null, 2);
export function importJson(text: string): void {
  try {
    const next = migrate(JSON.parse(text));
    if (!next) throw new Error('invalid');
    status = { type: 'S', text: 'Backup imported' };
    setState(next);
  } catch {
    message('E', 'The file is not a valid backup of this practice lab');
  }
}
