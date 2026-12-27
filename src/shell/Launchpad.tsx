import { Icon, Tab, TabContainer } from '@ui5/webcomponents-react';
import { useState } from 'react';
import { fmtNum, openExceptions, stockValue, TCODES, type Area } from '../engine';
import { LAB_TASKS } from '../learning/lessons';
import { useApp } from '../store/store';
import { goTo, openTx } from './ui';

interface TileData {
  title: string;
  sub: string;
  icon: string;
  kpi?: string;
  unit?: string;
  tone?: 'good' | 'bad' | 'warn';
  onClick: () => void;
}
function Tile(t: TileData) {
  return (
    <button type="button" className="tile" onClick={t.onClick} data-tile={t.sub}>
      <span className="tile-title">{t.title}</span>
      <span className="tile-sub">{t.sub}</span>
      <span className="tile-foot">
        <Icon name={t.icon} />
        {t.kpi !== undefined ? (
          <span className={`tile-kpi ${t.tone ?? ''}`}>
            {t.kpi}
            {t.unit ? <small>{t.unit}</small> : null}
          </span>
        ) : null}
      </span>
    </button>
  );
}
const txTile = (code: string): TileData => ({
  title: TCODES[code].short,
  sub: code,
  icon: TCODES[code].icon,
  onClick: () => openTx(code),
});
const groupsOf = (area: Area): [string, TileData[]][] => {
  const groups = new Map<string, TileData[]>();
  for (const [code, t] of Object.entries(TCODES))
    if (t.area === area) groups.set(t.group, [...(groups.get(t.group) ?? []), txTile(code)]);
  return [...groups];
};
const REPORTS: Record<string, string[]> = {
  'Purchasing reports': ['ME2N', 'ME5A', 'MIR4'],
  'Inventory reports': ['MMBE', 'MB52', 'MB51'],
  'Planning and production reports': ['MD04', 'CS11', 'COOIS', 'COGI'],
  'Finance documents and tables': ['FB03', 'SE16N'],
};
const PAGES = ['Materials Management', 'Production Planning', 'Reports and Tables', 'Learning'];
let lastPage = 0;

export function Launchpad() {
  const { db, learn } = useApp();
  const [page, setPage] = useState(lastPage);
  const openPo = db.pos.flatMap((p) => p.items).filter((i) => i.wemng < i.menge).length;
  const inProcess = db.prodOrders.filter((o) => o.released && !o.teco).length;
  const exceptions = openExceptions(db);
  const kpis: TileData[] = [
    {
      title: 'Open PO items',
      sub: 'ME2N',
      icon: 'cart',
      kpi: String(openPo),
      onClick: () => openTx('ME2N', { open: 'X' }),
    },
    {
      title: 'Stock value',
      sub: 'MB52',
      icon: 'money-bills',
      kpi: fmtNum(stockValue(db) / 1000, 1),
      unit: 'K INR',
      onClick: () => openTx('MB52'),
    },
    {
      title: 'Orders in process',
      sub: 'COOIS',
      icon: 'factory',
      kpi: String(inProcess),
      onClick: () => openTx('COOIS'),
    },
    {
      title: 'Open MRP exceptions',
      sub: 'MD04',
      icon: 'alert',
      kpi: String(exceptions),
      tone: exceptions ? 'bad' : 'good',
      onClick: () => openTx('MD04'),
    },
    {
      title: 'Lab progress',
      sub: 'Learning path',
      icon: 'learning-assistant',
      kpi: `${learn.done.length}/${LAB_TASKS.length}`,
      tone: 'good',
      onClick: () => goTo('/learn'),
    },
  ];
  const learning: [string, TileData[]][] = [
    [
      'Learning path',
      [
        { title: 'Learn: 13 lessons', sub: '80/20 path', icon: 'education', onClick: () => goTo('/learn') },
        {
          title: '21-day plan',
          sub: '2–3 hours a day',
          icon: 'calendar',
          kpi: `${learn.days.length}/21`,
          onClick: () => goTo('/plan'),
        },
        { title: 'Cheat sheet', sub: 'T-codes, tables, keys', icon: 'notes', onClick: () => goTo('/cheat') },
        {
          title: 'Interview prep',
          sub: 'Questions and answers',
          icon: 'discussion',
          onClick: () => goTo('/interview'),
        },
      ],
    ],
  ];
  const groups =
    page === 0
      ? groupsOf('MM')
      : page === 1
        ? groupsOf('PP')
        : page === 2
          ? Object.entries(REPORTS).map(([g, codes]): [string, TileData[]] => [g, codes.map(txTile)])
          : learning;
  return (
    <div className="launchpad">
      <TabContainer
        collapsed
        className="spaces"
        onTabSelect={(e) => {
          lastPage = e.detail.tabIndex;
          setPage(e.detail.tabIndex);
        }}
      >
        {PAGES.map((t, i) => (
          <Tab key={t} text={t} selected={i === page} />
        ))}
      </TabContainer>
      <div className="pages" data-page={page}>
        {([['Overview', kpis], ...groups] as [string, TileData[]][]).map(([name, tiles]) => (
          <section key={name}>
            <h2>{name}</h2>
            <div className="tiles">
              {tiles.map((t) => (
                <Tile key={t.sub + t.title} {...t} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
