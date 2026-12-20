import { useState, type ReactNode } from "react";
import CvDocumentView from "../../../components/cv-document-view";
import type { Posting } from "../model";
import { Dialog, Icon } from "../ui";
import { documents, story, type Application } from "./application";
import common from "../demo.module.css";
import styles from "./auto.module.css";

export function PostingButton({ posting, compact = false }: { posting: Posting; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className={compact ? common.link : styles.role} onClick={() => setOpen(true)}>
      {compact ? <><Icon name="file" /> View posting</> : <>
        <span><strong>{posting.role}</strong>
          <small>{[posting.employer, posting.deadline && "Apply by " + posting.deadline].filter(Boolean).join(" · ")}</small>
        </span>
        <Icon name="next" />
      </>}
    </button>
    {open && <Dialog title="Original posting" close={() => setOpen(false)} closeLabel="Close">
      <p className={common.raw} dir="auto">{posting.original}</p>
    </Dialog>}
  </>;
}

export function OriginalCV({ label = "View original CV" }: { label?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={common.link} onClick={() => setOpen(true)}><Icon name="file" />{label}</button>
    {open && <Dialog title="Original CV" close={() => setOpen(false)} closeLabel="Close">
      <p>{story.cv_file_label} · Fictional sample</p>
      <p><strong>{story.project}</strong></p>
      {story.initial_cv.map(line => <p key={line}>{line}</p>)}
    </Dialog>}
  </>;
}

type FileType = "cv" | "letter" | "both";

function Download({ app, file, children }: { app: Application; file: FileType; children: ReactNode }) {
  function download() {
    const text = documents(app)[file];
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Internship-${app.posting.id}-${file === "both" ? "application" : file}.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
  }
  return <button className={common.primary} onClick={download}>{children}<Icon name="download" /></button>;
}

export function Drafts({ app, finish, locked = false }: { app: Application; finish?: () => void; locked?: boolean }) {
  const [file, setFile] = useState<"cv" | "letter">();
  const { letter, target } = documents(app);
  return <>
    <h2>{locked ? "Submitted documents" : finish ? "Your drafts" : "Application documents"}</h2>
    {(["cv", "letter"] as const).map(type => <button key={type} className={styles.document} onClick={() => setFile(type)}>
      <Icon name={type === "cv" ? "file" : "letter"} />
      <span><strong>{type === "cv" ? "CV" : "Cover letter"}</strong>
        <small>{locked ? "Read-only copy" : finish ? "Ready to review" : "Preview or download a text copy"}</small>
      </span>
      <Icon name="next" />
    </button>)}
    {finish ? <>
      <p>{app.posting.requirements.some(r => r.priority === "Preferred" && r.wording === "API testing")
        ? "You can finish today. API testing is optional." : "You can finish even if you have examples left to review."}</p>
      <button className={common.primary} onClick={finish}>Finish application <Icon name="arrow" /></button>
    </> : <div className={styles.actions}><Download app={app} file="both">Download both</Download></div>}
    {file && <Dialog title={file === "cv" ? "Tailored CV" : "Cover letter"} closeLabel="Close" close={() => setFile(undefined)}>
      <div className={styles.paper}>
        {file === "cv" ? <CvDocumentView document={{
          name: story.student, contact: target, education: "", educationTitle: undefined,
          sections: [{ title: story.project, contributions: true, groups: [{ lines: app.draft.lines }] }],
        }} /> : <article aria-label="Letter document" className={common.raw}>{letter}</article>}
      </div>
      <Download app={app} file={file}>Download text</Download>
    </Dialog>}
  </>;
}
