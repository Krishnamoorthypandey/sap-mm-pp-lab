import { Bar, Button, CheckBox, Dialog, Input, Option, Select } from '@ui5/webcomponents-react';
import { useState } from 'react';
import { exportJson, importJson, resetData, setTheme, useApp } from '../store/store';
import { FIELD_HELP } from './fieldHelp';
import { DataTable, Badge } from './kit';
import { openDialog, useDialog } from './ui';
import { VALUE_HELP } from './valueHelp';

export const DISCLAIMER = 'Training simulator. Not SAP software, not affiliated with SAP SE.';
const close = (): void => openDialog(null);
const tone = { S: 'good', E: 'bad', W: 'warn', I: 'info' } as const;

function FieldHelpText({ field }: { field: string }) {
  const help = FIELD_HELP[field];
  return (
    <div className="dlg-body" id="f1-help">
      <h3>{help?.label ?? field}</h3>
      <p>{help?.text ?? 'No documentation is available for this field.'}</p>
      <p className="tech">
        Technical name: <b>{field}</b>
        {help ? <> · Table / structure: {help.table}</> : null}
      </p>
    </div>
  );
}

function ValueHelpList({ help, pick }: { help: string; pick: (key: string) => void }) {
  const { db } = useApp();
  const [search, setSearch] = useState('');
  const def = VALUE_HELP[help];
  const words = search.toLowerCase();
  const rows = def.rows(db).filter((r) => r.join(' ').toLowerCase().includes(words));
  return (
    <div className="dlg-body" id="f4-help">
      <Input
        value={search}
        placeholder="Search"
        accessibleName="Search in value help"
        onInput={(e) => setSearch(e.target.value)}
        className="wide"
      />
      <DataTable
        cols={def.cols.map((c) => ({ h: c }))}
        rows={rows}
        empty="No values found"
        onRow={(i) => {
          close();
          pick(rows[i][0]);
        }}
      />
    </div>
  );
}

function MessageLog() {
  const { log } = useApp();
  return (
    <div className="dlg-body">
      <DataTable
        cols={[{ h: 'Type' }, { h: 'Time' }, { h: 'Message' }]}
        rows={log.map((m) => [
          <Badge tone={tone[m.type]}>{m.type}</Badge>,
          new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          <span className="wrap">{m.text}</span>,
        ])}
        empty="No messages"
      />
    </div>
  );
}

function SettingsForm() {
  const { theme } = useApp();
  return (
    <div className="dlg-body">
      <p>Theme</p>
      <Select
        value={theme}
        accessibleName="Theme"
        onChange={(e) =>
          setTheme(e.detail.selectedOption.value === 'sap_horizon_dark' ? 'sap_horizon_dark' : 'sap_horizon')
        }
      >
        <Option value="sap_horizon">Horizon Morning (light)</Option>
        <Option value="sap_horizon_dark">Horizon Evening (dark)</Option>
      </Select>
      <p>Data is stored only in this browser. Export a backup to move it to another device.</p>
      <div className="btns">
        <Button icon="download" onClick={downloadBackup}>
          Export data
        </Button>
        <Button icon="upload" onClick={pickBackup}>
          Import data
        </Button>
        <Button icon="reset" design="Negative" onClick={() => openDialog({ kind: 'reset' })}>
          Reset practice data
        </Button>
      </div>
    </div>
  );
}

export function downloadBackup(): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }));
  a.download = 'mm-pp-practice-lab-backup.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function pickBackup(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.onchange = () => {
    void input.files?.[0]?.text().then(importJson);
  };
  input.click();
}

function ResetForm() {
  const [learning, setLearning] = useState(false);
  return (
    <div className="dlg-body">
      <p>
        All your materials, documents and orders are deleted and the start data is loaded again. This cannot
        be undone.
      </p>
      <CheckBox
        text="Also reset lab progress and the 21-day plan"
        checked={learning}
        onChange={(e) => setLearning(e.target.checked)}
      />
      <div className="btns">
        <Button
          design="Negative"
          onClick={() => {
            resetData(learning);
            close();
          }}
        >
          Reset practice data
        </Button>
        <Button onClick={downloadBackup}>Export a backup first</Button>
      </div>
    </div>
  );
}

const About = () => (
  <div className="dlg-body">
    <h3>MM·PP Practice Lab</h3>
    <p>S/4HANA-style training for Materials Management and Production Planning.</p>
    <p>{DISCLAIMER}</p>
    <p>
      The screens use UI5 Web Components, SAP’s open-source Fiori components (Apache 2.0). Everything runs in
      your browser; no data leaves your device.
    </p>
  </div>
);

export function Dialogs() {
  const d = useDialog();
  if (!d) return null;
  const [title, body] =
    d.kind === 'f1'
      ? ['Performance Assistant', <FieldHelpText field={d.field} />]
      : d.kind === 'f4'
        ? [`Value help: ${VALUE_HELP[d.help].title}`, <ValueHelpList help={d.help} pick={d.pick} />]
        : d.kind === 'log'
          ? ['Message log', <MessageLog />]
          : d.kind === 'settings'
            ? ['Settings', <SettingsForm />]
            : d.kind === 'reset'
              ? ['Reset practice data', <ResetForm />]
              : ['About', <About />];
  return (
    <Dialog
      open
      headerText={title}
      onClose={close}
      className="dlg"
      resizable
      draggable
      footer={
        <Bar
          design="Footer"
          endContent={
            <Button design="Transparent" onClick={close}>
              Close
            </Button>
          }
        />
      }
    >
      {body}
    </Dialog>
  );
}
