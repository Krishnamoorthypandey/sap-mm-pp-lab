import { CheckBox, ProgressIndicator } from '@ui5/webcomponents-react';
import { toggleDay, useApp } from '../store/store';

const WEEKS: [string, string[]][] = [
  [
    'Week 1 – MM core',
    [
      'Lesson 1 and 2: navigation, organisational structure. Learn F1, F3, F4, F8 and /n by using them.',
      'Lesson 3: material master. Create RM-BELL, then explain every MRP and Accounting field with F1.',
      'Lesson 4 and 5: supplier, info record, requisition and purchase order.',
      'Lesson 6: goods movements. Post each movement type once and write down what it changes.',
      'Lesson 7: invoice and valuation. Draw the T-accounts for goods receipt and invoice.',
      'Reset the practice data and run procure-to-pay from memory. Note where you got stuck.',
      'Repeat the weak points. Answer the MM interview questions aloud.',
    ],
  ],
  [
    'Week 2 – PP core',
    [
      'Lesson 9: BOM, work center and routing. Create FG-KIDBIKE.',
      'Lesson 10: demand and MRP. Calculate the net requirement on paper first, then compare with MD04.',
      'MRP lot sizes: change RM-TUBE from EX to FX and HB in MM02, run MRP and compare.',
      'Lesson 11: production order from conversion to TECO.',
      'Costs: explain planned costs, actual costs and variance of your order line by line.',
      'Reset the practice data and run plan-to-produce from memory.',
      'Repeat the weak points. Answer the PP interview questions aloud.',
    ],
  ],
  [
    'Week 3 – reports, tables, interview, real system',
    [
      'Lesson 8: release strategy, ME2N, EKKO, EKPO and EKBE.',
      'Lesson 12: MM–PP integration, COGI and cancellations.',
      'Tables: find the same document in SE16N and in the transaction (PO, material document, order).',
      'Lesson 13: the other 20 %. Learn the purpose and the T-codes, not the configuration.',
      'Interview prep: all questions, 60–90 seconds each, recorded on your phone.',
      'Real-system session: repeat both cycles on a training system or an SAP learning system, and note the differences to this lab.',
      'Final run: both cycles without hints. Write one page “my first week” with the questions for your new team.',
    ],
  ],
];
const ROUTINE: [string, string][] = [
  ['10 min', 'Repeat 10 T-codes, movement types or tables from the cheat sheet without looking.'],
  ['30 min', 'Read the notes of the lesson and say the interview sentence aloud.'],
  ['60–90 min', 'Do the lab tasks. After every posting open the document and the accounting entry.'],
  [
    '15 min',
    'Break something on purpose: too much quantity, wrong valuation class, unreleased PO. Read the message.',
  ],
  ['10 min', 'Write three sentences: what did I do, what surprised me, what do I ask tomorrow?'],
];

export function PlanPage() {
  const { learn } = useApp();
  return (
    <main className="learn">
      <h1>21-day plan</h1>
      <p className="lead">Plan 2–3 hours per day. Tick a day when you can explain its topic without notes.</p>
      <ProgressIndicator
        value={Math.round((learn.days.length / 21) * 100)}
        displayValue={`${learn.days.length}/21 days`}
        accessibleName="Finished days"
      />
      <section className="card">
        <h2>Daily routine</h2>
        <ul>
          {ROUTINE.map(([time, text]) => (
            <li key={time}>
              <b>{time}:</b> {text}
            </li>
          ))}
        </ul>
      </section>
      {WEEKS.map(([title, days], w) => (
        <section className="card" key={title}>
          <h2>{title}</h2>
          {days.map((text, i) => {
            const day = w * 7 + i + 1;
            return (
              <div className="day" key={day}>
                <CheckBox
                  checked={learn.days.includes(day)}
                  accessibleName={`Day ${day}`}
                  onChange={() => toggleDay(day)}
                  data-day={day}
                />
                <p>
                  <b>Day {day}</b> – {text}
                </p>
              </div>
            );
          })}
        </section>
      ))}
    </main>
  );
}
