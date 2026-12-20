import { useState, type ReactNode } from "react";
import { ErrorMessage, Icon, Next } from "../ui";
import { comparison, exampleFor, isNode, isTesting, letterExcerpt, propose, type Application, type Draft, type Edit } from "./application";
import { OriginalCV } from "./documents";
import styles from "./auto.module.css";
import common from "../demo.module.css";

export function Editor({ app, edit, update, preview, cancel }: {
  app: Application; edit: Edit; update: (edit: Edit) => void; preview: (draft: Draft) => void; cancel: () => void;
}) {
  const [error, setError] = useState("");
  const row = comparison(app)[edit.index];
  const line = row.evidence[0]?.wording;
  const example = exampleFor(row, app);
  const testing = app.posting.requirements.some(r => isTesting(r.wording));
  function change(patch: Partial<Edit>) {
    setError("");
    update({ ...edit, ...patch });
  }

  function submit() {
    const result = propose(app, edit);
    if ("error" in result) return setError(result.error);
    if ("followUp" in result) {
      update(result.followUp);
      requestAnimationFrame(() => document.getElementById("public-sentence")?.focus());
      return;
    }
    preview(result.draft);
  }

  return <div className={styles.equal}>
    <aside className={styles.rail}>
      <h2>{row.wording}</h2>
      <p>{row.priority}{app.posting.employer && " · " + app.posting.employer}</p>
      <div className={styles.quote}>
        <span>Current CV line</span>
        {line ? <blockquote>“{line}”</blockquote> : <p>No example in the CV yet.</p>}
      </div>
      <p>{row.status === "supported" ? "Check that the sentence describes exactly what you did."
        : isNode(row.wording) && line ? "The CV names the team. Which part of the API did you personally write?" : row.question}</p>
      <OriginalCV />
    </aside>
    <form className={styles.panel + " " + styles.editor} onSubmit={e => { e.preventDefault(); submit(); }}>
      <div className={common.between}>
        <h2>Your contribution</h2>
        {example && <button className={common.link} type="button" onClick={() => {
          change({ request: example, sentence: "", manual: false });
          document.getElementById("request")?.focus();
        }}>Use example</button>}
      </div>
      <label>What did you do yourself?
        <textarea id="request" value={edit.request} maxLength={1200} rows={5} placeholder="I built the part that…"
          aria-describedby="request-privacy" onChange={e => change({ request: e.target.value, manual: false })} />
      </label>
      <p id="request-privacy" className={styles.hint}>{testing
        ? "You can mention gaps in API testing here. They stay in your private coaching notes."
        : "Keep personal notes here. You’ll review the public wording before applying it."}</p>
      {edit.manual && <>
        <label>Which sentence should appear in both drafts?
          <textarea id="public-sentence" value={edit.sentence} dir="auto" rows={3} maxLength={600}
            onChange={e => change({ sentence: e.target.value })} />
        </label>
        <p className={styles.hint}>Write one sentence about your work on “{row.wording}”. Leave private details out.</p>
        {testing && !isTesting(row.wording) && <label className={common.check}>
          <input type="checkbox" checked={edit.testingGap} onChange={e => change({ testingGap: e.target.checked })} />
          I haven’t written API tests yet.
        </label>}
      </>}
      <ErrorMessage message={error} />
      <div className={styles.actions}>
        <button className={common.secondary} type="button" onClick={cancel}>Cancel</button>
        <Next>Preview changes</Next>
      </div>
    </form>
  </div>;
}

function Difference({ title, before, after }: { title: string; before: ReactNode; after: ReactNode }) {
  return <section className={styles.diff} aria-label={title}>
    <h3>{title}</h3>
    <div><span>Current</span>{before}</div>
    <div><span>Proposed</span>{after}</div>
  </section>;
}

export function Preview({ app, draft, index, apply, cancel }: {
  app: Application; draft: Draft; index: number; apply: () => void; cancel: () => void;
}) {
  const before = comparison(app);
  const after = comparison({ posting: app.posting, draft });
  const oldLine = before[index].evidence[0]?.wording;
  const changed = app.draft.lines.indexOf(oldLine);
  const newLine = draft.lines[changed < 0 ? draft.lines.length - 1 : changed];
  function statuses(rows: typeof before) {
    return rows.map((row, i) => (i === index || before[i].label !== after[i].label) &&
      <p key={i}>{row.wording} · {row.label}</p>);
  }
  return <section className={styles.panel}>
    <div className={styles.titles} aria-hidden="true"><span>Where</span><span>Current</span><span>Proposed</span></div>
    <Difference title="CV" before={oldLine || "No example yet"} after={newLine} />
    <Difference title="Cover letter" before={letterExcerpt(app.draft)} after={letterExcerpt(draft)} />
    <Difference title="Comparison" before={statuses(before)} after={statuses(after)} />
    <div className={styles.confirm}>
      <p className={styles.private}><Icon name="lock" />Only you see the comparison. The downloads include just your drafts.</p>
      <div className={styles.actions}>
        <button className={common.secondary} onClick={cancel}>Cancel</button>
        <button className={common.primary} onClick={apply}>Apply changes <Icon name="arrow" /></button>
      </div>
    </div>
  </section>;
}
