import { Panel } from '@ui5/webcomponents-react';
import { INTERVIEW } from './interview';

export function InterviewPage() {
  const total = Object.values(INTERVIEW).flat().length;
  return (
    <main className="learn">
      <h1>Interview prep</h1>
      <p className="lead">
        {total} questions. Answer aloud first, in 60–90 seconds, then open the model answer and compare. Name
        the T-code and give one example from this lab.
      </p>
      {Object.entries(INTERVIEW).map(([area, list]) => (
        <section className="card qa" key={area}>
          <h2>{area === 'Integration' ? 'Integration and S/4HANA' : area}</h2>
          {list.map((x, i) => (
            <Panel key={x.q} collapsed noAnimation headerText={`${i + 1}. ${x.q}`}>
              <p>{x.a}</p>
            </Panel>
          ))}
        </section>
      ))}
    </main>
  );
}
