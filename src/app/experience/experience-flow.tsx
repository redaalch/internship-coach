"use client";

import { inBrowser, readPdf } from "../../lib/cv/pdf-reader";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CvSection } from "../../lib/cv/cv-sections";
import {
  activityInput, guidedActivity, confirmExperience, cvOcrErrors, experienceMethods, MAX_CV_PDF_BYTES, MAX_CV_PDF_PAGES,
  MAX_EXPERIENCE_LENGTH, updateExperienceSources,
  type ActivityInput, type ExperienceEntry, type ExperienceMethod,
} from "../../lib/cv/experience";
import {
  emptyExperience as emptySession, readExperienceSession as readSession, experienceKey, writeSession,
  readPostingSession, preparationExperienceKey, preparationPostingKey, type ExperienceSession as Session,
} from "../../lib/guest-session";
import ReviewSections from "./review-sections";
import CvStructureReview from "./cv-structure-review";
import FlowNavigation from "../../components/flow-navigation";
import { Icon } from "../../components/icon";
import { compareExperience, comparisonEvidence, evidenceStatuses, type ComparisonRow } from "../../lib/comparison";
import type { PostingReview } from "../../lib/postings/posting";
import styles from "./experience.module.css";

type Step = "intake" | "review" | "confirmed";
const methodLabels = { manual: "Describe a project", paste: "Paste CV text", pdf: "Upload a PDF" };
const blankActivity: ActivityInput = { project: "", mine: "", team: "" };

function ActivityFields({ input, onChange, id, review, error }: {
  input: ActivityInput; onChange: (next: ActivityInput) => void; id: string; review?: boolean; error?: boolean;
}) {
  return <>
    <div className={styles.field}>
      <label htmlFor={id + "-project"}>{review ? "Project or activity" : "Project, activity, or job"}</label>
      <input id={id + "-project"} value={input.project} dir="auto" maxLength={240} placeholder="Project or activity name"
        onChange={event => onChange({ ...input, project: event.target.value })} />
    </div>
    <div className={styles.field}>
      <label htmlFor={id + "-mine"}>{review ? "Your contribution" : "What did you do yourself?"}</label>
      <textarea id={id + "-mine"} value={input.mine} dir="auto" rows={3} maxLength={MAX_EXPERIENCE_LENGTH} aria-invalid={error}
        aria-describedby={error ? "input-error" : undefined} onChange={event => onChange({ ...input, mine: event.target.value })} />
    </div>
    {!review && <details className={styles.example}><summary>See a fictional example</summary>
      <p>I tested six endpoints and documented the failures.</p></details>}
    <div className={styles.field}>
      <label htmlFor={id + "-team"}>{review ? "Other people’s work (optional)" : "What did other people do? (optional)"}</label>
      <textarea id={id + "-team"} value={input.team} dir="auto" rows={2} maxLength={MAX_EXPERIENCE_LENGTH}
        onChange={event => onChange({ ...input, team: event.target.value })} />
    </div>
  </>;
}
const sourceLabels = { manual: "Your description", paste: "Pasted CV", pdf: "PDF text" };
const copy = {
  intake: { title: "Add your experience", intro: "Bring one piece of work you can explain in your own words." },
  review: {
    title: "Review your experience",
    intro: "Open each section to check the wording. If you worked with others, mark who did each contribution.",
  },
  confirmed: { title: "Experience confirmed", intro: "You can reopen your wording before using it in a CV or comparison." },
};

function stepFromLocation(session: Session): Step {
  const step = new URLSearchParams(window.location.search).get("step");
  if (step === "confirmed" && session.confirmed.length) return "confirmed";
  if ((step === "review" || step === "confirmed") && session.entries.length) return "review";
  return "intake";
}

export default function ExperienceFlow() {
  const router = useRouter();
  const [session, setSession] = useState(emptySession);
  const sessionRef = useRef(emptySession);
  const [step, setStep] = useState<Step>("intake");
  const [posting, setPosting] = useState<PostingReview>();
  const [previous, setPrevious] = useState<ComparisonRow>();
  const [choosing, setChoosing] = useState(false);
  const [fromPosting, setFromPosting] = useState(false);
  const [fromPreparation, setFromPreparation] = useState(false);
  const sessionKey = useRef(experienceKey);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [file, setFile] = useState<File>();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<{ message: string; field?: true }>();
  const request = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);

  function save(next: Session) {
    sessionRef.current = next;
    setSession(next);
    setStorageError(!writeSession(sessionKey.current, next));
  }

  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(window.location.search);
      const from = params.get("from");
      sessionKey.current = from === "prepare" ? preparationExperienceKey : experienceKey;
      const role = readPostingSession(from === "prepare" ? preparationPostingKey : undefined).draft?.confirmed;
      setPosting(role);
      const restored = readSession(sessionKey.current);
      const requirement = role?.requirements[Number(params.get("requirement")) - 1];
      setPrevious(from === "posting" && requirement && restored.confirmed.length
        ? compareExperience([requirement], comparisonEvidence(restored.confirmed))[0] : undefined);
      sessionRef.current = restored;
      setSession(restored);
      setStep(stepFromLocation(restored));
      setChoosing(from === "posting" && !restored.entries.length && !restored.activity && !restored.inputs.paste);
      setFromPosting(from === "posting");
      setFromPreparation(from === "prepare");
    }
    restore();
    setReady(true);

    function onPopState() {
      request.current?.abort();
      request.current = null;
      setReading(false);
      setFile(undefined);
      if (fileInput.current) fileInput.current.value = "";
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
    if (error && !error.field) errorMessage.current?.focus();
  }, [error]);

  function stopReading() {
    request.current?.abort();
    request.current = null;
    setReading(false);
  }

  function go(next: Step) {
    stopReading();
    const url = new URL(window.location.href);
    if (next === "intake") url.searchParams.delete("step");
    else url.searchParams.set("step", next);
    window.history.pushState(null, "", url.pathname + url.search);
    setStep(next);
    setError(undefined);
    setFile(undefined);
    window.scrollTo(0, 0);
  }

  function selectMethod(method: ExperienceMethod, focusInput = false) {
    if (method === sessionRef.current.method) return;
    stopReading();
    setError(undefined);
    setFile(undefined);
    save({ ...sessionRef.current, method });
    if (focusInput) requestAnimationFrame(() => (method === "manual" ? document.getElementById("activity-mine") : textInput.current)?.focus());
  }

  function openReview(method: ExperienceMethod, text: string) {
    const current = sessionRef.current;
    const entries = updateExperienceSources(current.entries, method, text, { regroupOldImport: true });
    if (!entries) {
      if (method === "pdf") setError({ message: cvOcrErrors.unreadable });
      else {
        setError({
          message: method === "manual" ? "Describe an activity to continue." : "Paste your CV text to continue.",
          field: true,
        });
        textInput.current?.focus();
      }
      return;
    }
    if (entries !== current.entries) save({ ...current, entries, hasChanges: true });
    go("review");
  }

  function openIntake(method: ExperienceMethod) {
    selectMethod(method);
    go("intake");
  }

  function keepCv(entry: ExperienceEntry) {
    const current = sessionRef.current;
    const entries = updateExperienceSources(current.entries, entry.method, entry.original);
    if (!entries) return;
    save({ ...current, entries, hasChanges: true });
    setError(undefined);
    const index = entries.indexOf(entry);
    requestAnimationFrame(() => document.getElementById("source-" + index)?.focus());
  }

  function submitText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const current = sessionRef.current;
    const { inputs, method } = current;
    if (method === "pdf") return;
    if (method === "manual") {
      const input = current.activity ?? blankActivity;
      if (!input.mine.trim()) {
        setError({ message: "Add your contribution before reviewing.", field: true });
        document.getElementById("activity-mine")?.focus();
        return;
      }
      const next = guidedActivity(input);
      if (!current.entries.some(item => item.guidedActivity && item.original === next.original)) {
        save({ ...current, entries: [...current.entries, next], hasChanges: true });
      }
      go("review");
      return;
    }
    openReview(method, inputs[method]);
  }

  async function submitPdf(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (request.current) return;
    const invalid = !file || (file.type !== "application/pdf" && !/\.pdf$/iu.test(file.name));
    if (invalid || file?.size === 0 || (file && file.size > MAX_CV_PDF_BYTES)) {
      setError({ message: file && file.size > MAX_CV_PDF_BYTES ? cvOcrErrors.tooLarge : cvOcrErrors.choosePdf, field: true });
      fileInput.current?.focus();
      return;
    }

    const controller = new AbortController();
    const timeout = AbortSignal.timeout(50_000);
    request.current = controller;
    setReading(true);
    setError(undefined);
    try {
      const response = await readPdf(file!, AbortSignal.any([controller.signal, timeout]));
      const result = await response.json();
      if (request.current !== controller) return;
      if (response.ok && typeof result.text === "string" && result.text.trim()
        && result.text.length <= MAX_EXPERIENCE_LENGTH) {
        openReview("pdf", result.text);
      } else {
        const rejectedFile = [413, 415, 422].includes(response.status);
        setError({
          message: typeof result?.error === "string" ? result.error : cvOcrErrors.unavailable,
          field: rejectedFile ? true : undefined,
        });
        if (rejectedFile) requestAnimationFrame(() => errorMessage.current?.focus());
      }
    } catch {
      if (request.current === controller) setError({ message: timeout.aborted ? cvOcrErrors.timeout : cvOcrErrors.unavailable });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setReading(false);
      }
    }
  }

  function updateSections(index: number, sections: CvSection[]) {
    const current = sessionRef.current;
    save({
      ...current,
      entries: current.entries.map((entry, i) => i === index ? { ...entry, sections } : entry),
      hasChanges: true,
    });
    setError(undefined);
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (multipleCvs) return;
    const current = sessionRef.current;
    const confirmed = confirmExperience(current.entries);
    if (!confirmed.length) {
      setError({ message: "Enter wording in at least one section to confirm your experience." });
      return;
    }
    const previousCv = current.confirmed.find(entry => entry.method !== "manual");
    const nextCv = confirmed.find(entry => entry.method !== "manual");
    const cvDetails = previousCv?.original === nextCv?.original ? current.cvDetails : undefined;
    save({ ...current, confirmed, cvDetails, hasChanges: false });
    if (fromPreparation) router.push("/prepare?step=result");
    else if (previous) router.push("/comparison");
    else go("confirmed");
  }

  function startEntry(next: ExperienceMethod) {
    setChoosing(false);
    selectMethod(next);
    requestAnimationFrame(() => {
      const first = next === "pdf" ? fileInput.current : next === "manual" ? document.getElementById("activity-project") : textInput.current;
      first?.focus();
    });
  }

  const correcting = step === "review" && previous;
  const firstCV = step === "intake" && !fromPosting && !fromPreparation && !session.entries.length;
  const method = session.method;
  const savedCopy = storageError
    ? "Your browser couldn’t save this work. Keep this page open to continue editing."
    : copy[step].intro;
  const entries = step === "confirmed" ? session.confirmed : session.entries;
  const cvCount = session.entries.filter(entry => entry.method !== "manual").length;
  const multipleCvs = cvCount > 1;
  const replacingCv = cvCount > 0 && method !== "manual";
  const canResumeReview = session.entries.length > 0 && (session.hasChanges || !session.confirmed.length);
  const sourceActions = (
    <>
      <button className={styles.textButton} type="button" onClick={() => openIntake("manual")}>Add an activity</button>
      <button className={styles.textButton} type="button" onClick={() => openIntake("pdf")}>{cvCount ? "Replace CV" : "Import a CV"}</button>
    </>
  );

  return (
    <section className={styles.workflow} aria-labelledby="experience-heading">
      <FlowNavigation step={correcting ? 3 : fromPosting ? 2 : undefined}>
        {correcting
          ? <Link className="back-link" href="/comparison"><Icon name="back" />Back to comparison</Link>
          : fromPreparation
          ? <Link className="back-link" href="/prepare?step=result"><span className="arrow" aria-hidden="true" />Back to CV draft</Link>
          : step === "intake"
          ? <Link className="back-link" href={fromPosting ? "/posting?step=confirmed" : "/"}>
            <span className="arrow" aria-hidden="true" />{fromPosting ? "Back to confirmed posting" : "Back to choices"}
          </Link>
          : <button className="back-link" type="button" onClick={() => go(step === "confirmed" ? "review" : "intake")}>
            <span className="arrow" aria-hidden="true" />{step === "confirmed" ? "Back to review" : "Back to experience"}
          </button>}
      </FlowNavigation>
      <div className={step === "intake" ? "entry-split " + styles.start : styles.reviewLayout}>
        <header className={styles.pageHeader}>
          <span className="flow-label">{correcting ? "Requirements and evidence" : step === "intake" ? "Your experience" : "Experience review"}</span>
          <h1 id="experience-heading" ref={heading} tabIndex={-1}>
            {correcting ? "Clarify or correct evidence" : firstCV ? "Start your first CV" : copy[step].title}
          </h1>
          <p>{correcting ? "Check the original requirement. Correct your contribution, then confirm to update the comparison."
            : step === "confirmed" ? savedCopy : firstCV
              ? "Coursework, club activities, volunteering, and paid work all count." : copy[step].intro}</p>
          {correcting && <section className={"flow-panel " + styles.previous}>
            <span className="flow-label">Previous comparison</span>
            <h2 dir="auto">{previous.wording}</h2>
            <p>{previous.priority}</p>
            <strong><Icon name={previous.status} />{evidenceStatuses[previous.status]}</strong>
            {previous.evidence.map((example, i) => <blockquote key={i} dir="auto">{example.wording}</blockquote>)}
            <p>{previous.question || previous.explanation}</p>
          </section>}
          {!correcting && fromPosting && posting && <div className={styles.role}>
            <Icon name="work" />
            <div>Comparing with<strong dir="auto">{posting.role || "Confirmed posting"}</strong>
              {posting.employer && <span dir="auto">{posting.employer}</span>}
            </div>
          </div>}
          {step === "intake" && <p className="flow-note"><Icon name="info" />No account needed to start.</p>}
          {storageError && step !== "confirmed" && <p className={styles.error} role="status">{savedCopy}</p>}
        </header>

        {ready && step === "intake" && (choosing ?
          <section className={"flow-panel " + styles.choose}>
            <h2>Choose how to add experience</h2>
            <p>Use a CV you already have, or describe your work in your own words.</p>
            <div className={styles.options}>
              <button type="button" onClick={() => startEntry("pdf")} aria-label={methodLabels.pdf}>
                <span><Icon name="file" /></span><span><strong>{methodLabels.pdf}</strong>Select a PDF of your existing CV.</span><Icon name="arrow" />
              </button>
              <button type="button" onClick={() => startEntry("manual")} aria-label={methodLabels.manual}>
                <span><Icon name="work" /></span><span><strong>{methodLabels.manual}</strong>Use coursework, club activities or paid work.</span><Icon name="arrow" />
              </button>
            </div>
            <button type="button" className="text-action" onClick={() => startEntry("paste")}>{methodLabels.paste}</button>
            <p className="flow-footnote">Next, check your contributions before comparing them with the posting.</p>
          </section> :
          <div className="flow-panel">
            <h2>{method === "manual" ? "Describe your work" : method === "pdf" ? "Upload your CV" : "Paste your CV"}</h2>
            <div className={"method-picker " + styles.methods} role="group" aria-label="How to add your experience">
              {experienceMethods.map(item => (
                <button key={item} type="button" aria-pressed={method === item} onClick={() => selectMethod(item)}>
                  {methodLabels[item]}
                </button>
              ))}
            </div>
            <form className={styles.intakeForm} onSubmit={method === "pdf" ? submitPdf : submitText} noValidate>
              {method === "pdf" ? (
                <>
                  <div className={styles.notice} id="pdf-privacy">
                    <p>{inBrowser ? "Your browser reads the PDF on this device. Check the extracted text before using it." : "Internship Coach reads the PDF on its server and deletes the temporary file and page images when reading ends. This tab keeps the extracted text and your edits."}</p>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="cv-pdf">CV file</label>
                    <p className={styles.hint} id="pdf-limit">PDF, up to {MAX_CV_PDF_PAGES} pages and 5 MB (5,000,000 bytes).</p>
                    <input ref={fileInput} id="cv-pdf" type="file" accept=".pdf,application/pdf" required disabled={reading}
                      aria-invalid={error?.field} aria-describedby={error ? "pdf-limit pdf-privacy input-error" : "pdf-limit pdf-privacy"}
                      onChange={event => {
                        setFile(event.target.files?.[0]);
                        setError(undefined);
                      }} />
                  </div>
                </>
              ) : method === "manual" ? <>
                <ActivityFields id="activity" input={session.activity ?? blankActivity} error={error?.field} onChange={activity => {
                  save({ ...sessionRef.current, activity });
                  setError(undefined);
                }} />
                {!session.activity && session.inputs.manual && <details><summary>Earlier activity wording</summary>
                  <p dir="auto">{session.inputs.manual}</p></details>}
              </> : (
                <>
                  <div className={styles.field}>
                    <label htmlFor="experience-input">CV text</label>
                    <p className={styles.hint} id="experience-hint">Paste the sections you want to use. Keep the language you wrote them in.</p>
                    <textarea ref={textInput} id="experience-input" rows={6} dir="auto" value={session.inputs[method]}
                      required maxLength={MAX_EXPERIENCE_LENGTH} aria-invalid={error?.field}
                      aria-describedby={error ? "experience-hint input-error" : "experience-hint"}
                      onChange={event => {
                        const current = sessionRef.current;
                        save({ ...current, inputs: { ...current.inputs, [method]: event.target.value } });
                        setError(undefined);
                      }} />
                  </div>
                </>
              )}
              {error && (
                <div className={styles.error}>
                  <p id="input-error" ref={errorMessage} tabIndex={-1} role="alert">{error.message}</p>
                  {method === "pdf" && (
                    <div className={styles.recovery}>
                      <button type="button" className={styles.textButton} onClick={() => selectMethod("paste", true)}>Paste CV text</button>
                      <button type="button" className={styles.textButton} onClick={() => selectMethod("manual", true)}>Describe an activity</button>
                    </div>
                  )}
                </div>
              )}
              {replacingCv && <p id="replace-cv-hint" className={styles.hint}>
                A successful import replaces the CV in your draft and its edits. Activities you described separately stay in your draft.
              </p>}
              {method !== "manual" && (
                <div className={styles.structureOptIn}>
                  <label>
                    <input type="checkbox" checked={session.aiStructure} disabled={reading}
                      aria-describedby="cv-structure-hint"
                      onChange={event => save({ ...sessionRef.current, aiStructure: event.target.checked })} />
                    Use Gemini for CVs in this tab
                  </label>
                  <p className={styles.hint} id="cv-structure-hint">
                    After import, Gemini checks Unsorted fields using section categories and generic clues.
                    Your PDF and CV wording stay in the local review.
                  </p>
                </div>
              )}
              <div className={styles.actions}>
                <button type="submit" className={styles.primary} disabled={reading}
                  aria-describedby={replacingCv ? "replace-cv-hint" : undefined}>
                  {reading ? "Reading PDF…" : replacingCv ? "Replace CV" : method === "pdf" ? "Read PDF" : "Review experience"}
                </button>
                {reading && <button type="button" className={styles.textButton} onClick={() => {
                  stopReading();
                  requestAnimationFrame(() => fileInput.current?.focus());
                }}>Cancel PDF reading</button>}
              </div>
              <p className={styles.status} role="status">
                {reading && "Reading your PDF. This may take up to 45 seconds."}
              </p>
            </form>
            {(session.confirmed.length > 0 || canResumeReview) && (
              <div className={styles.resume}>
                {canResumeReview && <button type="button" className={styles.textButton} onClick={() => go("review")}>Resume experience review</button>}
                {session.confirmed.length > 0 && <button type="button" className={styles.textButton} onClick={() => go("confirmed")}>Open confirmed experience</button>}
              </div>
            )}
          </div>
        )}

        {step === "review" && (
          <form className={styles.review} onSubmit={confirm}>
            {multipleCvs && <p className={styles.notice}>
              Choose which CV to keep. Activities you described separately stay in your draft.
            </p>}
            {entries.map((entry, index) => (
              <div className={styles.reviewSource} key={entry.method + ":" + entry.original}>
                {session.aiStructure && !multipleCvs && entry.method !== "manual" && (
                  <CvStructureReview entry={entry}
                    onChecked={() => {
                      const current = sessionRef.current;
                      save({ ...current, entries: current.entries.map((item, i) =>
                        i === index ? { ...item, aiStructureChecked: true } : item) });
                    }}
                    onChange={sections => updateSections(index, sections)} />
                )}
                <section className={styles.source} aria-labelledby={"source-" + index}>
                  <div className={styles.sourceAside}>
                    <OriginalExperience entry={entry} id={"source-" + index} />
                    {multipleCvs && entry.method !== "manual" && <button type="button" className={styles.textButton}
                      onClick={() => keepCv(entry)}>Keep this CV</button>}
                  </div>
                  {entry.guidedActivity ? <div className={styles.guidedReview}>
                    <h2>Contribution</h2>
                    <ActivityFields id={"review-activity-" + index} input={activityInput(entry)} review onChange={next =>
                      updateSections(index, guidedActivity(next).sections)} />
                  </div> : <ReviewSections sections={entry.sections} onChange={sections => updateSections(index, sections)} />}
                </section>
              </div>
            ))}
            {error && <p className={styles.error} ref={errorMessage} tabIndex={-1} role="alert">{error.message}</p>}
            <div className={styles.actions}>
              <button className={styles.primary} type="submit" disabled={multipleCvs}>{correcting ? "Confirm and compare" : "Confirm experience"}</button>
              {sourceActions}
            </div>
          </form>
        )}

        {step === "confirmed" && (
          <div className={styles.review}>
            {entries.map((entry, index) => (
              <section className={styles.source} key={index} aria-labelledby={"confirmed-" + index}>
                <div className={styles.sourceAside}>
                  <OriginalExperience entry={entry} id={"confirmed-" + index} />
                </div>
                {entry.guidedActivity ? <ConfirmedActivity entry={entry} /> : <ReviewSections sections={entry.sections} />}
              </section>
            ))}
            <div className={styles.actions}>
              <Link className={styles.primary} href={fromPosting ? "/comparison" : "/cv"}>{fromPosting ? "Compare requirements" : "Preview your CV"}</Link>
              {fromPosting && <Link className={styles.textButton} href="/cv?from=posting">Preview your CV</Link>}
              {!fromPosting && posting && <Link className={styles.textButton} href="/comparison">Compare requirements</Link>}
              <button type="button" className={styles.outline} onClick={() => go("review")}>Edit experience</button>
              {sourceActions}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ConfirmedActivity({ entry }: { entry: ExperienceEntry }) {
  const { project, mine, team } = activityInput(entry);
  return <div className={styles.guidedReview}>
    <h2>Confirmed wording</h2>
    <div className={styles.confirmedContribution}><h3 dir="auto">{project || "Your contribution"}</h3><p dir="auto">{mine}</p></div>
    {team && <div className={styles.confirmedContribution}><h3>Other people’s work</h3><p dir="auto">{team}</p></div>}
  </div>;
}

function OriginalExperience({ entry, id }: { entry: ExperienceEntry; id: string }) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 761px)");
    const setOpen = () => { if (disclosure.current) disclosure.current.open = wide.matches; };
    setOpen();
    wide.addEventListener("change", setOpen);
    return () => wide.removeEventListener("change", setOpen);
  }, []);
  return <details className={styles.original} ref={disclosure} open>
    <summary id={id}>Original experience</summary>
    {entry.method !== "manual" && <p className={styles.hint}>{sourceLabels[entry.method]}</p>}
    <div className={styles.originalText} tabIndex={0} role="region" aria-label="Original wording">
      <p dir="auto">{entry.original}</p>
    </div>
  </details>;
}
