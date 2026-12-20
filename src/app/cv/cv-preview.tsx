"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { cvDocument } from "../../lib/cv/cv-preview";
import { experienceKey, readExperienceSession, writeSession, type CvDetails } from "../../lib/guest-session";
import { useConfirmedWork } from "../../hooks/use-confirmed-work";
import CvDocumentView from "../../components/cv-document-view";
import styles from "../../styles/results.module.css";

export default function CvPreview() {
  const work = useConfirmedWork();
  const doc = useMemo(() => cvDocument(work?.experience.confirmed ?? []), [work]);
  const [overrides, setOverrides] = useState<CvDetails>();
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [fromPosting, setFromPosting] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const details = overrides ?? work?.experience.cvDetails;
  const name = details?.name ?? doc.name;
  const contact = details?.contact ?? doc.contact;
  const education = details?.education ?? doc.education;
  const back = "/experience?" + (fromPosting ? "from=posting&" : "") + "step=";
  useEffect(() => { setFromPosting(new URLSearchParams(location.search).get("from") === "posting"); }, []);
  useEffect(() => { if (editing) nameField.current?.focus(); }, [editing]);
  function close() { setEditing(false); requestAnimationFrame(() => editButton.current?.focus()); }

  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next: CvDetails = {};
    for (const key of ["name", "contact", "education"] as const) {
      const value = String(data.get(key)).trim();
      if (value !== doc[key]) next[key] = value;
    }
    const session = readExperienceSession();
    const saved = writeSession(experienceKey, { ...session, cvDetails: next });
    setOverrides(next);
    setMessage(saved ? "Preview updated." : "Preview updated. Your browser could not save the details for refresh.");
    close();
  }
  const hasContent = Boolean(name || contact || education || doc.sections.length);
  const firstWork = doc.sections.flatMap(section => section.groups.flatMap(group => group.lines))[0];
  return <div className={styles.workspace}>
    <div className={styles.screenOnly}>{editing
      ? <button className="back-link" type="button" onClick={close}><span className="arrow" aria-hidden="true" />Back to preview</button>
      : <Link className="back-link" href={back + "confirmed"}><span className="arrow" aria-hidden="true" />Back to confirmed experience</Link>}
      <header className={styles.header}><h1>{editing ? "Edit your CV details" : "Preview your CV"}</h1>
        <p>{editing ? "Choose the name, contact information, and education that appear on your CV."
          : "Check the wording and layout before printing or saving a PDF."}</p>
      </header></div>
    {!work ? <p role="status">Opening CV…</p> : !work.experience.confirmed.length ? <section className={styles.empty}>
      <h2>Start with your experience</h2><p>Describe an activity, paste CV text or upload a PDF to build your preview.</p>
      <Link className={styles.primary} href="/experience?step=review">Open experience</Link>
    </section> : editing ? <div className={styles.layout}>
      <section className={styles.panel}><h2>CV details</h2>
        <form className={styles.form} onSubmit={update}>
          <label>Name<input ref={nameField} name="name" maxLength={160} defaultValue={name} /></label>
          <label>Contact details<textarea name="contact" rows={2} maxLength={4000} defaultValue={contact} /></label>
          <label>Education<textarea name="education" rows={4} maxLength={30000} defaultValue={education} /></label>
          <div className={styles.actions}>
            <button className={styles.primary}>Update preview</button>
            <button className={styles.secondary} type="button" onClick={close}>Cancel</button>
          </div>
        </form>
      </section>
      {firstWork && <aside className={styles.aside}><h2>Your project wording</h2><p dir="auto">{firstWork}</p></aside>}
    </div> : <div className={styles.layout}>
      <CvDocumentView document={doc} details={details} />
      <aside className={styles.aside}>
        <h2>Document controls</h2><p className={styles.note}>Only contributions marked as your work appear in the experience sections.</p>
        {work.experience.hasChanges && <p className={styles.notice}>Your latest experience edits still need confirmation.</p>}
        <p role="status">{message}</p>
        <div className={styles.tools}>
          <button className={hasContent ? styles.primary : styles.secondary} type="button"
            disabled={!hasContent} onClick={() => window.print()}>Print or save PDF</button>
          <button className={hasContent ? styles.secondary : styles.primary} type="button" ref={editButton}
            onClick={() => { setMessage(""); setEditing(true); }}>{hasContent ? "Edit CV details" : "Add CV details"}</button>
          <Link href={back + "review"}>Edit experience</Link>
          <Link href={work.posting?.confirmed ? "/comparison" : "/posting"}>{work.posting?.confirmed ? "Compare requirements" : "Add an internship to compare"}</Link>
        </div>
      </aside>
    </div>}
  </div>;
}
