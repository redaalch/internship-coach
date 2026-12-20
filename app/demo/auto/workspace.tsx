import { useState, type ReactNode } from "react";
import { Dialog, Heading, Icon } from "../ui";
import {
  comparison, isNode, isTesting, startEdit, story, type Application, type AutoScreen, type AutoSession, type Submission,
} from "./application";
import { Drafts, PostingButton } from "./documents";
import { Editor, Preview } from "./editor";
import common from "../demo.module.css";
import styles from "./auto.module.css";

type Coach = (page: "patterns" | "question") => void;

function Requirements({ app, edit, coach }: { app: Application; edit?: (index: number) => void; coach?: Coach }) {
  const rows = comparison(app);
  return <section className={styles.panel + " " + styles.review}>
    <h2>Requirements &amp; evidence</h2>
    {rows.map((row, index) => <article key={index} aria-label={row.wording} className={styles.row}>
      <div><h3>{row.wording}</h3><small>{row.priority}</small></div>
      <div>
        <div className={styles.state} data-status={row.status}>
          <Icon name={row.status === "supported" ? "found" : row.status} />{row.label}
        </div>
        {row.gap ? <p>You confirmed this privately. Your drafts leave it out.</p>
          : row.evidence.length ? row.evidence.map((e, i) => <p key={i} dir="auto">“{e.wording}”</p>)
            : <p>You may have done this without mentioning it.</p>}
        {edit && <button className={common.link} onClick={() => edit(index)}>
          <Icon name="edit" />{isNode(row.wording) ? "Make changes" : row.evidence.length ? "Edit sentence" : "Add example"}
        </button>}
        {coach && isTesting(row.wording) && <div><button className={common.link} onClick={() => coach(row.gap ? "patterns" : "question")}>
          <Icon name="learning" />Practice API testing
        </button></div>}
      </div>
    </article>)}
  </section>;
}

function Coaching({ app, coach }: { app: Application; coach?: Coach }) {
  const [open, setOpen] = useState(false);
  const testing = comparison(app).find(r => isTesting(r.wording));
  return <>
    <button className={common.link} onClick={() => setOpen(true)}>Explore coaching</button>
    {open && <Dialog title="Private coaching notes" closeLabel="Back to application" close={() => setOpen(false)}>
      {testing ? <>
        <p><strong>API testing · {testing.priority}</strong></p>
        <p>{testing.gap ? "You said you haven’t written API tests yet. Try checking whether a valid note gets a sharing link."
          : testing.status === "supported" ? "Be ready to describe what you tested, the expected result and what happened."
            : "Have you tested an API before? If you have, add an example that explains the input and the result you checked."}</p>
        {testing.priority === "Preferred" && <p>You can finish this application and practice later.</p>}
      </> : <p>Pick a requirement to practice. Think of a task you can demonstrate and describe the part you did yourself.</p>}
      <p>These notes stay out of the CV and cover letter.</p>
      {coach && <button className={common.primary} onClick={() => coach("patterns")}>Explore saved internships <Icon name="arrow" /></button>}
    </Dialog>}
  </>;
}

const labels = {
  application: ["Review your application.", "Check your examples against the posting before you use the drafts."],
  edit: ["What did you build?", "Clarify your part in the shared notes app."],
  preview: ["Preview changes.", "Review both drafts and your private comparison. Nothing has changed yet."],
  finish: ["Your application is ready.", "Download both documents and apply directly with the employer."],
  submitted: ["Your submitted application.", "You marked this application as submitted elsewhere. This copy is read-only."],
};

export function ApplicationFrame({ posting, children }: { posting: Application["posting"]; children: ReactNode }) {
  return <div className={styles.workspace}>
    {children}
    {posting.id === story.target_id && <footer className={styles.footer}>
      <span>Fictional application</span><time dateTime={story.demo_date}>14 May 2027</time>
    </footer>}
  </div>;
}

type Props = {
  screen: AutoScreen;
  app: Application;
  session: AutoSession;
  update: (next: AutoSession) => void;
  navigate: (screen: AutoScreen | "mode" | "home", replace?: boolean) => void;
  submit: () => void;
  copy?: Submission;
  coach?: Coach;
};

export default function AutoWorkspace({ app, screen, session, update, navigate, submit, copy, coach }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [title, lead] = labels[screen];
  const { draft, edit, preview, undo } = session;

  function cancel() {
    update({ draft, undo });
    navigate("application", true);
  }

  function back() {
    if (screen === "submitted") navigate("home");
    else if (screen === "application") navigate("mode");
    else if (screen === "preview") navigate("edit", true);
    else navigate("application", true);
  }

  return <ApplicationFrame posting={app.posting}>
    <div className={styles.top}>
      <button onClick={back}><Icon name="back" />
        {screen === "submitted" ? "Home" : screen === "application" ? "Switch mode" : screen === "preview" ? "Edit correction" : "Application"}
      </button>
      {screen === "application" && edit && <button className={common.link} onClick={() => navigate("edit")}>Resume edit</button>}
    </div>
    <div className={styles.heading}>
      <div><Heading title={title}>{lead}</Heading></div>
      <PostingButton posting={app.posting} />
    </div>
    {screen === "application" && undo && <div className={styles.notice} role="status">
      <Icon name="found" />CV, cover letter and comparison updated.
      <button className={common.link} onClick={() => update({ draft: undo })}>Undo</button>
    </div>}
    {screen === "application" && <div className={styles.split}>
      <Requirements coach={coach} app={app} edit={index => {
        if (edit?.index !== index) update({ draft, undo, edit: startEdit(index, draft) });
        navigate("edit");
      }} />
      <section className={styles.rail}>
        <Drafts app={app} finish={() => navigate("finish")} />
        <Coaching coach={coach} app={app} />
      </section>
    </div>}
    {screen === "edit" && edit && <Editor app={app} edit={edit} cancel={cancel}
      update={next => update({ draft, undo, edit: next })}
      preview={next => { update({ draft, undo, edit, preview: next }); navigate("preview"); }} />}
    {screen === "preview" && edit && preview && <Preview app={app} draft={preview} index={edit.index} cancel={cancel}
      apply={() => { update({ draft: preview, undo: draft }); navigate("application", true); }} />}
    {screen === "finish" && <div className={styles.equal}>
      <section className={styles.panel}><Drafts app={app} /></section>
      <aside className={styles.rail}>
        <h2>After you apply</h2>
        <p>Keep a read-only copy of the documents you used. Internship Coach won’t send anything.</p>
        <button className={common.secondary} onClick={() => setConfirming(true)}>Mark as submitted elsewhere</button>
        <div className={styles.more}><Coaching coach={coach} app={app} /></div>
      </aside>
    </div>}
    {screen === "submitted" && copy && <div className={styles.split}>
      <Requirements coach={coach} app={copy} />
      <section className={styles.rail}>
        <Drafts app={copy} locked />
        <p className={styles.private}><Icon name="lock" />{copy.stored
          ? "Saved on this device. Reopen the copy from Samples."
          : "This copy stays in this tab only. Download it before leaving or refreshing."}</p>
        <Coaching coach={coach} app={copy} />
      </section>
    </div>}
    {confirming && <Dialog title="Lock this copy?" close={() => setConfirming(false)}>
      <p>Confirm that you already applied for {app.posting.role}{app.posting.employer && " at " + app.posting.employer} elsewhere.</p>
      <p>This locks both documents and the comparison. Nothing will be sent. Only fictional samples can be kept after a refresh.</p>
      <button className={common.primary} onClick={() => { setConfirming(false); submit(); }}>Confirm submission elsewhere</button>
    </Dialog>}
  </ApplicationFrame>;
}
