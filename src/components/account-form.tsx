"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { jsonRequest, savedRequest } from "../lib/saved/saved-internship-client.ts";
import styles from "../styles/results.module.css";

export default function AccountForm({ onSignedIn, onCancel }: { onSignedIn: () => void; onCancel?: () => void }) {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const emailField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const disabled = useRef(false);
  useEffect(() => {
    if (onCancel) emailField.current?.focus();
  }, [onCancel]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled.current) return;
    const form = new FormData(event.currentTarget);
    disabled.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await savedRequest<{ confirmationRequired?: boolean }>("/api/account", jsonRequest("POST", {
        mode, email: String(form.get("email")).trim(), password: form.get("password"),
      }));
      if (data.confirmationRequired) {
        setMode("sign-in");
        if (passwordField.current) passwordField.current.value = "";
        setMessage("Check your email to confirm your account, then sign in.");
      } else {
        onSignedIn();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "We couldn’t sign you in. Try again.");
    } finally {
      disabled.current = false;
      setBusy(false);
    }
  }

  return <form className={styles.form} onSubmit={submit}>
    <p className={styles.formError} role="alert">{error}</p>
    <p role="status">{message}</p>
    <label>Email<input ref={emailField} name="email" type="email" autoComplete="email" maxLength={254} required disabled={busy} /></label>
    <label>Password<input ref={passwordField} name="password" type="password" aria-describedby={mode === "sign-up" ? "password-hint" : undefined}
      autoComplete={mode === "sign-up" ? "new-password" : "current-password"} minLength={mode === "sign-up" ? 8 : undefined}
      maxLength={128} required disabled={busy} /></label>
    {mode === "sign-up" && <p id="password-hint" className={styles.note}>Use at least eight characters.</p>}
    <div className={styles.actions}>
      <button type="submit" className={styles.primary} disabled={busy}>
        {mode === "sign-in" ? (busy ? "Signing in…" : "Sign in") : (busy ? "Creating account…" : "Create account")}
      </button>
      {onCancel && <button type="button" className={styles.secondary} disabled={busy} onClick={onCancel}>Cancel</button>}
    </div>
    <button className={styles.text} type="button" disabled={busy} onClick={() => {
      setMode(mode === "sign-in" ? "sign-up" : "sign-in");
      setError("");
      setMessage("");
      if (passwordField.current) passwordField.current.value = "";
    }}>{mode === "sign-in" ? "Create an account" : "I already have an account"}</button>
  </form>;
}
