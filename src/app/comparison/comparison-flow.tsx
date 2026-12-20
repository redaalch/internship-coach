"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compareExperience, comparisonEvidence } from "../../lib/comparison";
import { postingKey, readPostingSession, writeSession, type RoleDecision } from "../../lib/guest-session";
import { dateFields, postingFields, samePostingSource, type PostingReview } from "../../lib/postings/posting";
import { readWork, useConfirmedWork } from "../../hooks/use-confirmed-work";
import FlowNavigation from "../../components/flow-navigation";
import ComparisonEvidence from "../../components/comparison-evidence";
import DecisionPanel from "../../components/decision-panel";
import SaveInternship from "../../components/save-internship";
import styles from "../../styles/results.module.css";

function Dates({ posting }: { posting: PostingReview }) {
  return <dl className={styles.facts + " " + styles.roleFacts}>{dateFields.map(field => <div key={field}>
    <dt>{postingFields[field]}</dt>
    <dd dir="auto">{posting[field] || (posting.dateConflicts?.includes(field) ? "Conflicting dates" : "Not listed")}</dd>
  </div>)}</dl>;
}

export default function ComparisonFlow() {
  const loaded = useConfirmedWork();
  const [refreshed, setRefreshed] = useState<typeof loaded>(null);
  const [refreshError, setRefreshError] = useState(false);
  const [decisionOpen, setDecisionOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changes, setChanges] = useState<RoleDecision>();
  const saveControl = useRef<{ save: () => void }>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const work = refreshed ?? loaded;
  const draft = work?.posting;
  const posting = draft?.confirmed;
  const experience = work?.experience;
  const pendingPosting = Boolean(posting && JSON.stringify(draft.review) !== JSON.stringify(posting));
  const rows = useMemo(() => posting && experience?.confirmed.length
    ? compareExperience(posting.requirements, comparisonEvidence(experience.confirmed)) : [], [experience, posting]);
  const role = posting?.role || "Confirmed posting";
  const roleLine = [role, posting?.employer].filter(Boolean).join(" · ");
  const decision = changes ?? draft?.decision;
  const showSave = useCallback((active: boolean) => {
    setSaving(active);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!saving) title.current?.focus({ preventScroll: true });
  }, [decisionOpen, saving]);

  function refresh() {
    const latest = readWork();
    if (!latest.posting?.confirmed || !latest.experience.confirmed.length || latest.experience.hasChanges
      || JSON.stringify(latest.posting.review) !== JSON.stringify(latest.posting.confirmed)) {
      setRefreshError(true);
      return;
    }
    setRefreshed(latest);
    setRefreshError(false);
  }

  function saveDecision(next: RoleDecision) {
    const current = readPostingSession();
    if (!draft || !current.draft?.confirmed || !samePostingSource(current.draft.source, draft.source)) {
      throw new Error("The posting changed. Reopen the comparison to record a decision for the current role.");
    }
    writeSession(postingKey, { ...current, draft: { ...current.draft, decision: next } });
    setChanges(next);
    saveControl.current?.save();
    return "Your decision is kept in this tab.";
  }

  const ready = Boolean(posting && experience?.confirmed.length);
  return <div className={styles.workspace}>
    {!saving && (decisionOpen && posting ? <>
      <FlowNavigation step={4}>
        <button className="back-link" type="button" onClick={() => { setDecisionOpen(false); window.scrollTo(0, 0); }}>
          <span className="arrow" aria-hidden="true" />Back to comparison
        </button>
      </FlowNavigation>
      <header className={styles.header}>
        <span className="flow-label">Your decision</span>
        <h1 ref={title} tabIndex={-1}>What will you do next?</h1>
        <p dir="auto">{roleLine}</p>
      </header>
      <div className={styles.layout + " " + styles.pair}>
        <aside className={styles.aside}>
          <h2>Check the opportunity</h2>
          <Dates posting={posting} />
          <h3>Requirements and evidence</h3>
          <ComparisonEvidence rows={rows} compact />
        </aside>
        <DecisionPanel focused decision={decision} buttonText="Save decision" onSave={saveDecision} />
      </div>
    </> : <>
      <FlowNavigation step={3}>
        <Link className="back-link" href="/experience?from=posting&step=confirmed"><span className="arrow" aria-hidden="true" />Back to experience</Link>
      </FlowNavigation>
      <div className={styles.compareIntro}>
        <header className={styles.header}>
          <span className="flow-label">Requirements and evidence</span>
          <h1 ref={title} tabIndex={-1}>Compare requirements</h1>
          <p>Read each employer requirement beside the example from your experience.</p>
        </header>
        {posting && <aside className={styles.aside}>
          <span className="flow-label">Confirmed posting</span>
          <h2 dir="auto">{role}</h2>
          {posting.employer && <p dir="auto">{posting.employer}</p>}
          <Dates posting={posting} />
          <Link href="/posting?step=review">Review posting</Link>
        </aside>}
      </div>
      {!work ? <p role="status">Opening comparison…</p>
        : !posting || !ready ? <section className={styles.empty}>
          <h2>{!posting ? "Confirm an internship posting" : "Confirm your experience"}</h2>
          <p>{!posting ? "Add the employer’s wording to start a comparison." : "Add a CV or describe an activity so you can compare your work with this posting."}</p>
          <Link className={styles.primary} href={!posting ? "/posting?step=review" : "/experience?from=posting&step=review"}>{!posting ? "Open posting" : "Open experience"}</Link>
        </section> : <div className={styles.column}>
          {(pendingPosting || experience?.hasChanges || refreshError) && <div className={styles.refresh}>
            <p className={refreshError ? styles.refreshError : styles.notice} role={refreshError ? "alert" : "status"}>
              <strong>{refreshError ? "The comparison couldn’t refresh." : "Your wording has changed."}</strong>
              Your latest edits are kept. The rows below use the previously confirmed wording.
            </p>
            <div className={styles.actions}>
              <button className={styles.primary} type="button" onClick={refresh}>Refresh comparison</button>
              <Link className={styles.text} href={pendingPosting ? "/posting?step=review" : "/experience?from=posting&step=review"}>Review edits</Link>
            </div>
          </div>}
          <section className={styles.panel} aria-labelledby="evidence-title"><h2 id="evidence-title">Requirement by requirement</h2>
            <ComparisonEvidence rows={rows} editable />
            {!rows.length && <p className={styles.blank}>Your confirmed posting has no requirements. <Link href="/posting?step=review">Review the employer’s wording</Link></p>}
            <div className={styles.actions + " " + styles.nextStep}>
              <Link className={styles.text} href="/experience?from=posting&step=review">Correct your experience</Link>
              <button type="button" className={styles.primary} onClick={() => { setDecisionOpen(true); window.scrollTo(0, 0); }}>Continue to decision</button>
            </div>
          </section>
          {decision?.question && <p className={styles.questionSummary} dir="auto">{decision.question}</p>}
        </div>}
    </>)}
    {ready && draft && <SaveInternship key={draft.source.text + (draft.source.url ?? "")} source={draft.source} evidence={rows}
      command={saveControl} focused={{ role: roleLine, fromDecision: decisionOpen, onFocus: showSave }}
      visible={!decisionOpen} />}
  </div>;
}
