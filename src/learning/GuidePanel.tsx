import { Button, Icon, Option, Panel, Select } from '@ui5/webcomponents-react';
import { useState } from 'react';
import { setLesson, toggleTick, useApp } from '../store/store';
import { goTo, openTx } from '../shell/ui';
import { LESSONS, type Lesson } from './lessons';

const small = (): boolean => window.matchMedia('(max-width: 720px)').matches;
let open: boolean | null = null;

export function TaskList({ lesson }: { lesson: Lesson }) {
  const { learn } = useApp();
  return (
    <ul className="tasks">
      {lesson.tasks.map((t) => {
        const done = learn.done.includes(t.id);
        return (
          <li key={t.id} className={`task${done ? ' done' : ''}`} data-task={t.id} data-done={done}>
            <Icon
              className="tick"
              name={done ? 'complete' : 'circle-task'}
              accessibleName={done ? 'Done' : 'Open'}
              mode="Image"
            />
            <div>
              <span className="task-text">{t.text}</span>
              <span className="hint">{t.hint}</span>
              <Button
                design="Transparent"
                onClick={() => {
                  setLesson(lesson.no);
                  openTx(t.tcode, t.params);
                }}
              >
                {`Open ${t.tcode}`}
              </Button>
            </div>
          </li>
        );
      })}
      {lesson.reading?.map((r) => {
        const done = learn.ticks.includes(r.id);
        return (
          <li key={r.id} className={`task${done ? ' done' : ''}`}>
            <Icon
              className="tick"
              name={done ? 'complete' : 'circle-task'}
              accessibleName={done ? 'Read' : 'Not read'}
              mode="Image"
            />
            <div>
              <b className="task-text">{r.text}</b>
              <span className="hint">{r.hint}</span>
              <Button design="Transparent" onClick={() => toggleTick(r.id)}>
                {done ? 'Mark as open' : 'Mark as read'}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
export function lessonProgress(
  lesson: Lesson,
  done: string[],
  ticks: string[],
): { count: number; total: number } {
  const total = lesson.tasks.length + (lesson.reading?.length ?? 0);
  const count =
    lesson.tasks.filter((t) => done.includes(t.id)).length +
    (lesson.reading ?? []).filter((r) => ticks.includes(r.id)).length;
  return { count, total };
}

/** Lesson guide beside every transaction; on a phone it is a collapsible panel above the screen. */
export function GuidePanel() {
  const { learn } = useApp();
  const [isOpen, setOpen] = useState(open ?? !small());
  const lesson = LESSONS.find((l) => l.no === learn.lesson) ?? LESSONS[0];
  const { count, total } = lessonProgress(lesson, learn.done, learn.ticks);
  return (
    <aside className="guide" aria-label="Lesson guide">
      <Panel
        collapsed={!isOpen}
        headerText={`Lesson ${lesson.no} guide · ${count}/${total}`}
        onToggle={(e) => {
          open = !e.target.collapsed;
          setOpen(open);
        }}
      >
        <Select
          value={String(lesson.no)}
          accessibleName="Lesson"
          onChange={(e) => setLesson(Number(e.detail.selectedOption.value))}
        >
          {LESSONS.map((l) => (
            <Option key={l.no} value={String(l.no)}>
              {`${l.no}. ${l.title}`}
            </Option>
          ))}
        </Select>
        <TaskList lesson={lesson} />
        <Button design="Transparent" icon="education" onClick={() => goTo('/learn')}>
          All lessons
        </Button>
      </Panel>
    </aside>
  );
}
