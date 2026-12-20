"use client";

import { useRef } from "react";
import AccountForm from "../../components/account-form";
import ComparisonEvidence from "../../components/comparison-evidence";
import DecisionPanel from "../../components/decision-panel";
import type { RoleDecision } from "../../lib/guest-session.ts";
import { dateFields, postingFields } from "../../lib/postings/posting.ts";
import { jsonRequest, savedRequest } from "../../lib/saved/saved-internship-client.ts";
import type { EditDecisionInput, SavedInternship } from "../../lib/saved/saved-internships.ts";
import { SavedError, SavedShell, savedApi, savedDate, savedTitle } from "./saved-ui";
import { useSavedResource } from "./use-saved-resource";
import styles from "../../styles/results.module.css";

export default function SavedDetail({ id }: { id: string }) {
  const path = savedApi + "/" + encodeURIComponent(id);
  const { state, reload, replace } = useSavedResource<{ internship: SavedInternship }>(path);
  const pending = useRef<EditDecisionInput | null>(null);

  if (state.kind !== "ready") return <SavedShell title="Saved internship" back>
    {state.kind === "loading" && <p role="status">Opening internship…</p>}
    {state.kind === "error" && <SavedError message={state.message} retry={state.status === 404 ? undefined : reload} />}
    {state.kind === "sign-in" && <section className={styles.authPanel}><h2>Sign in to reopen this internship</h2>
      <AccountForm onSignedIn={reload} />
    </section>}
  </SavedShell>;

  const { internship } = state.value;
  const { posting, evidence, decision } = internship;

  async function saveDecision(next: RoleDecision) {
    if (!pending.current || JSON.stringify(pending.current.decision) !== JSON.stringify(next)) {
      pending.current = { revision: internship.revision, requestId: crypto.randomUUID(), decision: next };
    }
    const result = await savedRequest<{ internship: SavedInternship }>(path, jsonRequest("PATCH", pending.current));
    pending.current = null;
    replace(result);
    return "Decision saved.";
  }

  return <SavedShell title={savedTitle(posting)} intro={posting.employer} back>
    <div className={styles.layout}>
      <div className={styles.column}>
        <section className={styles.panel} aria-labelledby="saved-evidence-title">
          <h2 id="saved-evidence-title">Saved requirements and evidence</h2>
          {evidence.length ? <ComparisonEvidence rows={evidence} /> : <p className={styles.note}>The posting has no confirmed requirements.</p>}
        </section>
        <DecisionPanel decision={decision} buttonText="Save decision" onSave={saveDecision} />
      </div>
      <aside className={styles.aside}><h2>Confirmed posting</h2>
        <dl className={styles.facts}>{dateFields.map(field => <div key={field}><dt>{postingFields[field]}</dt>
          <dd dir="auto">{savedDate(posting, field)}</dd></div>)}
          {(["work", "eligibility"] as const).filter(field => posting[field]).map(field => <div key={field}>
            <dt>{postingFields[field]}</dt><dd dir="auto">{posting[field]}</dd>
          </div>)}
        </dl>
        {posting.url && <a href={posting.url} target="_blank" rel="noreferrer">Open original posting (new tab)</a>}
      </aside>
    </div>
  </SavedShell>;
}
