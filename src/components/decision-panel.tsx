"use client";

import { useRef, useState, type FormEvent } from "react";
import { decisionActions, type RoleDecision } from "../lib/guest-session.ts";
import styles from "../styles/results.module.css";

export default function DecisionPanel({ decision, buttonText, onSave, focused = false }: {
  decision?: RoleDecision | null;
  buttonText: string;
  onSave: (decision: RoleDecision) => string | Promise<string>;
  focused?: boolean;
}) {
  const [editing, setEditing] = useState(focused);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLFieldSetElement>(null);
  const inFlight = useRef(false);

  function open() {
    setMessage("");
    setEditing(true);
    requestAnimationFrame(() => {
      const target = choices.current?.querySelector<HTMLInputElement>("input:checked") ?? choices.current?.querySelector("input");
      target?.focus();
    });
  }

  function close() {
    setError("");
    setEditing(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const data = new FormData(event.currentTarget);
    const action = decisionActions.find(item => item === data.get("action"));
    if (!action) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await onSave({ action, reason: String(data.get("reason")).trim(), question: String(data.get("question")).trim() });
      setMessage(result);
      if (!focused) close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "We couldn’t save your decision. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <section className={focused ? styles.panel : styles.decision} aria-labelledby="decision-title">
    <h2 id="decision-title">{focused ? "Your decision" : "Your next step"}</h2>
    <p role="status">{message}</p>
    {editing ? <form className={styles.form} onSubmit={save}>
      <p className={styles.formError} role="alert">{error}</p>
      <fieldset ref={choices} disabled={busy}><legend>{focused ? "Next action" : "What will you do about this internship?"}</legend>
        {decisionActions.map(action => <label className={styles.choice} key={action}>
          <input type="radio" name="action" value={action} defaultChecked={action === decision?.action} required />{action}
        </label>)}
      </fieldset>
      <label>Reason or next step (optional)<textarea name="reason" rows={2} maxLength={3000} defaultValue={decision?.reason} disabled={busy} /></label>
      <label>Open question for the employer (optional)<textarea name="question" rows={2} maxLength={3000} defaultValue={decision?.question} disabled={busy} /></label>
      <div className={styles.actions}>
        <button className={styles.primary} disabled={busy}>{busy ? "Saving decision…" : buttonText}</button>
        {!focused && <button className={styles.secondary} type="button" disabled={busy} onClick={close}>Cancel</button>}
      </div>
    </form> : <>
      {decision && <dl className={styles.facts}><dt>Next action</dt><dd>{decision.action}</dd>
        {decision.reason && <><dt>Reason or next step</dt><dd dir="auto">{decision.reason}</dd></>}
        {decision.question && <><dt>Open question for the employer</dt><dd dir="auto">{decision.question}</dd></>}
      </dl>}
      <button ref={trigger} className={styles.text} type="button" onClick={open}>
        {decision ? "Edit decision" : "Record a next step"}
      </button>
    </>}
  </section>;
}
