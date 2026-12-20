import { useState } from "react";
import { evidenceStatuses, type ComparisonRow } from "../../lib/comparison";
import { compare, correct, nodeExample, sourceLabels, type Comparison, type Contribution, type Correction } from "./model";
import { EntryFields } from "./experience";
import { Icon, Next, ProjectText, ResultHeading } from "./ui";
import styles from "./demo.module.css";

export function Status({ row }: { row: ComparisonRow }) {
  return <span className={styles.status}><Icon name={row.status} />{evidenceStatuses[row.status]}</span>;
}

export function Evidence({ row }: { row: ComparisonRow }) {
  return <div className={styles.evidence}>
    {row.evidence.map((item, i) => <p key={i} dir="auto"><strong>“{item.wording}”</strong></p>)}
    <p className={styles.hint}>{row.explanation}</p>
  </div>;
}

function Sources({ data }: { data: Comparison }) {
  return <details className={styles.sources}>
    <summary>View original posting and confirmed experience</summary>
    <div>
      <h3>Original posting</h3><p className={styles.raw} dir="auto">{data.posting.original}</p>
      <h3>Original experience</h3><ProjectText projects={data.projects} />
      <h3>Confirmed contributions</h3>
      {data.entries.map((item, i) => <p key={i}>{sourceLabels[item.kind]} · <bdi>{item.text}</bdi></p>)}
      {data.corrections.map(({ index, entry }) => <p key={index}>
        Correction for {data.posting.requirements[index].wording} · {sourceLabels[entry.kind]} · <bdi>{entry.text}</bdi>
      </p>)}
    </div>
  </details>;
}

export function Results({ data, clarify, undo, decide, coach, nextLabel = "Continue to decision" }: {
  data: Comparison; clarify: (index: number) => void; undo?: () => void; decide: () => void; coach?: () => void;
  nextLabel?: string;
}) {
  const rows = compare(data);
  return <>
    <ResultHeading title="Compare requirements." posting={data.posting} facts>
      Review the employer’s requirements alongside your confirmed experience. Clarify anything that needs more detail.
    </ResultHeading>
    <Sources data={data} />
    <section className={styles.table}>
      <div className={styles.between}>
        <h2>Requirement by requirement</h2>
        <span className={styles.hint}>{rows.length} {rows.length === 1 ? "requirement" : "requirements"}</span>
      </div>
      <div className={styles.columns} aria-hidden="true"><span>Original requirement / priority</span><span>Evidence status</span><span>Your evidence and explanation</span></div>
      {rows.map((row, index) => <article key={index} className={styles.row} aria-labelledby={`requirement-${index}`} id={`result-${index}`} tabIndex={-1}>
        <div><h3 id={`requirement-${index}`} dir="auto">“{row.wording}”</h3><p className={styles.hint}>{row.priority}</p></div>
        <div>
          <Status row={row} />
          <div className={styles.rowActions}>
            <button className={styles.link} onClick={() => clarify(index)}><Icon name="edit" />Clarify or correct</button>
            {coach && row.wording === "API testing" && <button className={styles.link} onClick={coach}>Explore coaching</button>}
            {undo && data.corrections.at(-1)?.index === index && <button className={styles.link} onClick={undo}>Undo</button>}
          </div>
        </div>
        <Evidence row={row} />
      </article>)}
      <div className={styles.bottom}>
        <p className={styles.hint}>Only work you personally completed can support a requirement. Missing evidence means there’s no confirmed example here. You may still have the skill.</p>
        <button className={styles.primary} onClick={decide}>{nextLabel} <Icon name="arrow" /></button>
      </div>
    </section>
  </>;
}

export function Clarify({ data, index, draft, edit, cancel, apply }: {
  data: Comparison; index: number; draft?: Contribution; edit: (entry: Contribution) => void;
  cancel: () => void; apply: (change: Correction) => void;
}) {
  const [preview, setPreview] = useState(false);
  const row = compare(data)[index];
  const previous = data.corrections.find(c => c.index === index)?.entry;
  const matched = data.entries.find(e => e.text === row.evidence[0]?.wording);
  const item = draft ?? previous ?? { kind: "own", project: matched?.project ?? "", text: "" };
  const change = { index, entry: item };
  const updated = preview && compare({ ...data, corrections: correct(data.corrections, change) })[index];
  const sample = data.posting.id === "example-studio" && row.wording === "Node.js API development"
    && data.entries.some(e => e.text.replace(/\.$/, "") === "Our team used Node.js");

  return <>
    <ResultHeading title="Clarify or correct evidence." posting={data.posting}>
      Check what was missing or overstated. Describe only the work you actually did.
    </ResultHeading>
    <div className={styles.split}>
      <section className={styles.panel}>
        <h2>Previous comparison</h2>
        <div className={styles.previous}>
          <h3>“{row.wording}”</h3>
          <p className={styles.hint}>{row.priority}</p>
          <Status row={row} />
          <Evidence row={row} />
        </div>
        <Sources data={data} />
      </section>
      <form className={styles.panel} onSubmit={e => {
        e.preventDefault();
        if (preview) apply(change);
        else {
          setPreview(true);
          requestAnimationFrame(() => document.getElementById("preview-title")?.focus());
        }
      }}>
        {updated ? <div className={styles.preview}>
          <h2 tabIndex={-1} id="preview-title">Preview change</h2>
          <p>{sourceLabels[item.kind]}{item.project && ` · ${item.project}`}</p>
          <Status row={updated} />
          <Evidence row={updated} />
          {updated.question && <p>{updated.question}</p>}
          <p>Confirm to update only “{row.wording}”. You can still read your original description.</p>
          <button type="button" className={styles.link} onClick={() => setPreview(false)}>Edit response</button>
        </div> : <>
          <h2>Your correction</h2>
          <p>Describe your contribution to “{row.wording}”. You’ll see how it changes the comparison before you confirm.</p>
          <EntryFields item={item} change={edit} question={row.question || "What did you do yourself?"}
            example={sample ? () => edit({ kind: "own", text: nodeExample, project: matched?.project ?? "" }) : undefined} />
          <p className={styles.hint}>Teammates’ work and tutorials stay separate from your own work.</p>
        </>}
        <div className={styles.bottom}>
          <button type="button" className={styles.secondary} onClick={cancel}>Cancel</button>
          <Next disabled={!item.text.trim()}>{preview ? "Confirm change" : "Preview change"}</Next>
        </div>
      </form>
    </div>
  </>;
}
