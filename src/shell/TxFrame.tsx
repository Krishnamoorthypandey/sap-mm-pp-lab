/** Frame of every transaction: title, toolbar, command field, application toolbar, status bar and shortcuts. */
import { Button, Icon, Input, type ButtonPropTypes } from '@ui5/webcomponents-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GuidePanel } from '../learning/GuidePanel';
import { useStatus } from '../store/store';
import { goHome, isDialogOpen, openDialog, runOkCode } from './ui';

export interface TxAction {
  text: string;
  onClick: () => void;
  icon?: string;
  design?: ButtonPropTypes['design'];
  disabled?: boolean;
}
export interface TxFrameProps {
  title: string;
  tcode: string;
  children: ReactNode;
  onSave?: () => void;
  /** F3 on a detail screen; without it F3 leaves the transaction. */
  onBack?: () => void;
  onEnter?: () => void;
  /** F8 Execute. */
  onExec?: () => void;
  actions?: TxAction[];
}
const STATUS_ICON = {
  S: 'message-success',
  E: 'message-error',
  W: 'message-warning',
  I: 'message-information',
} as const;

function StatusBar() {
  const status = useStatus();
  return (
    <footer className="statusbar" data-type={status?.type ?? ''}>
      {status ? (
        <Icon name={STATUS_ICON[status.type]} accessibleName={`Message type ${status.type}`} />
      ) : null}
      <span id="status-text" role="status">
        {status?.text ?? ''}
      </span>
      <Button
        design="Transparent"
        icon="activity-items"
        tooltip="Message log"
        onClick={() => openDialog({ kind: 'log' })}
      />
    </footer>
  );
}

export function TxFrame(p: TxFrameProps) {
  const [ok, setOk] = useState('');
  const back = p.onBack ?? goHome;
  const latest = useRef({ ...p, back });
  useEffect(() => {
    latest.current = { ...p, back };
  });
  useEffect(() => {
    // Leave the field first, so its last value is in the state, then run the function.
    const later = (fn: () => void): void => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      setTimeout(fn, 30);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (isDialogOpen()) return;
      const act = (fn?: () => void): void => {
        e.preventDefault();
        if (fn) later(fn);
      };
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') act(() => latest.current.onSave?.());
      else if (e.key === 'F3') act(() => latest.current.back());
      else if (e.key === 'F12') act(goHome);
      else if (e.key === 'F8') act(() => latest.current.onExec?.());
      else if (e.key === 'F1' || e.key === 'F4') e.preventDefault();
      else if (e.key === 'Enter') {
        const target = e.composedPath()[0];
        const inForm = e
          .composedPath()
          .some((n) => n instanceof HTMLElement && n.classList.contains('tx-body'));
        if (inForm && target instanceof HTMLInputElement && target.type !== 'checkbox')
          setTimeout(() => (latest.current.onEnter ?? latest.current.onExec)?.(), 30);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const submitOk = (): void => {
    if (!ok.trim()) p.onEnter?.();
    else if (runOkCode(ok)) setOk('');
  };
  return (
    <div className="tx">
      <div className="tx-toolbar" role="toolbar" aria-label="Standard toolbar">
        <Button design="Transparent" icon="accept" tooltip="Enter" onClick={submitOk} data-act="enter" />
        <Input
          className="okcode"
          value={ok}
          placeholder="/nXXXX"
          accessibleName="Command field"
          onInput={(e) => setOk(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submitOk();
          }}
        />
        <Button
          design="Transparent"
          icon="save"
          tooltip="Save (Ctrl+S)"
          disabled={!p.onSave}
          onClick={p.onSave}
          data-act="save"
        >
          Save
        </Button>
        <Button design="Transparent" icon="nav-back" tooltip="Back (F3)" onClick={back} data-act="back">
          Back
        </Button>
        <Button design="Transparent" icon="log" tooltip="Exit" onClick={goHome} data-act="exit" />
        <Button
          design="Transparent"
          icon="decline"
          tooltip="Cancel (F12)"
          onClick={goHome}
          data-act="cancel"
        />
      </div>
      <div className="tx-title">
        <h1>{p.title}</h1>
        <span className="tcode">{p.tcode}</span>
      </div>
      {p.actions?.length || p.onExec ? (
        <div className="tx-apps" role="toolbar" aria-label="Application toolbar">
          {p.onExec ? (
            <Button design="Emphasized" icon="play" tooltip="Execute (F8)" onClick={p.onExec} data-act="exec">
              Execute
            </Button>
          ) : null}
          {p.actions?.map((a) => (
            <Button
              key={a.text}
              design={a.design ?? 'Default'}
              icon={a.icon}
              disabled={a.disabled}
              onClick={a.onClick}
              data-act={a.text}
            >
              {a.text}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="tx-main">
        <GuidePanel />
        <main className="tx-body">{p.children}</main>
      </div>
      <StatusBar />
    </div>
  );
}
