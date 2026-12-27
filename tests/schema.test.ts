import { describe, expect, it } from 'vitest';
import { LAB_TASKS, LESSONS } from '../src/learning/lessons';
import { migrate, type AppState } from '../src/store/schema';
import { freshDb } from './helpers';

const state = (): AppState => ({
  version: 2,
  db: freshDb(),
  learn: { events: [], done: [], ticks: [], days: [], lesson: 1 },
  theme: 'sap_horizon',
  log: [],
});

describe('stored data', () => {
  it('accepts an exported backup unchanged', () => {
    expect(migrate(JSON.parse(JSON.stringify(state())))).toEqual(state());
  });
  it('rejects foreign, damaged and unknown versions', () => {
    for (const bad of [
      null,
      'x',
      [],
      {},
      { ...state(), version: 1 },
      { ...state(), version: 9 },
      { ...state(), db: { nr: {} } },
    ])
      expect(migrate(bad)).toBeNull();
  });
});

describe('lab tasks', () => {
  it('has 13 lessons and 48 unique tasks, none of them done at the start', () => {
    const db = freshDb();
    expect(LESSONS).toHaveLength(13);
    expect(new Set(LAB_TASKS.map((t) => t.id)).size).toBe(48);
    expect(LAB_TASKS.filter((t) => t.check(db, () => false))).toEqual([]);
  });
});
