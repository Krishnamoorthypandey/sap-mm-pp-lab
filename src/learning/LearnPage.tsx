import { Button, Panel, ProgressIndicator, Tag } from '@ui5/webcomponents-react';
import { setLesson, useApp } from '../store/store';
import { openTx, type Params } from '../shell/ui';
import { lessonProgress, TaskList } from './GuidePanel';
import { LAB_TASKS, LESSONS, type Lesson } from './lessons';

type Step = [text: string, label: string, tcode?: string, params?: Params];
const PROCURE_TO_PAY: Step[] = [
  ['Requisition', 'ME51N', 'ME51N'],
  ['Purchase order', 'ME21N', 'ME21N'],
  ['Release', 'ME29N', 'ME29N'],
  ['Goods receipt', 'MIGO 101', 'MIGO', { action: 'A01', ref: 'R01' }],
  ['Invoice', 'MIRO', 'MIRO'],
  ['Payment', 'F110 (FI)'],
];
const PLAN_TO_PRODUCE: Step[] = [
  ['Demand', 'MD61', 'MD61'],
  ['MRP run', 'MD01N / MD02', 'MD02'],
  ['Evaluate', 'MD04', 'MD04'],
  ['Convert', 'CO40', 'CO40'],
  ['Release', 'CO02', 'CO02'],
  ['Issue', 'MIGO 261', 'MIGO', { action: 'A07', ref: 'R08' }],
  ['Confirm', 'CO11N', 'CO11N'],
  ['Receive', 'MIGO 101', 'MIGO', { action: 'A01', ref: 'R08' }],
  ['Close', 'TECO', 'CO02'],
];
function Chain({ steps }: { steps: Step[] }) {
  return (
    <ol className="chain">
      {steps.map(([text, label, tcode, params]) => (
        <li key={text}>
          <button
            type="button"
            className="step"
            disabled={!tcode}
            onClick={() => tcode && openTx(tcode, params)}
          >
            <b>{text}</b>
            {label}
          </button>
        </li>
      ))}
    </ol>
  );
}

const PRIO = { 'Core 20 %': 'Positive', Next: 'Information', Later: 'Neutral' } as const;

function LessonCard({ lesson, current }: { lesson: Lesson; current: boolean }) {
  const { learn } = useApp();
  const { count, total } = lessonProgress(lesson, learn.done, learn.ticks);
  return (
    <section className="card" id={`lesson-${lesson.no}`}>
      <div className="lesson-head">
        <h2>{`${lesson.no}. ${lesson.title}`}</h2>
        <Tag design={PRIO[lesson.prio]}>{lesson.prio}</Tag>
        <span>{lesson.minutes} min</span>
      </div>
      <ProgressIndicator
        value={Math.round((count / total) * 100)}
        displayValue={`${count}/${total}`}
        accessibleName={`Progress of lesson ${lesson.no}`}
      />
      <Panel
        headerText={current ? 'Notes and lab tasks (current lesson)' : 'Notes and lab tasks'}
        collapsed={!current}
        noAnimation
      >
        <div className="two">
          <div>
            <h3>Notes</h3>
            <ul>
              {lesson.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <p className="say">
              <b>Say it in an interview:</b> “{lesson.say}”
            </p>
            <Button onClick={() => setLesson(lesson.no)} disabled={current} icon="learning-assistant">
              {current ? 'Shown in the guide panel' : 'Use in the guide panel'}
            </Button>
          </div>
          <div>
            <h3>{lesson.reading ? 'Read and tick' : 'Lab tasks'}</h3>
            <TaskList lesson={lesson} />
          </div>
        </div>
      </Panel>
    </section>
  );
}

export function LearnPage() {
  const { learn } = useApp();
  return (
    <main className="learn">
      <h1>Learn SAP MM and PP with the 80/20 rule</h1>
      <p className="lead">
        {`${learn.done.length} of ${LAB_TASKS.length} lab tasks done. `}
        Master these two process chains first. They cover most of the daily work and most interview questions.
      </p>
      <section className="card">
        <h2>Procure-to-pay</h2>
        <Chain steps={PROCURE_TO_PAY} />
      </section>
      <section className="card">
        <h2>Plan-to-produce</h2>
        <Chain steps={PLAN_TO_PRODUCE} />
      </section>
      <div className="two">
        <section className="card">
          <h2>Learn first – core 20 %</h2>
          <ul>
            <li>Material master: MRP and Accounting views</li>
            <li>PR → PO → GR → invoice, with the accounting entries</li>
            <li>Movement types 101, 102, 122, 201, 261, 311, 321, 551, 561</li>
            <li>BOM, routing and work center</li>
            <li>MRP and how to read MD04</li>
            <li>Production order from release to TECO</li>
          </ul>
        </section>
        <section className="card">
          <h2>Postpone – the other 80 %</h2>
          <ul>
            <li>Subcontracting, consignment, stock transport orders</li>
            <li>Physical inventory, inspection lots</li>
            <li>Capacity levelling, make-to-order, repetitive manufacturing, process orders</li>
            <li>Configuration (OMS2, OMJJ, OBYC, OPPQ …) and ABAP</li>
          </ul>
        </section>
      </div>
      {LESSONS.map((l) => (
        <LessonCard key={l.no} lesson={l} current={l.no === learn.lesson} />
      ))}
    </main>
  );
}
