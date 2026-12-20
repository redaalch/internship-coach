import { useState } from "react";
import { Dialog, Icon } from "../ui";
import { comparison, isNode, type Application } from "../auto/application";
import { catalog, jobs, postings, skills, type Job, type Session, type Skill, type Stage } from "./model";
import common from "../demo.module.css";
import layout from "../auto/auto.module.css";
import styles from "./coaching.module.css";

function deadline(job: Job) {
  return new Date(job.deadline).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
}

export function Role({ job }: { job: Job }) {
  return <>
    <p>{job.internship} · Apply by {deadline(job)}</p>
    {(["required", "preferred"] as const).map(priority => {
      const list = skills.filter(skill => job[skill] === priority);
      return list.length > 0 && <div key={priority}>
        <h3>{priority === "required" ? "Required" : "Preferred"}</h3>
        <p>{list.join(" · ")}</p>
      </div>;
    })}
  </>;
}

export function SavedRoles() {
  return <div className={styles.roles}>{jobs.map(job => <details key={job.id}>
    <summary>{job.fictional_employer} · {job.internship}</summary><Role job={job} />
  </details>)}</div>;
}

export function Catalog() {
  const [open, setOpen] = useState(false);
  const [area, setArea] = useState("Testing");
  return <>
    <button className={common.link} onClick={() => setOpen(true)}>Browse all {catalog.length} projects</button>
    {open && <Dialog title="Practice projects" closeLabel="Close" close={() => setOpen(false)}>
      <p>Explore project ideas by area. The demo includes guided practice for T01 and T02.</p>
      <label>Area<select value={area} onChange={event => setArea(event.target.value)}>
        {[...new Set(catalog.map(item => item.area))].map(name => <option key={name}>{name}</option>)}
      </select></label>
      <div className={styles.roles}>
        {catalog.filter(item => item.area === area).map(item => <details key={item.id}>
          <summary>{item.id} · {item.project}</summary>
          <p>{item.skills.split(" | ").join(" · ")} · {item.estimated_hours} hours</p>
          <p>{item.completion_example}.</p>
        </details>)}
      </div>
    </Dialog>}
  </>;
}

export function Patterns({ session, base, go }: { session: Session; base: Application; go: (stage: Stage) => void }) {
  const [selected, choose] = useState<Skill>("API testing");
  const [role, open] = useState<Job>();
  const group = postings(selected);
  const testing = postings("API testing");
  const rows = comparison(base);
  const gap = session.answer === "no" || (!session.answer && base.draft.testingGap);
  const approved = session.approved;
  const resume = session.started && session.answer !== "unsure";
  const next = approved ? "profile" : resume ? "practice" : gap ? "project" : "question";

  function status(skill: Skill) {
    if (skill === "API testing") {
      if (approved) return "Example added";
      if (gap) return "No experience yet";
      if (session.answer === "unsure") return "Unconfirmed";
    }
    const row = rows.find(item => skill === "Node.js" ? isNode(item.wording) : item.wording === skill);
    return row?.label ?? "Unconfirmed";
  }
  function select(skill: Skill) {
    choose(skill);
    if (window.matchMedia("(max-width: 800px)").matches) {
      requestAnimationFrame(() => document.getElementById("matching-postings")?.focus());
    }
  }
  return <div className={styles.patterns}>
    <section>
      <div className={styles.strip}>
        <h2>Skills in saved roles</h2>
        <span className={styles.legend}><i data-level="required" />Required <i data-level="preferred" />Preferred</span>
      </div>
      <div className={styles.skills}>
        {skills.map(skill => {
          const { count, required, preferred } = postings(skill);
          return <button key={skill} aria-pressed={selected === skill} aria-controls="matching-postings"
            onClick={() => select(skill)} aria-label={skill + ", " + count + " of " + jobs.length + ", " + required.length + " required, " + preferred.length + " preferred, " + status(skill)}>
            <span><strong>{skill}</strong><small>{status(skill)}</small></span>
            <span aria-hidden="true" className={styles.track}>{jobs.map((job, i) =>
              <i key={job.id} data-level={i < required.length ? "required" : i < count ? "preferred" : ""} />)}</span>
            <span className={styles.count}>{count} <small>of {jobs.length}</small></span><Icon name="next" />
          </button>;
        })}
      </div>
      <div className={styles.nudge}>
        <h3>{approved ? "Your testing example is ready." : "Why focus on API testing?"}</h3>
        <p>{testing.required.length} roles require it and {testing.preferred.length} prefer it. {approved
          ? "Your profile now shows what you tested." : "Atlas Studio lists it as preferred. You can apply today and practice later."}</p>
        <button className={common.primary} onClick={() => go(next)}>
          {approved ? "View new evidence" : resume ? "Resume project" : gap ? "See suggested project" : "Check my experience"}<Icon name="arrow" />
        </button>
        {(gap || resume || approved) && <button className={common.link} onClick={() => go("question")}>Review my answer</button>}
      </div>
    </section>
    <section className={layout.panel + " " + styles.listing} id="matching-postings" tabIndex={-1} aria-live="polite">
      <div className={styles.strip}><h2>{selected}</h2><span>{group.count} of {jobs.length} roles</span></div>
      {(["required", "preferred"] as const).map(priority => <div key={priority}>
        <h3>{priority === "required" ? "Required" : "Preferred"} · {group[priority].length}</h3>
        {group[priority].map(job => <button key={job.id} className={layout.document} onClick={() => open(job)}>
          <span><strong>{job.fictional_employer}</strong><small>{job.internship}</small></span><Icon name="next" />
        </button>)}
      </div>)}
    </section>
    {role && <Dialog title={role.fictional_employer} closeLabel="Close" close={() => open(undefined)}><Role job={role} /></Dialog>}
  </div>;
}
