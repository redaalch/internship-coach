"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AccountForm from "../../components/account-form";
import { savedRequest } from "../../lib/saved/saved-internship-client.ts";
import type { SavedSummary } from "../../lib/saved/saved-internships.ts";
import { SavedError, SavedShell, savedApi, savedBase, savedDate, savedTitle } from "./saved-ui";
import { useSavedResource } from "./use-saved-resource";
import styles from "../../styles/results.module.css";

export default function SavedList() {
  const { state, reload } = useSavedResource<{ internships: SavedSummary[]; email: string }>(savedApi);
  const [selected, setSelected] = useState<string[]>([]);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const [orderSaved, setOrderSaved] = useState(false);
  useEffect(() => {
    setOrderSaved(new URLSearchParams(window.location.search).get("order") === "saved");
  }, []);

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      await savedRequest("/api/account", { method: "DELETE" });
      setSelected([]);
      reload();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "We couldn’t sign you out. Try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return <SavedShell title="Saved internships" intro={state.kind === "ready" && state.value.internships.length
    ? "Reopen a decision or select two internships to compare."
    : state.kind === "sign-in" ? "Keep your comparisons, decisions and questions for employers together across visits." : undefined}>
    {state.kind === "loading" && <p role="status">Opening saved internships…</p>}
    {state.kind === "error" && <SavedError message={state.message} retry={reload} />}
    {state.kind === "sign-in" && <section className={styles.authPanel} aria-labelledby="saved-sign-in">
      <h2 id="saved-sign-in">Sign in to see saved internships</h2>
      <p>You can still review a posting or create a CV as a guest.</p>
      <AccountForm onSignedIn={reload} />
    </section>}
    {state.kind === "ready" && <>
      <div className={styles.accountBar}>
        <p className={styles.note}>Signed in as <span dir="auto">{state.value.email}</span></p>
        <button className={styles.text} type="button" onClick={() => { void signOut(); }} disabled={signingOut}>
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
      {error && <p className={styles.formError} role="alert">{error}</p>}
      {state.value.internships.length === 0 ? <section className={styles.empty}>
        <h2>Your list is empty</h2>
        <p>After you compare a posting with your experience, choose Save internship to add it here.</p>
        <Link href="/posting" className={styles.primary}>Review a posting</Link>
      </section> : <div className={styles.layout}>
        <section className={styles.panel} aria-labelledby="saved-roles-heading">
          <h2 id="saved-roles-heading">Your roles</h2>
          {orderSaved && <p className={styles.notice} role="status">Application order saved.</p>}
          {state.value.internships.length > 1 && <p className={styles.note}>Select two internships to compare their dates, evidence, and next steps.</p>}
          <ul className={styles.savedList}>
            {state.value.internships.map(item => {
              const itemTitle = savedTitle(item.posting);
              const checked = selected.includes(item.id);
              return <li className={styles.savedRole} key={item.id}>
                <div className={styles.roleHeading}>
                  {state.value.internships.length > 1 && <label className={styles.selectRole}>
                    <input type="checkbox" checked={checked} disabled={selected.length === 2 && !checked}
                      aria-label={"Select " + itemTitle + " to compare"} onChange={event => {
                        setSelected(ids => event.target.checked ? [...ids, item.id].slice(0, 2) : ids.filter(id => id !== item.id));
                      }} />
                  </label>}
                  <div className={styles.roleTitle}>
                  <h3 dir="auto">{itemTitle}</h3>
                  {item.posting.employer && <p className={styles.note} dir="auto">{item.posting.employer}</p>}
                  </div>
                </div>
                <dl className={styles.cardFacts}>
                  <div><dt>Apply by</dt><dd dir="auto">{savedDate(item.posting, "deadline")}</dd></div>
                  <div><dt>Next action</dt><dd>{item.decision?.action ?? "No decision yet"}</dd></div>
                </dl>
                <div className={styles.actions}>
                  <Link className={styles.text} aria-label={"Open " + itemTitle} href={savedBase + "/" + item.id}>Open internship</Link>
                </div>
              </li>;
            })}
          </ul>
          {state.value.internships.length > 1 && <div className={styles.actions}>
            {selected.length === 2
              ? <Link className={styles.primary} href={savedBase + "/compare?" + new URLSearchParams({ left: selected[0], right: selected[1] })}>
                Compare selected roles
              </Link>
              : <button className={styles.primary} disabled>Compare selected roles</button>}
            <p className={styles.note} role="status">{selected.length} of 2 selected</p>
          </div>}
        </section>
        <aside className={styles.aside}><h2>Open employer questions</h2>
          {state.value.internships.some(item => item.decision?.question)
            ? state.value.internships.filter(item => item.decision?.question).map(item => <div className={styles.questionSummary} key={item.id}>
              <Link href={savedBase + "/" + item.id} dir="auto">{savedTitle(item.posting)}</Link>
              <p dir="auto">{item.decision?.question}</p>
            </div>)
            : <p className={styles.note}>No open questions.</p>}
        </aside>
      </div>}
    </>}
  </SavedShell>;
}
