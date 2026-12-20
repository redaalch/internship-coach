"use client";

import Link from "next/link";
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { ComparisonRow } from "../lib/comparison.ts";
import { readPostingSession } from "../lib/guest-session.ts";
import { samePostingSource, type PostingSource } from "../lib/postings/posting.ts";
import { internshipKey, internshipSnapshot, type InternshipSnapshot, type SavedInternship } from "../lib/saved/saved-internships.ts";
import { jsonRequest, savedRequest, SavedRequestError } from "../lib/saved/saved-internship-client.ts";
import FlowNavigation from "./flow-navigation";
import AccountForm from "./account-form.tsx";
import styles from "../styles/results.module.css";

type SaveTarget = { revision: number | null; accountId: string };
type PendingSave = { roleKey: string; requestId: string; snapshot: InternshipSnapshot; target?: SaveTarget };

export default function SaveInternship({ source, evidence, sessionKey, toolbar = false, focused, command, visible = true }: {
  source: PostingSource;
  evidence: ComparisonRow[];
  sessionKey?: string;
  toolbar?: boolean;
  focused?: { role: string; fromDecision: boolean; onFocus: (active: boolean) => void };
  command?: Ref<{ save: () => void }>;
  visible?: boolean;
}) {
  const [phase, setPhase] = useState<"ready" | "busy" | "sign-in" | "error" | "saved">("ready");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [savedId, setSavedId] = useState("");
  const pending = useRef<PendingSave | null>(null);
  const active = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const saveTitle = useRef<HTMLHeadingElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const returnScroll = useRef<number | null>(null);
  useEffect(() => {
    const panel = dialog.current;
    if (phase === "sign-in" || phase === "error") {
      if (panel && !panel.open) panel.showModal();
      if (phase === "error") saveTitle.current?.focus({ preventScroll: !!panel });
    } else if (phase !== "busy" && returnScroll.current !== null) {
      const scroll = returnScroll.current;
      returnScroll.current = null;
      panel?.close();
      trigger.current?.focus({ preventScroll: true });
      window.scrollTo({ top: scroll, behavior: "instant" });
    }
  }, [phase]);

  const onFocus = focused?.onFocus;
  const cancel = useCallback(() => {
    pending.current = null;
    setPhase("ready");
    onFocus?.(false);
    if (!toolbar) requestAnimationFrame(() => trigger.current?.focus());
  }, [onFocus, toolbar]);

  async function save() {
    if (active.current) return;
    active.current = true;
    setConflict(false);
    setError("");
    setPhase("busy");
    onFocus?.(true);
    try {
      if (!pending.current) {
        const draft = readPostingSession(sessionKey).draft;
        const snapshot = draft && samePostingSource(draft.source, source) && internshipSnapshot(draft, evidence);
        if (!snapshot) throw new SavedRequestError(409, "The posting changed. Reopen the comparison before saving.");
        pending.current = { roleKey: await internshipKey(source), requestId: crypto.randomUUID(), snapshot };
      }
      const attempt = pending.current;
      attempt.target ??= await savedRequest<SaveTarget>("/api/saved-internships?roleKey=" + attempt.roleKey);
      const { internship } = await savedRequest<{ internship: SavedInternship }>("/api/saved-internships", jsonRequest("POST", {
        ...attempt.target, roleKey: attempt.roleKey, requestId: attempt.requestId, snapshot: attempt.snapshot,
      }));
      pending.current = null;
      setSavedId(internship.id);
      setPhase("saved");
      onFocus?.(false);
    } catch (failure) {
      if (failure instanceof SavedRequestError && failure.status === 401) {
        setPhase("sign-in");
      } else {
        const status = failure instanceof SavedRequestError ? failure.status : 0;
        setConflict([400, 403, 409, 413].includes(status));
        setError(failure instanceof Error ? failure.message : "Try again to save this internship.");
        setPhase("error");
      }
    } finally {
      active.current = false;
    }
  }

  useImperativeHandle(command, () => ({ save: () => { void save(); } }));

  if (focused && phase !== "ready" && phase !== "saved") {
    const decision = pending.current?.snapshot.decision;
    const failed = phase === "error";
    const busy = phase === "busy";
    return <div>
      <FlowNavigation step={4}>
        <button className="back-link" type="button" disabled={busy} onClick={cancel}>
          <span className="arrow" aria-hidden="true" />{focused.fromDecision ? "Back to decision" : "Back to comparison"}
        </button>
      </FlowNavigation>
      <header className={styles.header}><span className="flow-label">Keep your work</span><h1 ref={saveTitle} tabIndex={-1}>{busy ? "Saving internship…" : failed
        ? decision ? "Save your decision" : "Save this internship"
        : decision ? "Keep this decision" : "Keep this internship"}</h1>
        <p dir="auto">{focused.role}</p></header>
      <div className={styles.layout + " " + styles.pair}>
        <aside className={styles.aside}><h2>What you’ll keep</h2>
          <p dir="auto">{focused.role}</p>
          <p className={styles.note}>Your saved comparison includes the posting and supporting evidence. Your full CV stays out of the saved record.</p>
          {decision && <>
            <h3>Your decision</h3>
            <dl className={styles.facts + " " + styles.roleFacts}>
              <div><dt>Next action</dt><dd>{decision.action}</dd></div>
              <div><dt>Reason</dt><dd dir="auto">{decision.reason || "No reason added"}</dd></div>
              <div><dt>Open question</dt><dd dir="auto">{decision.question || "No question added"}</dd></div>
            </dl>
          </>}
        </aside>
        <section className={styles.panel} aria-labelledby="focused-save-title">
          <h2 id="focused-save-title">{failed ? "Save interrupted" : busy ? "Saving your work" : "Sign in to save"}</h2>
          {phase === "sign-in" && <><p className={styles.note}>Sign in to reopen this decision on another device.</p>
            <AccountForm onSignedIn={() => { void save(); }} onCancel={cancel} /></>}
          {busy && <p role="status">Keeping the decision and evidence with this role…</p>}
          {failed && <><p className={styles.notice} role="alert"><strong>Your decision couldn’t be saved.</strong> {error} Your edits are still here.</p>
            <div className={styles.actions}>
              {conflict ? <Link className={styles.primary} href="/saved-internships">Open saved internships</Link>
                : <button type="button" className={styles.primary} onClick={() => { void save(); }}>Retry save</button>}
              <button type="button" className={styles.text} onClick={cancel}>Keep editing</button>
            </div></>}
        </section>
      </div>
    </div>;
  }

  if (!visible && phase !== "saved") return null;

  const needsAccount = phase === "sign-in";
  const failed = phase === "error";
  const busy = phase === "busy";
  const saveButton = <button ref={trigger} className={phase === "saved" && !toolbar ? styles.text : styles.secondary} type="button"
    disabled={busy} onClick={() => {
      if (toolbar) returnScroll.current = window.scrollY;
      void save();
    }}>
    {busy ? "Saving internship…" : "Save internship"}
  </button>;
  const openSaved = <Link href={"/saved-internships/" + savedId}>Open saved internship</Link>;
  const signIn = <>
    <p className={styles.note}>Sign in to keep this role and comparison in your account.</p>
    <AccountForm onSignedIn={() => { void save(); }} onCancel={cancel} />
  </>;
  const retry = <>
    <p className={styles.formError} role="alert">{error} Your work is still in this tab.</p>
    <div className={styles.actions}>
      {conflict
        ? <Link className={styles.primary} href="/saved-internships">Open saved internships</Link>
        : <button className={styles.primary} type="button" onClick={() => { void save(); }}>Retry save</button>}
      <button className={styles.secondary} type="button" onClick={cancel}>Keep working in this tab</button>
    </div>
  </>;

  if (toolbar) return <>
    {saveButton}
    {phase === "saved" && <p className={styles.saveConfirmation} role="status"><span>Internship saved.</span> {openSaved}</p>}
    <dialog ref={dialog} className={styles.saveDialog} aria-labelledby="save-dialog-title" onCancel={event => {
      event.preventDefault();
      if (!busy) cancel();
    }}>
      <h2 id="save-dialog-title" ref={saveTitle} tabIndex={-1}>{needsAccount ? "Sign in to save" : failed ? "Save interrupted" : "Saving internship"}</h2>
      {needsAccount && signIn}
      {failed && retry}
      {busy && <p role="status">Saving the role and comparison…</p>}
    </dialog>
  </>;

  return <section className={styles.savePanel} aria-labelledby="save-internship-title">
    <h2 id="save-internship-title">Save this internship</h2>
    <p>Keep the confirmed posting, the evidence shown here, and your decision in your account.</p>
    {needsAccount ? signIn : failed ? retry : <>
      {phase === "saved" && <p role="status">Internship saved.</p>}
      <div className={styles.actions}>
        {saveButton}
        {phase === "saved" && openSaved}
      </div>
    </>}
  </section>;
}
