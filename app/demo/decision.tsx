import { useState } from "react";
import { answers, compare, plans, summary, type Answer, type Decision, type Plan, type Snapshot } from "./model";
import { Action, Dialog, Facts, Icon, Next, ResultHeading } from "./ui";
import { Evidence, Status } from "./comparison";
import styles from "./demo.module.css";

function Breakdown({ data }: { data: Snapshot }) {
  return <>
    <Facts posting={data.posting} />
    <h3>Requirements &amp; evidence</h3>
    <p className={styles.hint}>Open a requirement to see the evidence.</p>
    <div className={styles.breakdown}>
      {compare(data).map((row, index) => <details key={index}>
        <summary>
          <span>{row.wording}<span className={styles.hint}>{row.priority}</span></span>
          <Status row={row} />
          <Icon name="plus" />
        </summary>
        <Evidence row={row} />
      </details>)}
    </div>
  </>;
}

function AnswerField({ label, value, change }: { label: string; value: Answer; change: (value: Answer) => void }) {
  return <label>{label}
    <select value={value} required onChange={e => change(e.target.value as Answer)}>
      <option value="">Not checked</option>
      {answers.map(answer => <option key={answer}>{answer}</option>)}
    </select>
  </label>;
}

export function Decide({ data, edit, back, record }: {
  data: Snapshot; edit: (decision: Decision) => void; back: () => void; record: () => void;
}) {
  const { posting, decision } = data;
  const [recorded, setRecorded] = useState(false);
  const sample = posting.id === "example-studio" && data.entries.some(e => e.kind === "own" && e.text === "I built the React note editor.");
  function update(patch: Partial<Decision>) {
    edit({ ...decision, ...patch });
  }
  function example() {
    const plan = decision.plan || "Prepare application";
    const { reason, action } = plans[plan];
    update({ plan, reason, action });
  }
  return <>
    <ResultHeading title="Decide the next step." posting={posting}>
      Review the opportunity, then choose what you want to do next.
    </ResultHeading>
    <div className={styles.split}>
      <section className={styles.panel}>
        <h2>Check the opportunity</h2>
        <p>Consider eligibility, dates and the application deadline separately from your examples.</p>
        <Breakdown data={data} />
        <button className={styles.link} onClick={back}>Review full comparison <Icon name="arrow" /></button>
      </section>
      {recorded ? <section className={styles.panel}>
        <h2 id="recorded" tabIndex={-1}>Decision recorded</h2>
        <p>Your plan is in this tab. Save a copy or take the summary with you.</p>
        <PlanSummary decision={decision} />
        <div className={styles.bottom}>
          <button className={styles.link} onClick={() => setRecorded(false)}>Edit decision</button>
          <button className={styles.primary} onClick={record}>Save comparison <Icon name="arrow" /></button>
        </div>
      </section> : <form className={styles.panel} onSubmit={event => {
        event.preventDefault();
        setRecorded(true);
        requestAnimationFrame(() => document.getElementById("recorded")?.focus());
      }}>
        <h2>Your next step</h2>
        <p>Choose one action and record why.</p>
        <div className={styles.fields}>
          <AnswerField label="Do you meet the eligibility criteria?" value={decision.eligibility} change={eligibility => update({ eligibility })} />
          <AnswerField label="Do the dates fit your plans?" value={decision.dates} change={dates => update({ dates })} />
        </div>
        <label className={styles.check}>
          <input type="checkbox" required checked={decision.reviewed} onChange={e => update({ reviewed: e.target.checked })} />
          I’ve reviewed the application deadline.
        </label>
        <fieldset className={styles.plans} aria-label="Choose your next step">
          {(Object.keys(plans) as Plan[]).map(plan => <label key={plan}>
            <input type="radio" name="plan" value={plan} required checked={decision.plan === plan} onChange={() => update({ plan })} />
            <span>{plan}<span className={styles.hint}>{plans[plan].hint}</span></span>
          </label>)}
        </fieldset>
        {sample && <button type="button" className={styles.link} onClick={example}>Use example reason and action</button>}
        <label>Why this choice?
          <textarea rows={2} required placeholder="What led you to this decision?" value={decision.reason} onChange={e => update({ reason: e.target.value })} />
        </label>
        <label>What will you do next?
          <input required placeholder="Enter a concrete next action" value={decision.action} onChange={e => update({ action: e.target.value })} />
        </label>
        <div className={styles.bottom}>
          <p className={styles.hint}>You prepare and submit applications outside Internship Coach.</p>
          <Next disabled={!!(decision.reason && !decision.reason.trim() || decision.action && !decision.action.trim())}>Record decision</Next>
        </div>
      </form>}
    </div>
  </>;
}

function PlanSummary({ decision }: { decision: Decision }) {
  return <div className={styles.plan}>
    <p className={styles.hint}>Eligibility · {decision.eligibility} &nbsp; Dates fit · {decision.dates} &nbsp; Deadline reviewed</p>
    <h3>{decision.plan}</h3>
    <p dir="auto">{decision.reason}</p>
    <div><p className={styles.hint}>Next action</p><strong dir="auto">{decision.action}</strong></div>
  </div>;
}

function CopySummary({ data }: { data: Snapshot }) {
  const [copy, setCopy] = useState<"copied" | "manual">();
  const content = summary(data);
  async function copyText() {
    try {
      await navigator.clipboard.writeText(content);
      setCopy("copied");
    } catch {
      setCopy("manual");
      requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>("#copy-text")?.select());
    }
  }
  return <>
    <button className={styles.secondary} onClick={copyText}>Copy summary <Icon name="copy" /></button>
    {copy === "copied" && <p role="status">Summary copied.</p>}
    {copy === "manual" && <label>Copy this summary manually
      <textarea id="copy-text" readOnly value={content} rows={8} />
    </label>}
    <a className={styles.link} download="internship-comparison.txt"
      href={`data:text/plain;charset=utf-8,${encodeURIComponent(content)}`}>Download summary</a>
  </>;
}

export type Location = "device" | "memory" | "blocked";

export function Save({ data, location, save, reopen, opened, replace }: {
  data: Snapshot; location?: Location; save: () => void; reopen: () => void; opened: boolean; replace: boolean;
}) {
  const [account, setAccount] = useState("");
  return <>
    <ResultHeading title={opened ? "Saved comparison." : "Save your comparison."} posting={data.posting}>
      Keep your evidence and next action together so you can return to them later.
    </ResultHeading>
    <div className={styles.save}>
      <section className={styles.panel}>
        <h2>{opened ? "Your comparison" : "What you’ll keep"}</h2>
        <Breakdown data={data} />
        <PlanSummary decision={data.decision} />
        <details className={styles.sources}>
          <summary>View original posting</summary><div className={styles.raw} dir="auto">{data.posting.original}</div>
        </details>
      </section>
      <section className={styles.panel}>
        {location ? <>
          <h2 id="saved-copy" tabIndex={-1}>{opened ? "Salma Idrissi’s demo copy" : "Comparison saved"}</h2>
          <p role="status">{location === "device"
            ? "The example posting, experience, evidence and decision are saved in this browser on this device. You can reopen them from the demo home page."
            : location === "memory"
              ? "Your edits are in this tab only. Copy or download the summary before refreshing or leaving the demo."
              : "Browser storage is unavailable. This copy stays in this tab until you refresh or leave the demo."}</p>
          {!opened && <button className={styles.primary} onClick={reopen}>Open saved comparison <Icon name="arrow" /></button>}
        </> : <>
          <h2>Come back to this later.</h2>
          <p>Use a fictional account to save the sample on this device. Personal edits stay in this tab.</p>
          <div className={styles.options}>
            <Action title="Create account" hint="Try saving with a new demo account." onClick={() => setAccount("Create account")} />
            <Action title="Sign in" hint="Use the existing sample account." onClick={() => setAccount("Sign in")} />
          </div>
        </>}
        <div className={styles.footnote}>
          <h3>{location ? "Keep your own copy" : "Prefer to stay a guest?"}</h3>
          <p>Copy the summary and keep it wherever you like.</p>
          <CopySummary data={data} />
        </div>
      </section>
    </div>
    {account && <Dialog title={account} close={() => setAccount("")}>
      <p>Simulate account access as <strong>Salma Idrissi</strong> (salma@example.com). No real account is created or contacted.</p>
      <p>{replace && "This will replace your previous demo copy in this tab. "}Only the fictional example can be saved across visits.</p>
      <button className={styles.primary} onClick={() => {
        setAccount("");
        save();
        requestAnimationFrame(() => document.getElementById("saved-copy")?.focus());
      }}>Save as Salma</button>
    </Dialog>}
  </>;
}
