"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import { compareExperience, comparisonEvidence, evidenceStatuses, type ComparisonRow, type Evidence } from "../../lib/comparison.ts";
import { entryLabel, sectionGroups } from "../../lib/cv/cv-entry-groups.ts";
import { confirmExperience, MAX_EXPERIENCE_LENGTH, type Attribution } from "../../lib/cv/experience.ts";
import { preparationExperienceKey, preparationPostingKey, writeSession, type ExperienceSession, type PostingDraft } from "../../lib/guest-session.ts";
import { correctPreparationOwner, gapMessage, preparationEvidence, roleCv } from "../../lib/cv/prepare-cv.ts";
import { priorities } from "../../lib/postings/posting.ts";
import CvDocumentView from "../../components/cv-document-view";
import SaveInternship from "../../components/save-internship";
import layout from "../../styles/results.module.css";
import styles from "./prepare.module.css";

const priorityOrder = [priorities[0], priorities[1], priorities[2]] as const;

type CorrectOwner = (quote: Evidence, wording: string, owner: Attribution) => void;

function OwnershipEditor({ quote, onCorrect }: { quote: Evidence; onCorrect: CorrectOwner }) {
  const id = useId();
  return <details className={styles.ownership}>
    <summary>Confirm who did this work</summary>
    <form onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const owner = values.get("owner");
      const wording = String(values.get("wording")).trim();
      if (wording && (owner === "own" || owner === "others")) onCorrect(quote, wording, owner);
    }}>
      <div className={styles.field}><label htmlFor={id + "-wording"}>Wording</label>
        <textarea id={id + "-wording"} name="wording" rows={2} maxLength={MAX_EXPERIENCE_LENGTH} defaultValue={quote.wording} dir="auto" required />
      </div>
      <div className={styles.field}><label htmlFor={id + "-owner"}>Who did this work?</label>
        <select id={id + "-owner"} name="owner" defaultValue="" required>
          <option value="" disabled>Choose who did it</option>
          <option value="own">I did this work</option>
          <option value="others">Team or teammate</option>
        </select>
      </div>
      <button type="submit" className={layout.primary}>Update ownership</button>
    </form>
  </details>;
}

function GapRow({ row, experienceWording, onCorrect }: { row: ComparisonRow; experienceWording: string; onCorrect: CorrectOwner }) {
  const unclearIndex = row.status === "supported" ? -1 : row.evidence.findIndex(item => item.source === "Attribution unclear");
  return <article className={styles.gap}>
    <h4 dir="auto">{row.wording}</h4>
    <div className={layout.labels}><span className={layout[row.status]}>{unclearIndex >= 0 ? "Unclear ownership" : evidenceStatuses[row.status]}</span></div>
    {row.status !== "supported" && <p>{gapMessage(row, experienceWording)}</p>}
    {row.evidence.map((item, i) => <div key={i}>
      <blockquote className={layout.quote}>
        <span>{item.source} · {item.section}</span><p dir="auto">{item.wording}</p>
      </blockquote>
      {i === unclearIndex && row.question && <p className={styles.question}>{row.question}</p>}
      {row.status !== "supported" && item.source === "Attribution unclear" && <OwnershipEditor quote={item} onCorrect={onCorrect} />}
    </div>)}
    {row.status === "clarify" && unclearIndex < 0 && row.question && <p className={styles.question}>{row.question}</p>}
  </article>;
}

type ResultProps = {
  posting: PostingDraft;
  experience: ExperienceSession;
  notice: string;
  heading: RefObject<HTMLHeadingElement | null>;
  onChangeInputs: () => void;
  onExperience: (session: ExperienceSession) => void;
};

export default function PreparedResult({ posting, experience, notice, heading, onChangeInputs, onExperience }: ResultProps) {
  const confirmed = posting.confirmed!;
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const editButton = useRef<HTMLButtonElement>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const ownershipStatus = useRef<HTMLParagraphElement>(null);
  const [ownershipMessage, setOwnershipMessage] = useState("");
  const rows = useMemo(() => compareExperience(confirmed.requirements, preparationEvidence(experience.confirmed)),
    [confirmed, experience.confirmed]);
  const supported = rows.filter(row => row.status === "supported");
  const requiredGaps = rows.filter(row => row.priority === "Required" && row.status !== "supported").length;
  const allSupported = rows.length > 0 && supported.length === rows.length;
  const document = useMemo(() => roleCv(experience.confirmed, rows), [experience.confirmed, rows]);
  const experienceWording = useMemo(() => experience.confirmed.flatMap(entry => entry.sections.flatMap(section =>
    section.items.map(item => item.wording))).join("\n"), [experience.confirmed]);
  const details = experience.cvDetails;
  const hasCv = Boolean((details?.name ?? document.name) || (details?.contact ?? document.contact)
    || (details?.education ?? document.education) || document.sections.length);
  const editable = experience.confirmed.flatMap((entry, entryIndex) => entry.sections.flatMap((section, sectionIndex) =>
    sectionGroups(section.items).flatMap(({ start, heading, items }) => items.flatMap((item, index) => {
      if (item.attribution !== "own" || !comparisonEvidence([{ ...entry, sections: [{ ...section, items: [item] }] }])
        .some(passage => passage.source === "Your work")) return [];
      const itemIndex = start + Number(Boolean(heading)) + index;
      return [{ wording: item.wording, section: heading ? entryLabel(heading) ?? section.title : section.title,
        key: [entryIndex, sectionIndex, itemIndex].join("-") }];
    }))));

  function closeEditor() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  function correctOwner(quote: Evidence, wording: string, owner: Attribution) {
    if (experience.hasChanges) {
      setOwnershipMessage("Confirm your experience review edits before updating ownership here.");
    } else {
      const confirmed = correctPreparationOwner(experience.confirmed, quote, wording, owner);
      if (confirmed) {
        const next = { ...experience, confirmed, entries: confirmed };
        const stored = writeSession(preparationExperienceKey, next);
        onExperience(next);
        setOwnershipMessage(stored ? "Ownership updated in the comparison and CV." : "Ownership updated. Keep this tab open to retain the change.");
      } else {
        setOwnershipMessage("Open experience review to check the wording and who did this work.");
      }
    }
    requestAnimationFrame(() => ownershipStatus.current?.focus());
  }

  useEffect(() => { if (editing) firstField.current?.focus(); }, [editing]);

  function revise(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const changes = new Map(editable.map(({ key }) => [key, String(data.get(key) ?? "").trim()]));
    const confirmed = confirmExperience(experience.confirmed.map((entry, entryIndex) => ({
      ...entry,
      sections: entry.sections.map((section, sectionIndex) => ({
        ...section,
        items: section.items.map((item, itemIndex) => {
          const wording = changes.get([entryIndex, sectionIndex, itemIndex].join("-"));
          return wording === undefined ? item : { ...item, wording };
        }),
      })),
    })));
    const cvDetails = { name: String(data.get("name")).trim(), contact: String(data.get("contact")).trim(),
      education: String(data.get("education")).trim() };
    const next = { ...experience, entries: confirmed, confirmed, hasChanges: false, cvDetails };
    const stored = writeSession(preparationExperienceKey, next);
    onExperience(next);
    setMessage(stored ? "CV draft updated." : "CV draft updated. Keep this tab open to continue editing.");
    closeEditor();
  }

  return <div className={layout.workspace}>
    <div className={layout.screenOnly}>
      <button className="back-link" type="button" onClick={onChangeInputs}>
        <span className="arrow" aria-hidden="true" />Change inputs
      </button>
      <header className={styles.resultHeader}>
        <div>
          <h1 tabIndex={-1} ref={heading}>Your CV draft</h1>
          <p dir="auto">{[confirmed.role, confirmed.employer].filter(Boolean).join(" · ") || "Internship posting"}</p>
        </div>
        <div className={styles.documentActions}>
          {hasCv && !editing && <button className={styles.primary} type="button" onClick={() => window.print()}>Print or save PDF</button>}
          <SaveInternship source={posting.source} evidence={rows} sessionKey={preparationPostingKey} toolbar />
        </div>
      </header>
      {notice && <p className={layout.notice} role="status">{notice}</p>}
      {(experience.hasChanges || posting.review !== confirmed &&
        JSON.stringify(posting.review) !== JSON.stringify(confirmed)) &&
        <p className={layout.notice}>This draft still uses the last confirmed wording. Confirm your review edits to update it.</p>}
      <nav className={styles.jumpLinks} aria-label="Jump to a result">
        {rows.length > supported.length && <a className={layout.text} href="#gaps-title">Review gaps</a>}
        <a className={layout.text} href="#draft-title">Go to my CV</a>
      </nav>
    </div>
    <div className={layout.layout + " " + styles.results}>
      <section className={styles.review + " " + layout.screenOnly} aria-labelledby="gaps-title">
        <header className={styles.reviewHeading}>
          <h2 id="gaps-title" tabIndex={-1}>{allSupported ? "All requirements supported" : "What’s missing"}</h2>
          {requiredGaps > 0 && <p>{requiredGaps === 1 ? "1 required item to review" : `${requiredGaps} required items to review`}</p>}
        </header>
        {rows.length === 0 && <div className={styles.postingGuidance}>
          <p>No requirements were found in the posting. Check the employer’s wording and add any requirements you find.</p>
          <Link className={styles.secondary} href="/posting?from=prepare&step=review">Check posting</Link>
        </div>}
        <p role="status" ref={ownershipStatus} tabIndex={-1}>{ownershipMessage}</p>
        {priorityOrder.map(priority => {
          const group = rows.filter(row => row.priority === priority && row.status !== "supported")
            .sort((a, b) => Number(a.status !== "missing") - Number(b.status !== "missing"));
          return group.length > 0 && <section className={styles.priorityGroup} key={priority}>
            <h3>{priority === "Unclear" ? "Priority unclear" : priority}</h3>
            {group.map(row => <GapRow key={rows.indexOf(row)} row={row} experienceWording={experienceWording} onCorrect={correctOwner} />)}
          </section>;
        })}
        <div className={styles.reviewLinks}>
          <Link className={layout.text} href="/experience?from=prepare&step=review">Add or edit experience</Link>
          {rows.length > 0 && <Link className={layout.text} href="/posting?from=prepare&step=review">Review posting details</Link>}
        </div>
        {supported.length > 0 && <details className={styles.source}>
          <summary>Supporting examples ({supported.length})</summary>
          {supported.map(row => <GapRow key={rows.indexOf(row)} row={row} experienceWording={experienceWording} onCorrect={correctOwner} />)}
        </details>}
        <details className={styles.source}>
          <summary>See source wording</summary>
          <h3>Internship posting</h3>
          {posting.source.url && <a href={posting.source.url} target="_blank" rel="noreferrer">Open original link (new tab)</a>}
          <p dir="auto">{posting.source.text}</p>
          <h3>Your experience</h3>
          {experience.confirmed.map((entry, i) => <p dir="auto" key={i}>{entry.original}</p>)}
        </details>
      </section>
      <section aria-labelledby="draft-title" className={styles.draft}>
        <div className={layout.screenOnly + " " + styles.draftTools}>
          <div className={styles.draftHeading}>
            <h2 id="draft-title" tabIndex={-1}>CV for this internship</h2>
            {!editing && <div className={styles.documentActions}>
              {!hasCv && experience.hasChanges
                ? <Link className={styles.primary} href="/experience?from=prepare&step=review">Review experience</Link>
                : <button className={hasCv ? styles.secondary : styles.primary} type="button" ref={editButton} disabled={experience.hasChanges}
                  onClick={() => { setMessage(""); setEditing(true); }}>{hasCv ? "Edit draft" : "Add CV details"}</button>}
            </div>}
          </div>
          <p role="status">{message}</p>
          {editing && <form className={layout.form + " " + styles.editor} onSubmit={revise}>
            <label>Name<input ref={firstField} name="name" maxLength={160} defaultValue={details?.name ?? document.name} /></label>
            <div className={styles.field}>
              <label htmlFor="draft-contact">Contact details</label>
              <textarea id="draft-contact" name="contact" rows={2} maxLength={4000} defaultValue={details?.contact ?? document.contact} />
            </div>
            <div className={styles.field}>
              <label htmlFor="draft-education">Education</label>
              <textarea id="draft-education" name="education" rows={3} maxLength={MAX_EXPERIENCE_LENGTH} defaultValue={details?.education ?? document.education} />
            </div>
            {editable.length > 0 && <fieldset className={styles.contributions}>
              <legend>Personal contributions</legend>
              {editable.map(({ wording, section, key }, i) => <div className={styles.field} key={key}>
                <label htmlFor={"draft-" + key}>{section} contribution {i + 1}</label>
                <textarea id={"draft-" + key} name={key} rows={3} maxLength={MAX_EXPERIENCE_LENGTH} defaultValue={wording} dir="auto" />
              </div>)}
            </fieldset>}
            <div className={layout.actions}>
              <button className={layout.primary}>Update draft</button>
              <button className={layout.secondary} type="button" onClick={closeEditor}>Cancel</button>
            </div>
          </form>}
        </div>
        <CvDocumentView document={document} details={details} educationLast />
      </section>
    </div>
  </div>;
}
