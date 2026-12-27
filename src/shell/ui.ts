import { useSyncExternalStore } from 'react';
import { resolveOkCode, resolveTcode, type Command } from '../engine';
import { clearStatus, message, track } from '../store/store';

/** Small UI state outside the practice data: open dialog and navigation. */
export type DialogState =
  | { kind: 'f1'; field: string }
  | { kind: 'f4'; help: string; pick: (key: string) => void }
  | { kind: 'log' }
  | { kind: 'settings' }
  | { kind: 'reset' }
  | { kind: 'about' }
  | null;

let dialog: DialogState = null;
const listeners = new Set<() => void>();
export function openDialog(next: DialogState): void {
  dialog = next;
  if (next?.kind === 'f1') track('f1');
  listeners.forEach((l) => l());
}
export const isDialogOpen = (): boolean => dialog !== null;
export const useDialog = (): DialogState =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => dialog,
  );

type Navigate = (path: string) => void;
let navigate: Navigate = () => undefined;
export const bindNavigate = (fn: Navigate): void => {
  navigate = fn;
};
export type Params = Record<string, string>;

/** Opens a transaction; the status bar keeps the message when `keepStatus` is set. */
export function openTx(tcode: string, params: Params = {}, keepStatus = false): void {
  if (!keepStatus) clearStatus();
  const query = new URLSearchParams(params).toString();
  navigate(`/t/${tcode}${query ? `?${query}` : ''}`);
}
export function goHome(): void {
  clearStatus();
  navigate('/');
}
export const goTo = (path: string): void => navigate(path);

function execute(cmd: Command): boolean {
  if (cmd.kind === 'error') {
    message('E', cmd.text);
    return false;
  }
  if (cmd.kind === 'home') goHome();
  else {
    if (cmd.note) message('I', cmd.note);
    openTx(cmd.tcode, {}, cmd.note !== undefined);
  }
  return true;
}
/** Shell search: T-code with or without /n. */
export const runSearch = (input: string): boolean => execute(resolveTcode(input));
/** Command field inside a transaction. */
export function runOkCode(input: string): boolean {
  if (/^\/n/i.test(input.trim())) track('okcode');
  return execute(resolveOkCode(input));
}
