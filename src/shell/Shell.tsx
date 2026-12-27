import {
  Avatar,
  Input,
  Menu,
  MenuItem,
  ShellBar,
  SuggestionItem,
  Tag,
  type InputDomRef,
  type ShellBarDomRef,
} from '@ui5/webcomponents-react';
import { isPhone } from '@ui5/webcomponents-base/dist/Device.js';
import { useRef, useState, type ReactNode } from 'react';
import { TCODES } from '../engine';
import { LAB_TASKS } from '../learning/lessons';
import { useApp } from '../store/store';
import { Dialogs, DISCLAIMER, downloadBackup, pickBackup } from './Dialogs';
import { goHome, goTo, openDialog, runSearch } from './ui';

const MENU: Record<string, () => void> = {
  Settings: () => openDialog({ kind: 'settings' }),
  'Export data': downloadBackup,
  'Import data': pickBackup,
  'Reset practice data': () => openDialog({ kind: 'reset' }),
  About: () => openDialog({ kind: 'about' }),
};
const MENU_ICONS: Record<string, string> = {
  Settings: 'action-settings',
  'Export data': 'download',
  'Import data': 'upload',
  'Reset practice data': 'reset',
  About: 'hint',
};

export function Shell({ children }: { children: ReactNode }) {
  const { learn, log } = useApp();
  const [search, setSearch] = useState('');
  const [menu, setMenu] = useState<HTMLElement | undefined>();
  const input = useRef<InputDomRef>(null);
  const bar = useRef<ShellBarDomRef>(null);
  const submit = (text: string): void => {
    if (!text.trim() || !runSearch(text)) return;
    setSearch('');
    // On phones the open search covers the logo and the menu.
    if (isPhone() && bar.current) bar.current.showSearchField = false;
  };
  return (
    <div className="app">
      <ShellBar
        ref={bar}
        logo={<img className="logo" src="./favicon.svg" alt="Home" />}
        primaryTitle="MM·PP Practice Lab"
        secondaryTitle="S/4HANA-style training"
        showNotifications
        notificationsCount={log.length ? String(Math.min(log.length, 99)) : undefined}
        onNotificationsClick={() => openDialog({ kind: 'log' })}
        onLogoClick={goHome}
        onProfileClick={(e) => setMenu(e.detail.targetRef)}
        profile={<Avatar initials="ME" colorScheme="Accent6" />}
        content={
          <Tag
            key="progress"
            design="Information"
            id="lab-progress"
            interactive
            onClick={() => goTo('/learn')}
          >
            {`Lab tasks ${learn.done.length}/${LAB_TASKS.length}`}
          </Tag>
        }
        searchField={
          <Input
            ref={input}
            id="tcode-search"
            value={search}
            placeholder="Search or enter T-code"
            accessibleName="Search or enter T-code"
            showSuggestions={!isPhone()}
            noTypeahead
            onInput={(e) => setSearch(e.target.value)}
            onChange={(e) => submit(e.target.value)}
            onSelectionChange={(e) => {
              const item = e.detail.item;
              if (item && 'text' in item && typeof item.text === 'string') setSearch(item.text);
            }}
          >
            {Object.entries(TCODES).map(([code, t]) => (
              <SuggestionItem key={code} text={code} additionalText={t.title} />
            ))}
          </Input>
        }
      />
      <Menu
        open={menu !== undefined}
        opener={menu}
        onClose={() => setMenu(undefined)}
        onItemClick={(e) => MENU[e.detail.text ?? '']?.()}
      >
        {Object.keys(MENU).map((text) => (
          <MenuItem key={text} text={text} icon={MENU_ICONS[text]} />
        ))}
      </Menu>
      <div className="content">{children}</div>
      <footer className="disclaimer">{DISCLAIMER}</footer>
      <Dialogs />
    </div>
  );
}
