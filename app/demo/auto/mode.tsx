import { useState } from "react";
import type { Posting } from "../model";
import { Action, Dialog, ErrorMessage, Heading, Icon } from "../ui";
import { OriginalCV, PostingButton } from "./documents";
import { atlas, story } from "./application";
import common from "../demo.module.css";
import styles from "./auto.module.css";

export default function Mode({ posting, guided, auto, locked, resume, editingRequirement, resumeEdit }: {
  posting: Posting; guided: (posting: Posting) => void; auto: (posting: Posting) => void; locked: boolean; resume: boolean;
  editingRequirement?: string; resumeEdit: () => void;
}) {
  const [role, setRole] = useState("");
  const [requirement, setRequirement] = useState("");
  const [error, setError] = useState("");
  const [revised, setRevised] = useState<Posting>();
  const needsRole = !posting.role.trim();
  const needsRequirement = !posting.requirements.some(row => row.wording.trim());

  function withDetails() {
    if (!role.trim() && !requirement.trim()) return posting;
    return {
      ...posting,
      role: role.trim() || posting.role,
      requirements: requirement.trim() ? [{ wording: requirement.trim(), priority: "Unclear" as const }] : posting.requirements,
    };
  }

  function prepare() {
    if (locked) return auto(posting);
    if ((needsRole && !role.trim()) || (needsRequirement && !requirement.trim())) {
      setError("Add the missing details from the posting so we can prepare both drafts.");
      return;
    }
    const details = withDetails();
    const requirements = details.requirements.filter(r => r.wording.trim());
    const next = { ...details, requirements };
    if (editingRequirement && !requirements.some(row => row.wording === editingRequirement)) {
      setRevised(next);
    } else auto(next);
  }

  return <div className={styles.mode}>
    <div>
      <Heading title="How would you like to start?">
        {posting.id === atlas.id && posting.role === atlas.role && posting.employer === atlas.employer
          ? "Try Salma’s application for a software development internship at Atlas Studio."
          : [posting.role || "Your posting", posting.employer].filter(Boolean).join(" · ")}
      </Heading>
      <div className={styles.inputs}><PostingButton posting={posting} compact /><OriginalCV label={story.cv_file_label} /></div>
      {!locked && needsRole && <label>Role title for Auto Mode<input value={role} onChange={e => setRole(e.target.value)} /></label>}
      {!locked && needsRequirement && <label>Requirement from the posting<input value={requirement} onChange={e => setRequirement(e.target.value)} /></label>}
      <ErrorMessage message={error} />
    </div>
    <div className={styles.modes}>
      <Action title="Auto Mode" hint={locked ? "Open the read-only copy you marked as submitted elsewhere."
        : resume ? "Continue reviewing your CV, cover letter and comparison."
          : "Prepare a CV and cover letter from the sample CV, then compare the experience with the role."} onClick={prepare} />
      <Action title="Guided Mode" hint="Walk me through the posting and my experience, one step at a time." onClick={() => guided(withDetails())} />
      <p className={styles.private}><Icon name="lock" />{resume ? "Each mode keeps its edits in this tab." : "Fictional CV. No files to upload."}</p>
    </div>
    {revised && <Dialog title="Keep your unfinished edit?" close={() => setRevised(undefined)}>
      <p>The revised posting no longer includes “{editingRequirement}”. Finish editing with the previous posting or discard this request. Your accepted drafts stay available.</p>
      <button className={common.primary} onClick={resumeEdit}>Resume edit</button>
      <button className={common.link} onClick={() => auto(revised)}>Discard request and continue</button>
    </Dialog>}
  </div>;
}
