import { useRef, useState } from "react";
import { project, sourceLabels, type Contribution, type Kind, type Posting, type Project } from "./model";
import { Action, Comparing, Dialog, ErrorMessage, Heading, Icon, Next, Note, Original, ProjectText } from "./ui";
import styles from "./demo.module.css";

export const blankProject = { title: "", text: "" };
export type Method = "choose" | "cv" | "write";

export function Experience({ posting, method, choose, projects, edit, review, sample = project }: {
  posting: Posting; method: Method; choose: (method: Method) => void;
  projects: Project[]; edit: (projects: Project[]) => void; review: () => void; sample?: Project;
}) {
  const [error, setError] = useState("");
  const [fileNotice, setFileNotice] = useState("");
  const cv = method === "cv";

  function change(value: Project[]) {
    setError("");
    edit(value);
  }
  function update(index: number, patch: Partial<Project>) {
    change(projects.map((item, i) => index === i ? { ...item, ...patch } : item));
  }
  function selectFile(file?: File) {
    setFileNotice(!file ? "" : !/\.pdf$/i.test(file.name)
      ? "Choose a PDF, or type your experience below."
      : "PDF selected on this device. The demo hasn’t read or uploaded it. Paste the relevant text below.");
  }
  return <div className={styles.experience}>
    <div>
      <Heading title="Add your experience.">Tell us about the work you’ve done so you can compare it with the internship requirements.</Heading>
      <Comparing posting={posting} />
      <Note>No account needed.</Note>
    </div>
    {method === "choose" ? <section className={styles.panel}>
      <h2>Choose how to add experience</h2>
      <p>Use a CV you already have, or describe your work in your own words.</p>
      <div className={styles.options}>
        <Action title="Upload CV" icon="file" hint="Select a local PDF or try a sample CV." onClick={() => choose("cv")} />
        <Action title="Describe projects" icon="work" hint="Describe your coursework, projects, club activities or paid work." onClick={() => choose("write")} />
      </div>
      <p className={styles.footnote}>Next, review and confirm your contributions before comparing requirements.</p>
    </section> : <form className={styles.panel} onSubmit={e => {
      e.preventDefault();
      if (projects.some(p => !p.text.trim())) return setError(cv ? "Paste experience from your CV or use the sample CV." : "Describe your work or remove the empty project.");
      review();
    }}>
      <h2>{cv ? "Use a CV" : "Describe your work"}</h2>
      {cv ? <>
        <p>Files stay on your device. This demo can only review text you enter or load from the sample.</p>
        <label>Choose PDF<input type="file" accept=".pdf,application/pdf" onChange={e => selectFile(e.target.files?.[0])} /></label>
        <p role="status" className={styles.hint}>{fileNotice}</p>
      </> : <p>What did you do yourself? Mention any work your teammates did separately.</p>}
      <button type="button" className={styles.link} onClick={() => change([sample])}>
        {cv ? "Use sample CV" : "Use example project"}
      </button>
      {projects.map((item, i) => <div key={i} className={styles.project}>
        <label>Project or activity (optional)<input value={item.title} dir="auto" onChange={e => update(i, { title: e.target.value })} /></label>
        <label>{cv ? "Experience from your CV" : "Project description"}
          <textarea required rows={5} value={item.text} maxLength={30000} dir="auto" onChange={e => update(i, { text: e.target.value })} />
        </label>
        {projects.length > 1 && <button type="button" className={styles.link}
          onClick={() => change(projects.filter((_, index) => index !== i))}>Remove project</button>}
      </div>)}
      {!cv && <button type="button" className={styles.link} onClick={() => change([...projects, blankProject])}>
        <Icon name="plus" />Add another project
      </button>}
      <ErrorMessage message={error} />
      <div className={styles.bottom}>
        <button type="button" className={styles.link} onClick={() => { setError(""); setFileNotice(""); choose("choose"); }}>Change method</button>
        <Next>Continue to review</Next>
      </div>
    </form>}
  </div>;
}

const groups = [
  { kind: "own", icon: "work", hint: "Tasks you personally completed." },
  { kind: "team", icon: "team", hint: "Tasks someone else completed." },
  { kind: "learning", icon: "learning", hint: "Tutorials, courses or practice." },
  { kind: "unclear", icon: "clarify", hint: "The description leaves your role open. You can clarify it later." },
] as const;

export function EntryFields({ item, change, question, example }: {
  item: Contribution; change: (item: Contribution) => void; question?: string; example?: () => void;
}) {
  return <>
    <label>{question || "Description in your own words"}
      <textarea value={item.text} rows={4} required maxLength={30000} dir="auto"
        onChange={e => change({ ...item, text: e.target.value })} />
    </label>
    {example && <button className={styles.link} type="button" onClick={example}>Use example clarification</button>}
    <div className={styles.fields}>
      <label>Type of contribution
        <select value={item.kind} onChange={e => change({ ...item, kind: e.target.value as Kind })}>
          {groups.map(({ kind }) => <option key={kind} value={kind}>{sourceLabels[kind]}</option>)}
        </select>
      </label>
      <label>Project or activity (optional)
        <input value={item.project} dir="auto" onChange={e => change({ ...item, project: e.target.value })} />
      </label>
    </div>
  </>;
}

export function Contributions({ posting, projects, entries, edit, confirmed, confirm, compare }: {
  posting: Posting; projects: Project[]; entries: Contribution[]; edit: (entries: Contribution[]) => void;
  confirmed: boolean; confirm: () => void; compare: () => void;
}) {
  const [editor, setEditor] = useState<{ index: number; item: Contribution }>();
  const [undo, setUndo] = useState<Contribution[]>();
  const compareButton = useRef<HTMLButtonElement>(null);
  function save(next: Contribution[]) {
    setUndo(entries);
    edit(next);
    setEditor(undefined);
  }
  return <div className={styles.review}>
    <div>
      <Heading title="Review your contributions.">Check what you personally did. Separate your work from teammates’ work and learning activities.</Heading>
      <Comparing posting={posting} />
      <Original title="Original experience"><ProjectText projects={projects} /></Original>
    </div>
    <section className={styles.panel}>
      <div className={styles.between}><h2>Review and confirm</h2><span className={styles.hint}>{entries.length} {entries.length === 1 ? "entry" : "entries"}</span></div>
      <p>Edit the summary until it reflects who did each task.</p>
      {groups.map(({ kind, icon, hint }) => {
        const count = entries.filter(item => item.kind === kind).length;
        return count ? <section key={kind} className={styles.group} aria-label={sourceLabels[kind]}>
          <div className={styles.between}><h3><Icon name={icon} />{sourceLabels[kind]}</h3><span>{count}</span></div>
          <p className={styles.hint}>{hint}</p>
          {entries.map((item, index) => item.kind === kind && <div className={styles.statement} key={index}>
            <div><p dir="auto">{item.text}</p><p dir="auto" className={styles.hint}>{item.project}</p></div>
            <button type="button" className={styles.link} onClick={() => setEditor({ item, index })}>Edit</button>
          </div>)}
        </section> : null;
      })}
      <div className={styles.between}>
        <button className={styles.link} onClick={() => setEditor({
          index: entries.length, item: { kind: "unclear", text: "", project: "" },
        })}><Icon name="plus" />Add contribution</button>
        {undo && <button className={styles.link} onClick={() => { edit(undo); setUndo(undefined); }}>Undo</button>}
      </div>
      <div className={styles.footnote}>
        <p role="status">{!entries.length ? "Add at least one contribution to continue." : confirmed
          ? "Experience confirmed. You can now compare the requirements."
          : "Confirm when these descriptions reflect the work and learning you described."}</p>
        <div className={styles.fields}>
          <button className={styles.primary} disabled={!entries.length || confirmed} onClick={() => {
            confirm();
            requestAnimationFrame(() => compareButton.current?.focus());
          }}>{confirmed ? "Experience confirmed" : "Confirm experience"}</button>
          <button ref={compareButton} className={styles.primary} disabled={!confirmed} onClick={compare}>Compare requirements <Icon name="arrow" /></button>
        </div>
        <p className={styles.hint}>Only your confirmed personal work can support a claim about a completed task.</p>
      </div>
    </section>
    {editor && <Dialog title={editor.index === entries.length ? "Add contribution" : "Edit contribution"} close={() => setEditor(undefined)}>
      <form onSubmit={e => {
        e.preventDefault();
        const next = [...entries];
        next[editor.index] = editor.item;
        save(next);
      }}>
        <EntryFields item={editor.item} change={item => setEditor({ ...editor, item })} />
        <div className={styles.bottom}>
          {editor.index < entries.length && <button type="button" className={styles.link}
            onClick={() => save(entries.filter((_, i) => i !== editor.index))}>Remove contribution</button>}
          <Next disabled={!editor.item.text.trim()}>Save contribution</Next>
        </div>
      </form>
    </Dialog>}
  </div>;
}
