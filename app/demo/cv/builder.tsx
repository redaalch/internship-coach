import { useState } from "react";
import { Dialog, Icon } from "../ui";
import CVDocument from "./document";
import WritingAssistant from "./assistant";
import {
  changePanel, editEntry, empty, fixture, newCV, sections, undo,
  type BuilderState, type Entry, type Profile, type Section, type Template,
} from "./model";
import common from "../demo.module.css";
import styles from "./builder.module.css";

const titles: Record<Section, string> = {
  Education: "Degree or qualification", Projects: "Project title", Experience: "Role and organization", Skills: "Skill group",
};
const profileFields: [keyof Profile, string][] = [
  ["name", "Full name"], ["role", "Headline"], ["location", "Location"], ["email", "Email"],
  ["summary", "Profile summary"], ["languages", "Languages"],
];
type Props = { state: BuilderState; save: (next: BuilderState) => void };

function ProfileFields({ state, save }: Props) {
  const { data } = state;
  return <div className={styles.fields}>
    {profileFields.map(([key, label]) => {
      const props = {
        value: data.Profile[key], dir: "auto",
        onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
          save(changePanel(state, { ...data, Profile: { ...data.Profile, [key]: event.target.value } }, key));
        },
      };
      return <label key={key}>{label}
        {key === "summary" ? <textarea rows={4} maxLength={1200} {...props} /> : <input maxLength={200} {...props} />}
      </label>;
    })}
  </div>;
}

function Entries({ state, save, section }: Props & { section: Section }) {
  const [asking, ask] = useState(false);
  const { data, revisit, selected } = state;
  const items = data[section];
  const index = selected[section];
  const entry = items[index];
  const available = revisit?.section === section && revisit.index === index && revisit.original === entry?.text ? revisit : undefined;
  const noun = { Education: "qualification", Projects: "project", Experience: "role", Skills: "group" }[section];
  const example = section === "Projects" && state.sample && entry?.title === fixture.project.title;
  const text = section === "Projects" ? ["Projects", entry?.title, entry?.text].join("\n") : "";
  function edit(patch: Partial<Entry>) { save(editEntry(state, section, index, patch)); }
  function select(index: number, next = state) {
    save({ ...next, selected: { ...selected, [section]: index } });
  }
  function replace(entries: Entry[], index: number) {
    select(index, changePanel(state, { ...data, [section]: entries }));
    requestAnimationFrame(() => document.getElementById("entry-title")?.focus());
  }

  return <>
    <div className={styles.entryNav}>
      {items.length > 1 && <select aria-label={"Choose " + noun} value={index} onChange={event => select(Number(event.target.value))}>
        {items.map((item, i) => <option key={i} value={i}>{item.title.trim() || "Untitled " + noun + " " + (i + 1)}</option>)}
      </select>}
      <button className={common.link} onClick={() => replace([...items, empty], items.length)}><Icon name="plus" />Add {noun}</button>
    </div>
    {entry && <>
      <div className={styles.fields}>
        <label>{titles[section]}<input id="entry-title" value={entry.title} dir="auto" maxLength={180} onChange={e => edit({ title: e.target.value })} /></label>
        {section !== "Skills" && <label>Dates<input value={entry.dates} placeholder="Year or date range" dir="auto" maxLength={80} onChange={e => edit({ dates: e.target.value })} /></label>}
      </div>
      <div className={styles.line}>
        <div className={common.between}>
          <label htmlFor="entry-text">{section === "Skills" ? "Skills to include" : "Description"}</label>
          {example && !entry.text.trim() && <button className={common.link} onClick={() => {
            edit({ text: fixture.project.original });
            document.getElementById("entry-text")?.focus();
          }}>Use example</button>}
        </div>
        <textarea id="entry-text" rows={3} dir="auto" value={entry.text} maxLength={3000}
          placeholder={example ? fixture.project.original : section === "Skills" ? "List your skills" : "What did you do?"}
          onChange={e => edit({ text: e.target.value })} />
        <div className={styles.lineActions}>
          <button className={styles.ask} disabled={!entry.text.trim()} onClick={() => ask(true)}>
            <Icon name="edit" />Ask AI
          </button>
          {available && <button className={common.link} onClick={() => ask(true)}>Review suggestions</button>}
          <button className={styles.remove} aria-label={"Remove " + noun} title={"Remove " + noun}
            onClick={() => replace(items.filter((_, i) => i !== index), 0)}><Icon name="remove" /></button>
        </div>
      </div>
      {section === "Projects" && entry.text.trim() && <a className={common.link} download="CV-project.txt"
        href={"data:text/plain;charset=utf-8," + encodeURIComponent(text)}>Download project <Icon name="download" /></a>}
      {asking && <WritingAssistant section={section} index={index} entry={entry} revisit={available}
        close={() => ask(false)} apply={(suggestion, line) => {
          save(editEntry(state, section, index, { text: line }, suggestion));
          ask(false);
        }} />}
    </>}
  </>;
}

function Layouts({ state, save }: Props) {
  return <div className={styles.layouts} role="group" aria-label="CV layout">
    {fixture.templates.map(template =>
      <button key={template} aria-pressed={state.template === template} onClick={() => save({ ...state, template: template as Template })}>
        <span aria-hidden="true" className={styles.mini} data-style={template}><i /><i /><i /></span>
        {template}
      </button>)}
  </div>;
}

function Editor({ state, save }: Props) {
  const { panel, previous } = state;
  return <section className={styles.editor} aria-label="Edit CV">
    <div className={styles.editorTitle}>
      <h2>Sections</h2>
      {previous && <button className={common.link} onClick={() => {
        save(undo(state));
        requestAnimationFrame(() => document.querySelector<HTMLElement>(
          previous.suggestion ? "#entry-text" : `[aria-controls="edit-${previous.panel}"]`
        )?.focus());
      }}><Icon name="back" />Undo</button>}
    </div>
    <div role="status" className={styles.status}>
      {previous?.suggestion ? "Change applied to " + previous.panel + "." : state.revisit ? "Original line restored." : ""}
    </div>
    {(["Profile", ...sections] as const).map(name => <section key={name} className={styles.section}>
      <h3><button className={styles.row} aria-expanded={panel === name} aria-controls={"edit-" + name}
        onClick={() => save({ ...state, panel: name })}>
        {name}<Icon name="next" />
      </button></h3>
      <div className={styles.form} id={"edit-" + name} hidden={name !== panel}>
        {panel === name && (name === "Profile" ? <ProfileFields state={state} save={save} />
          : <Entries state={state} save={save} section={name} />)}
      </div>
    </section>)}
    <p className={styles.note}>{state.sample ? "Fictional sample · " : ""}Changes stay in this tab. Save a PDF before refreshing.</p>
  </section>;
}

export default function Builder({ state, save, back, from }: Props & { back: () => void; from: string }) {
  const [preview, showPreview] = useState(false);
  const [zoom, enlarge] = useState(false);
  const [options, showOptions] = useState(false);
  function replace(sample: boolean) {
    save(newCV(sample));
    showOptions(false);
    showPreview(false);
  }
  return <div className={styles.builder} data-preview={preview}>
    <div className={styles.bar}>
      <button onClick={back}><Icon name="back" />{from}</button>
      <button className={common.link} onClick={() => showOptions(true)}>CV options</button>
    </div>
    <div className={styles.tools}>
      <h1 tabIndex={-1}>CV builder</h1>
      <Layouts state={state} save={save} />
      <button className={common.primary} onClick={() => window.print()}>Print / Save as PDF <Icon name="download" /></button>
    </div>
    <div className={styles.toggle} role="group" aria-label="CV view">
      <button aria-pressed={!preview} onClick={() => showPreview(false)}>Edit</button>
      <button aria-pressed={preview} onClick={() => showPreview(true)}>Preview</button>
    </div>
    <div className={styles.columns}>
      <Editor state={state} save={save} />
      <div className={styles.preview}>
        <button className={styles.zoom} aria-pressed={zoom} onClick={() => enlarge(!zoom)}>{zoom ? "Fit to screen" : "Zoom in"}</button>
        <div className={styles.scroll} data-zoom={zoom}>
          <CVDocument data={state.data} template={state.template} />
        </div>
      </div>
    </div>
    {options && <Dialog title="CV options" close={() => showOptions(false)}>
      <p>Starting over replaces this demo CV, including your edits.</p>
      <button className={common.primary} onClick={() => replace(false)}>Start a blank CV</button>
      <button className={common.link} onClick={() => replace(true)}>Load Salma’s sample CV</button>
      <p>The live workspace opens separately. Demo data stays here.</p>
      <div className={styles.links}>
        <a className={common.link} href="/experience" target="_blank" rel="noopener noreferrer">Start a CV in a new tab</a>
        <a className={common.link} href="/cv" target="_blank" rel="noopener noreferrer">Open existing CV preview</a>
      </div>
    </Dialog>}
  </div>;
}
