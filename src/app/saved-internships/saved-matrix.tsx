"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { evidenceStatuses } from "../../lib/comparison.ts";
import { dateFields, postingFields } from "../../lib/postings/posting.ts";
import type { SavedInternship } from "../../lib/saved/saved-internships.ts";
import { jsonRequest, savedRequest } from "../../lib/saved/saved-internship-client.ts";
import { SavedError, SavedShell, savedApi, savedBase, savedDate, savedTitle } from "./saved-ui";
import { useSavedResource } from "./use-saved-resource";
import styles from "../../styles/results.module.css";

function Matrix({ internships }: { internships: SavedInternship[] }) {
  const fields: { label: string; value: (role: SavedInternship) => ReactNode }[] = [
    { label: "Employer", value: role => role.posting.employer || "Not listed" },
    ...dateFields.map(field => ({ label: postingFields[field], value: (role: SavedInternship) => savedDate(role.posting, field) })),
    { label: "Evidence", value: role => role.evidence.length ? <ul className={styles.matrixEvidence}>
      {role.evidence.map((row, i) => <li key={i}>
        <strong dir="auto">{row.wording}</strong>
        <span className={styles.note}>{row.priority} · {evidenceStatuses[row.status]}</span>
        {row.evidence.length > 0 && <details>
          <summary>Show evidence</summary>
          {row.evidence.map((item, index) => <blockquote className={styles.quote} key={index}>
            <span>{item.source} · {item.section}</span><p dir="auto">{item.wording}</p>
          </blockquote>)}
        </details>}
      </li>)}
    </ul> : "No confirmed requirements" },
    { label: "Next action", value: role => role.decision?.action ?? "No decision yet" },
    { label: "Open employer question", value: role => role.decision?.question || "No open question" },
  ];
  return <>
    <table className={styles.matrix}>
      <caption className={styles.visuallyHidden}>Comparison of two saved internships</caption>
      <thead><tr><th scope="col">Details</th>{internships.map(role => <th scope="col" key={role.id}>
        <Link dir="auto" href={savedBase + "/" + role.id}>{savedTitle(role.posting)}</Link>
      </th>)}</tr></thead>
      <tbody>{fields.map(({ label, value }) => <tr key={label}><th scope="row">{label}</th>
        {internships.map(role => <td key={role.id} dir="auto">{value(role)}</td>)}
      </tr>)}</tbody>
    </table>
    <div className={styles.mobileMatrix}>
      <div className={styles.actions}>{internships.map(role => <Link className={styles.text} key={role.id}
        href={savedBase + "/" + role.id} dir="auto">{savedTitle(role.posting)}</Link>)}</div>
      {fields.filter(({ label }) => label !== "Employer").map(({ label, value }) => <section className={styles.matrixGroup} key={label}>
        <h2>{label}</h2>
        <dl>{internships.map(role => <div key={role.id}>
          <dt dir="auto">{[savedTitle(role.posting), role.posting.employer].filter(Boolean).join(" · ")}</dt>
          <dd dir="auto">{value(role)}</dd>
        </div>)}</dl>
      </section>)}
    </div>
  </>;
}

export default function SavedMatrix({ left, right }: { left: string; right: string }) {
  const path = savedApi + "?" + new URLSearchParams({ left, right });
  const { state, reload } = useSavedResource<{ internships: SavedInternship[] }>(path);
  return <SavedShell title="Compare saved roles" intro="Line up dates and open questions, then decide which role to work on first." back>
    {state.kind === "loading" && <p role="status">Opening selected internships…</p>}
    {state.kind === "error" && <SavedError message={state.message} retry={state.status >= 500 || state.status === 0 ? reload : undefined} />}
    {state.kind === "sign-in" && <section className={styles.empty}>
      <p>Sign in to compare your saved internships.</p>
      <Link className={styles.primary} href={savedBase}>Open saved internships</Link>
    </section>}
    {state.kind === "ready" && <OrderedRoles internships={state.value.internships} />}
  </SavedShell>;
}

function OrderedRoles({ internships }: { internships: SavedInternship[] }) {
  const router = useRouter();
  const [roles, setRoles] = useState(internships);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const move = useRef<HTMLButtonElement>(null);
  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await savedRequest(savedApi, jsonRequest("PATCH", { ids: roles.map(role => role.id) }));
      router.push(savedBase + "?order=saved");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "We couldn’t save this order. Try again.");
      setSaving(false);
    }
  }
  return <>
    <Matrix internships={roles} />
    <section className={styles.decision} aria-labelledby="order-title">
      <h2 id="order-title">Application order</h2>
      <p className={styles.note}>Move a role up to change the order in your saved list.</p>
      <ol className={styles.roleOrder}>{roles.map((role, i) => <li key={role.id}>
        <strong dir="auto">{savedTitle(role.posting)}</strong> {i > 0 && <button type="button" className={styles.text} ref={move}
          aria-label={"Move up " + savedTitle(role.posting)} disabled={saving} onClick={() => {
            setRoles(([first, second]) => [second, first]);
            requestAnimationFrame(() => move.current?.focus());
          }}>Move up</button>}
      </li>)}</ol>
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <div className={styles.actions}><button className={styles.primary} type="button" disabled={saving} onClick={() => { void save(); }}>
        {saving ? "Saving order…" : "Save order"}
      </button></div>
    </section>
  </>;
}
