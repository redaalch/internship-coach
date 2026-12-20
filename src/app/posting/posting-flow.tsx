"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  MAX_AI_POSTING_LENGTH, MAX_POSTING_LENGTH, MAX_POSTING_URL_LENGTH, SAMPLE_POSTING,
  reviewPosting, samePostingSource, dateFields, postingFields, priorities,
  type DateField, type PostingField, type PostingReview, type PostingSource, type Requirement,
} from "../../lib/postings/posting";
import {
  emptyPosting as emptySession, readPostingSession as getSavedSession, readExperienceSession, postingKey, writeSession,
  preparationPostingKey, preparationExperienceKey,
  type PostingMethod as Method, type PostingDraft as Draft, type PostingSession as Session,
} from "../../lib/guest-session";
import FlowNavigation from "../../components/flow-navigation";
import { Icon } from "../../components/icon";
import styles from "./posting.module.css";

type Step = "intake" | "review" | "confirmed";
type Pending = { kind: "import" } | { kind: "suggest"; source: PostingSource };

const roleFields = ["role", "employer", "work", "eligibility"] as const;
const headings = {
  intake: "Add the internship posting",
  review: "Review the posting",
  confirmed: "Posting confirmed",
};
const unavailable = "We couldn’t read that posting. Try again or paste the posting text.";
const timedOut = "Import took too long. Try again or paste the posting text.";
const conflictingDates = "The posting gives more than one date.";

function hasDateConflict(review: PostingReview, field: DateField) {
  return !review[field].trim() && review.dateConflicts?.includes(field);
}

function currentStep(draft: Draft | undefined): Step {
  const requested = new URLSearchParams(window.location.search).get("step");
  if (requested === "confirmed" && draft?.confirmed) return "confirmed";
  return draft && (requested === "review" || requested === "confirmed") ? "review" : "intake";
}

export default function PostingFlow() {
  const router = useRouter();
  const [session, setSession] = useState(emptySession);
  const sessionRef = useRef(emptySession);
  const [step, setStep] = useState<Step>("intake");
  const [fromPreparation, setFromPreparation] = useState(false);
  const sessionKey = useRef(postingKey);
  const [hasExperience, setHasExperience] = useState(false);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<Pending>();
  const [error, setError] = useState<{ message: string; invalid?: true }>();
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const urlField = useRef<HTMLInputElement>(null);
  const textField = useRef<HTMLTextAreaElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const priorRequirements = useRef<HTMLFieldSetElement>(null);
  const requirementFocus = useRef<number | null>(null);

  function save(next: Session) {
    sessionRef.current = next;
    setSession(next);
    writeSession(sessionKey.current, next);
  }

  useEffect(() => {
    function restore() {
      const preparing = new URLSearchParams(window.location.search).get("from") === "prepare";
      sessionKey.current = preparing ? preparationPostingKey : postingKey;
      setFromPreparation(preparing);
      setHasExperience(readExperienceSession(preparing ? preparationExperienceKey : undefined).confirmed.length > 0);
      const restored = getSavedSession(sessionKey.current);
      sessionRef.current = restored;
      setSession(restored);
      setStep(currentStep(restored.draft));
    }
    restore();
    setReady(true);

    function onPopState() {
      request.current?.abort();
      request.current = null;
      setPending(undefined);
      setError(undefined);
      restore();
    }
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      request.current?.abort();
      request.current = null;
    };
  }, []);

  useEffect(() => {
    if (ready) heading.current?.focus();
  }, [ready, step]);

  useEffect(() => {
    if (error && !error.invalid) errorMessage.current?.focus();
  }, [error]);

  useEffect(() => {
    const index = requirementFocus.current;
    if (index === null) return;
    const list = priorRequirements.current;
    const fields = list?.querySelectorAll<HTMLTextAreaElement>("textarea[data-requirement]");
    (fields?.[index] ?? list?.querySelector<HTMLButtonElement>("[data-add-requirement]"))?.focus();
    requirementFocus.current = null;
  }, [session.draft?.review.requirements]);

  function go(next: Step) {
    const url = new URL(window.location.href);
    if (next === "intake") url.searchParams.delete("step");
    else url.searchParams.set("step", next);
    window.history.pushState(null, "", url.pathname + url.search);
    setStep(next);
    setError(undefined);
    window.scrollTo(0, 0);
  }

  function stopRequest() {
    request.current?.abort();
    request.current = null;
    setPending(undefined);
  }

  function chooseMethod(method: Method) {
    if (method === sessionRef.current.method) return;
    stopRequest();
    setError(undefined);
    save({ ...sessionRef.current, method });
  }

  function showExample() {
    stopRequest();
    setError(undefined);
    save({ ...sessionRef.current, method: "paste", text: SAMPLE_POSTING });
    requestAnimationFrame(() => textField.current?.focus());
  }

  function openReview(source: PostingSource, suggestion?: PostingReview, status?: Draft["suggestions"]) {
    const current = sessionRef.current;
    const previous = current.draft;
    const draft = previous && samePostingSource(previous.source, source)
      ? { ...previous, source }
      : { source, review: suggestion ?? reviewPosting(source.text), suggestions: status };
    save({ ...current, draft });
    go("review");
  }

  async function prepareReview(source: PostingSource, controller = new AbortController()) {
    const current = sessionRef.current;
    if (samePostingSource(current.draft?.source, source) || current.useAI === false) {
      stopRequest();
      openReview(source);
      return;
    }
    if (source.text.length > MAX_AI_POSTING_LENGTH) {
      stopRequest();
      openReview(source, undefined, "unavailable");
      return;
    }

    request.current = controller;
    setPending({ kind: "suggest", source });
    setError(undefined);
    let suggestion: PostingReview | undefined;
    try {
      const response = await fetch("/api/posting-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: source.text }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]),
      });
      if (response.ok) suggestion = (await response.json()).review ?? undefined;
    } catch {
      // The local parser can still open the draft.
    } finally {
      if (request.current === controller) {
        stopRequest();
        openReview(source, suggestion, suggestion ? "gemini" : "unavailable");
      }
    }
  }

  function paste(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    if (!sessionRef.current.text.trim()) {
      setError({ message: "Paste the internship posting to continue.", invalid: true });
      textField.current?.focus();
      return;
    }
    void prepareReview({ text: sessionRef.current.text });
  }

  async function importLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const url = sessionRef.current.url.trim();
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new Error();
    } catch {
      setError({ message: "Enter a public posting link starting with https:// or http://.", invalid: true });
      urlField.current?.focus();
      return;
    }

    const controller = new AbortController();
    const deadline = AbortSignal.timeout(35_000);
    request.current = controller;
    setPending({ kind: "import" });
    setError(undefined);
    try {
      const response = await fetch("/api/posting-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
        signal: AbortSignal.any([controller.signal, deadline]),
      });
      const data = await response.json();
      if (request.current !== controller) return;
      if (response.ok && typeof data.text === "string" && typeof data.url === "string") {
        await prepareReview({ text: data.text, url: data.url }, controller);
      } else {
        const message = typeof data?.error === "string" ? data.error : unavailable;
        setError(response.status === 400 || response.status === 413 ? { message, invalid: true } : { message });
        if (response.status === 400 || response.status === 413) urlField.current?.focus();
      }
    } catch {
      if (request.current === controller) setError({ message: deadline.aborted ? timedOut : unavailable });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPending(undefined);
      }
    }
  }

  function changeReview(revise: (current: PostingReview) => PostingReview) {
    const { draft, ...current } = sessionRef.current;
    if (draft) save({ ...current, draft: { ...draft, review: revise(draft.review) } });
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = sessionRef.current;
    const draft = current.draft;
    if (!draft) return;
    const confirmed = { ...draft.review, requirements: draft.review.requirements.filter(item => item.wording.trim()) };
    save({ ...current, draft: { ...draft, review: confirmed, confirmed } });
    if (fromPreparation) router.push("/prepare?step=result");
    else go("confirmed");
  }

  const draft = session.draft;
  const review = step === "confirmed" ? draft?.confirmed : draft?.review;
  const reviewIntro = draft?.suggestions === "gemini"
    ? "Gemini suggested posting details. Check them against the original before confirming."
    : draft?.suggestions === "unavailable"
      ? "Gemini suggestions are unavailable. You can still check and edit the details below."
      : "Check the dates and requirements against the original. You can correct any field.";

  return (
    <section className={styles.workflow} aria-labelledby="posting-heading">
      <FlowNavigation step={fromPreparation ? undefined : 1}>
        {fromPreparation
          ? <Link className="back-link" href="/prepare?step=result"><span className="arrow" aria-hidden="true" />Back to CV draft</Link>
          : step === "intake"
          ? <Link className="back-link" href="/"><span className="arrow" aria-hidden="true" />Back to choices</Link>
          : <button type="button" className="back-link" onClick={() => go(step === "review" ? "intake" : "review")}>
            <span className="arrow" aria-hidden="true" />{step === "review" ? "Change source" : "Back to review"}
          </button>}
      </FlowNavigation>
      <div className={step === "intake" ? "entry-split " + styles.start : styles.reviewGrid}>
        <div className={step !== "intake" ? styles.sourceColumn : undefined}>
          <header className={styles.pageHeader}>
            <span className="flow-label">Internship posting</span>
            <h1 ref={heading} id="posting-heading" tabIndex={-1}>{headings[step]}</h1>
            <p>
              {step === "intake" && "Provide the internship you want to compare with your experience."}
              {step === "review" && reviewIntro}
              {step === "confirmed" && "You can return to these details while you add your experience."}
            </p>
            {step === "intake" && <p className="flow-note"><Icon name="info" />No account needed to start.</p>}
          </header>
          {step !== "intake" && draft && <OriginalPosting source={draft.source} />}
        </div>

        {step === "intake" && (
          <div className="flow-panel">
            <h2>{session.method === "link" ? "Import from a link" : "Paste the posting"}</h2>
            <p>{session.method === "link" ? "Paste the link to the original internship posting." : "Copy the employer’s wording from the posting."}</p>
            <form className={styles.intakeForm} onSubmit={session.method === "link" ? importLink : paste} noValidate>
              {session.method === "link" ? (
                <label className={styles.field}>
                  <span id="posting-link-label">Posting link</span>
                  <span className={styles.url}><Icon name="link" />
                    <input ref={urlField} type="url" name="url" inputMode="url" autoComplete="url"
                      placeholder="https://company.com/careers/internship" maxLength={MAX_POSTING_URL_LENGTH} value={session.url}
                      required readOnly={Boolean(pending)} aria-invalid={error?.invalid} aria-labelledby="posting-link-label"
                      aria-describedby={error ? "source-error link-hint" : "link-hint"}
                      onChange={event => {
                        save({ ...sessionRef.current, url: event.target.value });
                        setError(undefined);
                      }} />
                  </span>
                  <small id="link-hint">Use a page anyone can open without signing in.</small>
                </label>
              ) : (
                <label className={styles.field}>
                  <span id="posting-text-label">Posting text</span>
                  <textarea ref={textField} name="posting" rows={7} dir="auto" maxLength={MAX_POSTING_LENGTH}
                    value={session.text} required readOnly={Boolean(pending)} aria-invalid={error?.invalid} aria-labelledby="posting-text-label"
                    aria-describedby={error ? "source-error paste-hint" : "paste-hint"}
                    onChange={event => {
                      save({ ...sessionRef.current, text: event.target.value });
                      setError(undefined);
                    }} />
                  <small id="paste-hint">{session.text === SAMPLE_POSTING ? "This is a fictional posting." : "Include the dates and requirements if the employer lists them."}</small>
                </label>
              )}
              {!pending && <button className={styles.textButton} type="button" onClick={showExample}>Try an example</button>}
              <div className={styles.aiOption}>
                <label><input type="checkbox" checked={session.useAI ?? true} disabled={Boolean(pending)}
                  aria-describedby="posting-ai-hint" onChange={event => {
                    save({ ...sessionRef.current, useAI: event.target.checked });
                  }} /> Use Gemini suggestions</label>
                <p id="posting-ai-hint">Sends the posting text to Google to suggest dates, requirements and role details.</p>
              </div>
              {error && (
                <div className={styles.error}>
                  <p id="source-error" role="alert" ref={errorMessage} tabIndex={-1}>{error.message}</p>
                </div>
              )}
              <p className={styles.importStatus} role="status">
                {pending?.kind === "import" && "Importing the posting. This may take up to 30 seconds."}
                {pending?.kind === "suggest" && "Gemini is finding details in the posting."}
              </p>
              <div className={styles.intakeActions}>
                <button className={styles.primary} type="submit" disabled={Boolean(pending) || !ready}>
                  {pending?.kind === "suggest" ? "Preparing review…" : session.method === "link"
                    ? (pending ? "Importing…" : "Import posting") : "Review posting"}
                </button>
                {pending?.kind === "import" && <button className={styles.textButton} type="button" onClick={() => {
                  stopRequest();
                  urlField.current?.focus();
                }}>Cancel import</button>}
                {pending?.kind === "suggest" && <button className={styles.textButton} type="button" onClick={() => {
                  stopRequest();
                  openReview(pending.source);
                }}>Review without AI</button>}
              </div>
            </form>
            {!pending && <div className={styles.alternative}>
              <span>or</span>
              <button type="button" className="button-secondary" onClick={() => {
                const next = session.method === "link" ? "paste" : "link";
                chooseMethod(next);
                requestAnimationFrame(() => (next === "link" ? urlField : textField).current?.focus());
              }}>{session.method === "link" ? "Paste text" : "Public link"}<Icon name="arrow" /></button>
            </div>}
            {draft && (
              <button type="button" className={styles.resume} onClick={() => {
                stopRequest();
                go(draft.confirmed ? "confirmed" : "review");
              }}>{draft.confirmed ? "Open confirmed posting" : "Resume previous review"}</button>
            )}
            <p className="flow-footnote">Next, review the dates and requirements before adding your experience.</p>
          </div>
        )}

        {step === "review" && draft && review && (
          <form className={"flow-panel " + styles.reviewForm} onSubmit={confirm}>
            <section className={styles.reviewSection} aria-labelledby="dates-title">
              <h2 id="dates-title">Dates</h2>
              <div className={styles.dateFields}>
                {dateFields.map(field => <ReviewField key={field} name={field} value={review[field]}
                  conflict={hasDateConflict(review, field)} onChange={value => {
                    changeReview(current => ({ ...current, [field]: value }));
                  }} />)}
              </div>
              <ScheduleQuestion review={review} />
            </section>

            <fieldset className={styles.requirements} ref={priorRequirements} aria-labelledby="requirements-title">
              <h2 id="requirements-title">Requirements</h2>
              {!review.requirements.length && <p className={styles.muted}>No requirements identified. You can add any you find in the original.</p>}
              {review.requirements.map((item, index) => (
                <RequirementRow key={index} index={index} item={item}
                  update={next => changeReview(current => ({
                    ...current, requirements: current.requirements.map((row, i) => i === index ? next : row),
                  }))}
                  remove={() => {
                    requirementFocus.current = Math.min(index, review.requirements.length - 2);
                    changeReview(current => ({ ...current, requirements: current.requirements.filter((_, i) => i !== index) }));
                  }} />
              ))}
              <button className={styles.textButton} type="button" data-add-requirement onClick={() => {
                requirementFocus.current = review.requirements.length;
                changeReview(current => ({ ...current, requirements: [...current.requirements, { wording: "", priority: "Unclear" }] }));
              }}>Add a requirement</button>
            </fieldset>

            <details className={styles.roleDetails}>
              <summary>Role details{review.role && <span> · {review.role}</span>}</summary>
              <div className={styles.roleFields}>
                {roleFields.map(field => <ReviewField key={field} name={field} value={review[field]} onChange={value => {
                  changeReview(current => ({ ...current, [field]: value }));
                }} />)}
              </div>
            </details>

            <div className={styles.reviewActions}>
              <button className={styles.primary} type="submit">Confirm posting</button>
            </div>
          </form>
        )}

        {step === "confirmed" && draft && review && (
          <div className={"flow-panel " + styles.reviewForm}>
            <section className={styles.reviewSection} aria-labelledby="confirmed-dates">
              <h2 id="confirmed-dates">Dates</h2>
              <dl className={styles.dateFields}>
                {dateFields.map(field => (
                  <div key={field}>
                    <dt>{postingFields[field]}</dt>
                    <dd>
                      {review[field].trim() || (hasDateConflict(review, field) ? "Conflicting dates" : "Not listed")}
                      {hasDateConflict(review, field) && <span className={styles.dateConflict}>{conflictingDates}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
              <ScheduleQuestion review={review} />
            </section>
            <section className={styles.reviewSection} aria-labelledby="confirmed-requirements">
              <h2 id="confirmed-requirements">Requirements</h2>
              {review.requirements.length ? (
                <ul className={styles.confirmedRequirements}>
                  {review.requirements.map(({ wording, priority }, index) => (
                    <li key={index}><strong>{priority}</strong><span dir="auto">{wording}</span></li>
                  ))}
                </ul>
              ) : <p className={styles.muted}>No requirements listed.</p>}
            </section>
            {roleFields.some(field => review[field].trim()) && (
              <details className={styles.roleDetails}>
                <summary>Role details</summary>
                <dl className={styles.confirmedRole}>
                  {roleFields.filter(field => review[field].trim()).map(field => (
                    <div key={field}><dt>{postingFields[field]}</dt><dd dir="auto">{review[field]}</dd></div>
                  ))}
                </dl>
              </details>
            )}
            <div className={styles.confirmedActions}>
              {hasExperience
                ? <Link className={styles.primary} href="/comparison">Compare requirements</Link>
                : <Link className={styles.primary} href="/experience?from=posting">Add your experience</Link>}
              <button className={styles.textButton} type="button" onClick={() => go("review")}>Edit posting</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ReviewField({ name, value, conflict, onChange }: {
  name: PostingField;
  value: string;
  conflict?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className={styles.field}>
      <span id={name + "-label"}>{postingFields[name]}</span>
      {name === "work" || name === "eligibility"
        ? <textarea name={name} rows={2} value={value} placeholder="Not listed" dir="auto" aria-labelledby={name + "-label"}
            onChange={event => onChange(event.target.value)} />
        : <input name={name} value={value} placeholder={conflict ? "Conflicting dates" : "Not listed"} dir="auto" aria-labelledby={name + "-label"}
            aria-describedby={conflict ? name + "-conflict" : undefined}
            onChange={event => onChange(event.target.value)} />}
      {conflict && <small id={name + "-conflict"}>{conflictingDates}</small>}
    </label>
  );
}

function RequirementRow({ item, index, update, remove }: {
  item: Requirement;
  index: number;
  update: (item: Requirement) => void;
  remove: () => void;
}) {
  return (
    <div className={styles.requirementRow} role="group" aria-label={"Requirement " + (index + 1)}>
      <label className={styles.field}>
        <span>Employer’s wording</span>
        <textarea data-requirement value={item.wording} rows={2} dir="auto"
          onChange={event => update({ ...item, wording: event.target.value })} />
      </label>
      <div className={styles.requirementControls}>
        <label className={styles.field}>
          <span>Priority</span>
          <select value={item.priority} onChange={event => update({ ...item, priority: event.target.value as Requirement["priority"] })}>
            {priorities.map(priority => <option key={priority}>{priority}</option>)}
          </select>
        </label>
        <button type="button" className={styles.textButton} aria-label={"Remove requirement " + (index + 1)} onClick={remove}>Remove</button>
      </div>
    </div>
  );
}

function ScheduleQuestion({ review }: { review: PostingReview }) {
  const start = review.start.trim();
  const end = review.end.trim();
  if (start && end) return null;
  const question = start ? "What date does the internship end?"
    : end ? "What date does the internship start?"
      : "What are the internship’s start and end dates?";
  return (
    <aside className={styles.question} aria-label="Ask the employer">
      <p><strong>Ask the employer</strong></p>
      <p>{question} Check this against the time you have available.</p>
    </aside>
  );
}

function OriginalPosting({ source }: { source: PostingSource }) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 761px)");
    function setInitialState() {
      if (disclosure.current) disclosure.current.open = wide.matches;
    }
    setInitialState();
    wide.addEventListener("change", setInitialState);
    return () => wide.removeEventListener("change", setInitialState);
  }, []);

  return (
    <details className={styles.original} ref={disclosure} open>
      <summary>Original posting</summary>
      {source.url && <a href={source.url} target="_blank" rel="noreferrer">Open original link (new tab)</a>}
      <div className={styles.originalText} role="region" aria-label="Original posting text" tabIndex={0}>
        <p dir="auto">{source.text}</p>
      </div>
    </details>
  );
}
