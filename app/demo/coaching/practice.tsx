import { useState } from "react";
import { ErrorMessage, Icon, Next } from "../ui";
import {
  csv, current, example, excel, expenses, jobs, plans, postings, review, total,
  type Plan, type Session, type Work,
} from "./model";
import { Catalog } from "./patterns";
import layout from "../auto/auto.module.css";
import common from "../demo.module.css";
import styles from "./coaching.module.css";

function Receipts() {
  const snacks = expenses.find(row => row.name === "Snacks")!;
  const share = snacks.cost / total;
  return <figure className={styles.chart}>
    <figcaption>Club expenses <span>{excel.currency}</span></figcaption>
    {expenses.map(({ name, cost }) => <div key={name}>
      <span>{name}</span><span className={styles.bar}><i style={{ width: cost / total * 100 + "%" }} /></span>
      <strong>{cost} {excel.currency}</strong>
    </div>)}
    <div><strong>Total</strong><strong>{total} {excel.currency}</strong></div>
    <p>Snacks account for {share * 100}% of the {total} {excel.currency} total.
      {share === .5 && " That’s half the budget because snacks cost as much as travel and printing combined."}</p>
  </figure>;
}

function Resources({ plan }: { plan: Plan }) {
  if (plan === "excel") return <>
    <Receipts />
    <div className={styles.resources}>
      <a className={common.link} download={excel.dataFile} href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}>
        <Icon name="download" />Download {excel.dataFile}
      </a>
      <h3>Microsoft Support</h3>
      {excel.guides.map(guide => <a key={guide.url} href={guide.url} className={common.link} target="_blank" rel="noopener noreferrer">
        {guide.title}<Icon name="next" />
      </a>)}
    </div>
  </>;
  return <div className={styles.resources}>
    <h3>Practice guides</h3>
    <details>
      <summary>Plan a request and its result</summary>
      <p>{plan === "T01" ? "Use a note you own. Request a sharing link and check that it opens the right note. Repeat with a missing note and a note you cannot share."
        : "Create a task with a short title. Check that the response includes a new ID. Try an empty title, then look up a missing ID."}</p>
    </details>
    <details>
      <summary>Write a test and record the output</summary>
      <p>Give each case a name. Set up its input, run the request and compare the response with what you expected. Save the result of each check from your test runner.</p>
    </details>
  </div>;
}

function Steps({ plan, work, toggle }: { plan: Plan; work: Work; toggle?: (index: number) => void }) {
  return <ol className={styles.steps}>
    {plans[plan].steps.map(([title, hint], i) => {
      const text = <span><strong>{title}</strong><small>{hint}</small></span>;
      return <li key={title}>{toggle ? <label>
        <input type="checkbox" checked={work.done[i]} onChange={() => toggle(i)} />{text}
      </label> : <div><span className={styles.num}>{i + 1}</span>{text}</div>}</li>;
    })}
  </ol>;
}

export function PlanView({ session, switchPlan, start }: {
  session: Session; switchPlan: (id: Plan) => void; start: () => void;
}) {
  const { plan } = session;
  const project = plans[plan];
  const isExcel = plan === "excel";
  return <div className={styles.project}>
    <section className={layout.panel}>
      <h2>{isExcel ? "From receipts to a chart" : "What you’ll test"}</h2>
      <Steps plan={plan} work={current(session)} />
    </section>
    <aside className={layout.rail}>
      <h2>Your practice plan</h2>
      <p>{!isExcel && plan + " · "}{project.time}{!isExcel && " · " + postings("API testing").count + " of " + jobs.length + " roles"}</p>
      <h3>How you’ll know you’re done</h3>
      <p>{project.completion}</p>
      <button className={common.primary} onClick={start}>{session.work[plan] ? "Resume project" : "Start project"}<Icon name="arrow" /></button>
      {!isExcel && <div className={styles.links}>
        <button className={common.link} onClick={() => switchPlan(plan === "T01" ? "T02" : "T01")}>
          {plan === "T01" ? "Start a new project instead · T02" : "Use the notes app instead · T01"}
        </button>
        <Catalog />
      </div>}
      <Resources plan={plan} />
    </aside>
  </div>;
}

export function Practice({ session, setWork, preview }: {
  session: Session; setWork: (work: Work) => void; preview: (proposal: string) => void;
}) {
  const [error, setError] = useState("");
  const { plan } = session;
  const isExcel = plan === "excel";
  const prior = session.answer === "yes";
  const work = current(session);
  function change(patch: Partial<Work>) {
    setError("");
    setWork({ ...work, confirmed: false, proposal: undefined, ...patch });
  }
  return <div className={styles.work}>
    <section className={layout.rail}>
      {prior ? <>
        <h2>{isExcel ? "Your chart" : "Your API tests"}</h2>
        <p>{isExcel ? "Tell us which figures you plotted and what the chart showed." : "Describe what you tested, the input you used and what happened."}</p>
        <p>Include only the part you did yourself. Mention a teammate’s role in a separate sentence.</p>
      </> : <>
        <div className={styles.strip}>
          <h2>{isExcel ? "Chart checklist" : "Test checklist"}</h2>
          <span>{work.done.filter(Boolean).length} of {work.done.length} done</span>
        </div>
        <Steps plan={plan} work={work} toggle={index => change({ done: work.done.map((done, i) => i === index ? !done : done) })} />
        <Resources plan={plan} />
      </>}
    </section>
    <form className={layout.panel} onSubmit={event => {
      event.preventDefault();
      const result = review(session);
      if ("error" in result) setError(result.error);
      else preview(result.proposal);
    }}>
      <div className={styles.strip}>
        <h2>{prior ? "Add an example" : "Bring back your work"}</h2>
        <button type="button" className={common.link} onClick={() => change(example(plan))}>
          {isExcel ? "Load completed example" : "Use example"}
        </button>
      </div>
      {work.sample && <p role="status">Salma’s fictional example is loaded. Check the contribution before you confirm it.</p>}
      {!isExcel && !prior && <>
        <label>Repository link (optional)
          <input type="url" value={work.repo} placeholder="https://example.com/…" maxLength={2048} onChange={e => change({ repo: e.target.value, sample: false })} />
        </label>
        <p className={layout.hint}>Example links are placeholders. This demo never opens a repository.</p>
        <label>Test output<textarea rows={4} value={work.results} className={styles.output} maxLength={3000}
          placeholder="Paste results for all three tests." onChange={e => change({ results: e.target.value, sample: false })} /></label>
      </>}
      <label>{isExcel ? "What did you do yourself?" : "What did you write yourself?"}
        <textarea rows={4} value={work.mine} maxLength={1000} placeholder={isExcel ? "I made…" : "I wrote…"}
          onChange={e => change({ mine: e.target.value, sample: false })} />
      </label>
      <p className={layout.hint}>Put your own work first. Keep team details in another sentence.</p>
      <label className={common.check}><input type="checkbox" checked={work.confirmed}
        onChange={e => change({ confirmed: e.target.checked })} />I confirm this describes my own work.</label>
      <ErrorMessage message={error} />
      <div className={layout.actions}><Next>Review evidence</Next></div>
    </form>
  </div>;
}

export function Paused({ session, stored, resume, load }: {
  session: Session; stored: boolean; resume: () => void; load: () => void;
}) {
  const work = current(session);
  return <div className={styles.project}>
    <section className={layout.panel}>
      {session.answer === "yes" ? <>
        <h2>Your example</h2><p>{work.mine || "Describe your work when you return."}</p>
      </> : <>
        <h2>{plans[session.plan].title}</h2>
        <p>{work.done.filter(Boolean).length} of {work.done.length} steps checked</p>
        <Steps plan={session.plan} work={work} />
      </>}
      <div className={layout.actions}><button className={common.primary} onClick={resume}>Resume project <Icon name="arrow" /></button></div>
    </section>
    <aside className={layout.rail}>
      <h2>Try a later session</h2>
      <p>Load Salma’s completed example to see what she brought back. It replaces the current practice notes.</p>
      <button className={common.link} onClick={load}>Load completed example <Icon name="arrow" /></button>
      <p>{stored ? "Reopen your checklist from Samples. Personal text and links stay in this tab only." : "Storage is unavailable. Keep this tab open to resume."}</p>
    </aside>
  </div>;
}
