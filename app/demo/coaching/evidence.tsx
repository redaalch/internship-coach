import { useState } from "react";
import { documents, type Application } from "../auto/application";
import { ErrorMessage, Icon } from "../ui";
import { current, excel, futureCV, lantern, postings, validateLine, type Session, type Stage, type Track } from "./model";
import layout from "../auto/auto.module.css";
import common from "../demo.module.css";
import styles from "./coaching.module.css";

export function Evidence({ session, revise, decide }: {
  session: Session; revise: (line: string) => void; decide: (accept: boolean) => void;
}) {
  const work = current(session);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const line = work.proposal ?? "";
  const tests = session.plan !== "excel" && session.answer !== "yes";
  return <div className={layout.equal}>
    <section className={layout.rail}>
      <div className={styles.strip}>
        <h2>{tests ? (work.sample ? "Three tests passed" : "Your test output") : "What you did"}</h2>
        <span>{work.sample ? "Simulated review" : "Self-reported"}</span>
      </div>
      {tests && (work.sample ? <ul className={styles.results}>
        {work.results.split("\n").map(result => <li key={result}><Icon name="found" />{result}</li>)}
      </ul> : <pre className={styles.output}>{work.results}</pre>)}
      <div className={layout.quote}>
        <span>Your contribution</span><blockquote dir="auto">“{work.mine}”</blockquote>
      </div>
      <p>You confirmed your contribution. The demo doesn’t verify authorship.</p>
    </section>
    <section className={layout.panel}>
      <div className={styles.strip}>
        <h2>Proposed CV line</h2>
        {!editing && <button className={common.link} onClick={() => {
          setEditing(true);
          requestAnimationFrame(() => document.getElementById("new-line")?.focus());
        }}><Icon name="edit" />Edit</button>}
      </div>
      {editing ? <label>CV wording
        <textarea id="new-line" value={line} rows={4} maxLength={600}
          onChange={event => { setError(""); revise(event.target.value); }} />
      </label> : <blockquote className={styles.proposal}>{line}</blockquote>}
      <h3>Where this will appear</h3>
      <p>{session.plan === "excel" ? "Your profile and Events Intern CV." :
        "Your profile and the Lantern Code CV draft. The Atlas Studio application stays unchanged."}</p>
      <ErrorMessage message={error} />
      <div className={layout.actions}>
        <button className={common.secondary} onClick={() => decide(false)}>Decline</button>
        <button className={common.primary} onClick={() => {
          const issue = validateLine(session.plan, line);
          if (issue) setError(issue);
          else decide(true);
        }}>Add to profile &amp; CV <Icon name="supported" /></button>
      </div>
    </section>
  </div>;
}

function Copy({ title, body, file }: { title: string; body: string; file: string }) {
  return <article className={layout.panel} aria-label={title}>
    <h2>{title}</h2><p className={common.raw}>{body}</p>
    <a download={file + ".txt"} className={common.link} href={"data:text/plain;charset=utf-8," + encodeURIComponent(body)}>
      Download CV <Icon name="download" />
    </a>
  </article>;
}

export function Profile({ session, base, submitted, track, go, undo, stored }: {
  session: Session; base: Application; submitted: boolean; track: Track; go: (stage: Stage) => void;
  undo: () => void; stored: boolean;
}) {
  const { approved } = session;
  const software = track === "software";
  return <>
    <section className={layout.rail}>
      <h2>Your profile</h2>
      {approved ? <blockquote className={styles.proposal}>{approved.line}</blockquote> : <p>No new example added.</p>}
      {approved && <p>{approved.sample && stored ? "Reopen this CV from Samples on this device." : "Your wording stays in this tab only. Download your CV before refreshing."}</p>}
      <div className={styles.links}>
        {session.previous !== undefined && <button className={common.link} onClick={undo}>Undo</button>}
        <button className={common.link} onClick={() => go(current(session).proposal !== undefined ? "evidence" : "practice")}>
          {session.declined ? "Revisit evidence" : "Review line again"}<Icon name="edit" />
        </button>
        {software && <button className={common.link} onClick={() => go("patterns")}>API testing · {postings("API testing").count} saved roles</button>}
      </div>
    </section>
    <div className={styles.copies}>
      {software && <Copy title={submitted ? "Atlas Studio · Submitted CV" : "Atlas Studio · Original draft"}
        body={documents(base).cv} file="Atlas-Studio-CV" />}
      <Copy title={(software ? lantern.fictional_employer : excel.role) + " · CV draft"}
        body={futureCV(track, session, base)} file={software ? "Lantern-Code-CV" : "Events-Intern-CV"} />
    </div>
  </>;
}
