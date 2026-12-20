"use client";

import { inBrowser, readPdf } from "../../lib/cv/pdf-reader";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  cvOcrErrors, MAX_CV_PDF_BYTES, MAX_CV_PDF_PAGES, MAX_EXPERIENCE_LENGTH,
} from "../../lib/cv/experience.ts";
import {
  emptyExperience, preparationExperienceKey, preparationInputKey, preparationPostingKey, readExperienceSession,
  readPostingSession, readPreparationInputs, writeSession, type ExperienceSession, type PostingDraft, type PreparationInputs,
} from "../../lib/guest-session.ts";
import { MAX_POSTING_LENGTH, MAX_POSTING_URL_LENGTH, reviewPosting, samePostingSource, type PostingSource } from "../../lib/postings/posting.ts";
import { prepareExperience } from "../../lib/cv/prepare-cv.ts";
import { Icon } from "../../components/icon";
import FlowNavigation from "../../components/flow-navigation";
import PreparedResult from "./prepared-result";
import layout from "../../styles/results.module.css";
import styles from "./prepare.module.css";

const resultUrl = "/prepare?step=result";
const emptyInputs: PreparationInputs = {
  postingMethod: "paste", experienceMethod: "manual", url: "", postingText: "", activity: "", cvText: "",
};
const example: PreparationInputs = {
  ...emptyInputs,
  postingText: `# API Quality Intern

Employer: Atlas Studio

## Required qualifications

- Test API endpoints and document failures.
- Deploy a service to AWS.

## Preferred qualifications

- Docker experience.`,
  activity: "My teammate built the API. I tested six endpoints and documented the failures. I plan to deploy it to AWS.",
};
const methods = [
  ["manual", "Describe an activity"], ["paste", "Paste CV text"], ["pdf", "Upload a PDF"],
] as const;
type InputErrors = { posting?: string; experience?: string };

function existingExperience() {
  const prepared = readExperienceSession(preparationExperienceKey);
  return prepared.confirmed.length ? prepared : readExperienceSession();
}

async function inputResponse(response: Response, fallback: string) {
  const data = await response.json();
  if (!response.ok || typeof data.text !== "string" || !data.text.trim()) throw new Error(
    typeof data?.error === "string" ? data.error : fallback,
  );
  return data as { text: string; url?: string };
}

export default function PrepareFlow() {
  const [inputs, setInputs] = useState(emptyInputs);
  const [existing, setExisting] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File>();
  const [errors, setErrors] = useState<InputErrors>({});
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<{ posting: PostingDraft; experience: ExperienceSession }>();
  const [showResult, setShowResult] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const sourceCache = useRef<{ key: string; source: PostingSource } | null>(null);
  const experienceCache = useRef<{ key: string | File; session: ExperienceSession } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const notices = useRef<HTMLDivElement>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function restore() {
      const available = Boolean(existingExperience().confirmed.length);
      const restored = readPreparationInputs() ?? { ...emptyInputs, experienceMethod: available ? "confirmed" : "manual" };
      setInputs(!available && restored.experienceMethod === "confirmed" ? { ...restored, experienceMethod: "manual" } : restored);
      setExisting(available);
      const posting = readPostingSession(preparationPostingKey).draft;
      const experience = readExperienceSession(preparationExperienceKey);
      const savedResult = posting?.confirmed && experience.confirmed.length ? { posting, experience } : undefined;
      setResult(savedResult);
      setShowResult(Boolean(savedResult && new URLSearchParams(location.search).get("step") === "result"));
      setReady(true);
    }
    restore();
    function restoreNavigation() {
      pending.current?.abort();
      pending.current = null;
      setBusy(false);
      restore();
    }
    function restoreCachedPage(event: PageTransitionEvent) {
      if (event.persisted) restoreNavigation();
    }
    window.addEventListener("popstate", restoreNavigation);
    window.addEventListener("pageshow", restoreCachedPage);
    return () => {
      pending.current?.abort();
      pending.current = null;
      window.removeEventListener("popstate", restoreNavigation);
      window.removeEventListener("pageshow", restoreCachedPage);
    };
  }, []);

  useEffect(() => { if (ready) heading.current?.focus(); }, [ready, showResult]);
  useEffect(() => { if (errors.posting || errors.experience) notices.current?.focus(); }, [errors]);

  function update(next: Partial<PreparationInputs>, field: keyof InputErrors) {
    const values = { ...inputs, ...next };
    setInputs(values);
    writeSession(preparationInputKey, values);
    setErrors(previous => ({ ...previous, [field]: undefined }));
  }

  function go(results: boolean) {
    window.history.pushState(null, "", results ? resultUrl : "/prepare");
    setShowResult(results);
    window.scrollTo(0, 0);
  }

  async function readSource(signal: AbortSignal) {
    const key = inputs.postingMethod === "link" ? "link:" + inputs.url.trim() : "text:" + inputs.postingText;
    if (sourceCache.current?.key === key) return sourceCache.current.source;
    let source: PostingSource = { text: inputs.postingText };
    if (inputs.postingMethod === "link") {
      const response = await fetch("/api/posting-import", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: inputs.url.trim() }), signal: AbortSignal.any([signal, AbortSignal.timeout(36_000)]),
      });
      const data = await inputResponse(response, "We couldn’t open that posting. Retry the link or paste the text.");
      source = { text: data.text, url: data.url };
    }
    if (!signal.aborted) sourceCache.current = { key, source };
    return source;
  }

  async function readExperience(signal: AbortSignal): Promise<ExperienceSession> {
    const method = inputs.experienceMethod;
    if (method === "confirmed") {
      const { confirmed, cvDetails } = existingExperience();
      if (!confirmed.length) throw new Error("Add experience to continue.");
      return { ...emptyExperience, entries: confirmed, confirmed, cvDetails };
    }
    const raw = method === "manual" ? inputs.activity : inputs.cvText;
    const key = method === "pdf" ? file : method + ":" + raw;
    if (!key) throw new Error(cvOcrErrors.choosePdf);
    const previous = readExperienceSession(preparationExperienceKey);
    const cached = experienceCache.current?.key === key ? experienceCache.current.session : undefined;
    const original = cached?.confirmed[0]?.original ?? (method === "pdf" ? undefined : raw.trim());
    if (original && previous.confirmed.length === 1 && previous.confirmed[0].method === method
      && previous.confirmed[0].original === original) {
      return { ...previous, entries: previous.confirmed, hasChanges: false };
    }
    if (cached) return cached;
    let text = raw;
    if (method === "pdf") {
      const response = await readPdf(file!, AbortSignal.any([signal, AbortSignal.timeout(46_000)]));
      text = (await inputResponse(response, cvOcrErrors.unreadable)).text;
    }
    const confirmed = prepareExperience(method, text);
    if (!confirmed.length) throw new Error("Add a few words about an activity or paste CV text.");
    const session = { ...emptyExperience, method, entries: confirmed, confirmed };
    if (!signal.aborted) experienceCache.current = { key, session };
    return session;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const issues: InputErrors = {};
    if (inputs.postingMethod === "paste" && !inputs.postingText.trim()) issues.posting = "Paste the internship posting.";
    if (inputs.postingMethod === "link") {
      try {
        if (!["https:", "http:"].includes(new URL(inputs.url.trim()).protocol)) throw new Error();
      } catch {
        issues.posting = "Enter a public posting link starting with https:// or http://.";
      }
    }
    if (inputs.experienceMethod === "manual" && !inputs.activity.trim()) issues.experience = "Describe one activity or project.";
    if (inputs.experienceMethod === "paste" && !inputs.cvText.trim()) issues.experience = "Paste your CV text.";
    if (inputs.experienceMethod === "pdf") {
      if (!file || !file.size || !(file.type === "application/pdf" || /\.pdf$/iu.test(file.name))) issues.experience = cvOcrErrors.choosePdf;
      else if (file.size > MAX_CV_PDF_BYTES) issues.experience = cvOcrErrors.tooLarge;
    }
    setErrors(issues);
    if (issues.posting || issues.experience) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setNotice("");
    const [source, experience] = await Promise.allSettled([readSource(request.signal), readExperience(request.signal)]);
    if (pending.current !== request) return;
    pending.current = null;
    setBusy(false);
    if (source.status === "rejected" || experience.status === "rejected") {
      const message = (reason: unknown, fallback: string) =>
        reason instanceof Error && !["AbortError", "TimeoutError", "TypeError", "SyntaxError"].includes(reason.name) ? reason.message : fallback;
      setErrors({
        ...(source.status === "rejected" ? { posting: message(source.reason, "We couldn’t read that posting. Retry the link or paste the text.") } : {}),
        ...(experience.status === "rejected" ? { experience: message(experience.reason, "We couldn’t read that CV. Retry the file, paste text, or describe an activity.") } : {}),
      });
      return;
    }
    const previous = readPostingSession(preparationPostingKey).draft;
    const matches = samePostingSource(previous?.source, source.value);
    const review = matches && previous?.confirmed ? previous.confirmed : reviewPosting(source.value.text);
    const posting: PostingDraft = { source: source.value, review, confirmed: review, decision: matches ? previous?.decision : undefined };
    const postingStored = writeSession(preparationPostingKey, {
      useAI: false, method: inputs.postingMethod, url: inputs.url, text: inputs.postingText, draft: posting,
    });
    const experienceStored = writeSession(preparationExperienceKey, experience.value);
    if (!postingStored || !experienceStored) setNotice("Keep this tab open to continue. The browser could not save this draft for refresh.");
    setExisting(true);
    setResult({ posting, experience: experience.value });
    go(true);
  }

  if (showResult && result) return <PreparedResult posting={result.posting} experience={result.experience} notice={notice}
    heading={heading} onChangeInputs={() => go(false)} onExperience={experience => setResult({ ...result, experience })} />;

  const isExample = inputs.postingText === example.postingText && inputs.activity === example.activity;
  const canTryExample = !existing && !file && !inputs.url && !inputs.cvText && inputs.postingMethod === "paste"
    && inputs.experienceMethod === "manual" && (isExample || (!inputs.postingText && !inputs.activity));

  return <div className={layout.workspace + " " + styles.intake}>
    <FlowNavigation>
      <Link className="back-link" href="/"><Icon name="back" />Back to choices</Link>
    </FlowNavigation>
    <div className="entry-split">
      <header>
        <span className="flow-label">CV preparation</span>
        <h1 tabIndex={-1} ref={heading}>Prepare my CV for this internship</h1>
        <p>See which requirements your experience supports and what’s missing. Edit your draft, then print it or save it as a PDF.</p>
        <p className="flow-note"><Icon name="info" />No account needed to start.</p>
        {canTryExample && <button className={"text-action " + styles.example} type="button" disabled={!ready || busy}
          onClick={() => {
            update(isExample ? emptyInputs : example, "posting");
            setErrors({});
          }}>{isExample ? "Clear fictional example" : "Use a fictional example"}<Icon name={isExample ? "remove" : "arrow"} /></button>}
      </header>
      <form className="flow-panel" onSubmit={submit} noValidate>
        <section className={styles.inputPanel} aria-labelledby="prepare-posting">
          <h2 id="prepare-posting">Internship posting</h2>
          <div className="method-picker" role="group" aria-label="Posting source">
            <button type="button" aria-pressed={inputs.postingMethod === "link"} disabled={busy} onClick={() => update({ postingMethod: "link" }, "posting")}><Icon name="link" />Public link</button>
            <button type="button" aria-pressed={inputs.postingMethod === "paste"} disabled={busy} onClick={() => update({ postingMethod: "paste" }, "posting")}><Icon name="file" />Paste text</button>
          </div>
          {inputs.postingMethod === "link" ?
            <label className={styles.field}>Posting link
              <input type="url" inputMode="url" placeholder="https://company.com/careers/internship" value={inputs.url} maxLength={MAX_POSTING_URL_LENGTH}
                aria-invalid={Boolean(errors.posting)} aria-describedby={errors.posting ? "prepare-posting-error" : undefined}
                disabled={busy} onChange={event => update({ url: event.target.value }, "posting")} />
            </label> :
            <div className={styles.field}>
              <label htmlFor="prepare-posting-text">Posting text</label>
              <textarea id="prepare-posting-text" rows={4} placeholder="Paste the job description, requirements and dates." value={inputs.postingText} maxLength={MAX_POSTING_LENGTH} dir="auto" disabled={busy}
                aria-invalid={Boolean(errors.posting)} aria-describedby={errors.posting ? "prepare-posting-error" : undefined}
                onChange={event => update({ postingText: event.target.value }, "posting")} />
            </div>}
          {errors.posting && <p id="prepare-posting-error" className={styles.error}>{errors.posting}</p>}
        </section>
        <section className={styles.inputPanel} aria-labelledby="prepare-experience">
          <h2 id="prepare-experience">Your experience</h2>
          <div className={"method-picker " + styles.experienceMethods} role="group" aria-label="Experience source">
            {existing && <button type="button" aria-pressed={inputs.experienceMethod === "confirmed"} disabled={busy}
              onClick={() => update({ experienceMethod: "confirmed" }, "experience")}>Use confirmed experience</button>}
            {methods.map(([method, label]) => <button key={method} type="button" aria-pressed={inputs.experienceMethod === method}
              disabled={busy} onClick={() => update({ experienceMethod: method }, "experience")}>{label}</button>)}
          </div>
          {inputs.experienceMethod === "confirmed" ? <p className={layout.note}>We’ll use the experience you confirmed in this tab.</p> :
            inputs.experienceMethod === "pdf" ? <div className={styles.field}>
              <p id="prepare-file-label">CV file</p>
              <input type="file" ref={pdfInput} aria-labelledby="prepare-file-label" accept=".pdf,application/pdf" hidden disabled={busy}
                onChange={event => { setFile(event.target.files?.[0]); setErrors(current => ({ ...current, experience: undefined })); }} />
              <div className={styles.filePicker}>
                <button className={styles.secondary} type="button" disabled={busy} onClick={() => pdfInput.current?.click()}
                  aria-describedby={["prepare-file-status", "prepare-pdf-limit", "prepare-pdf-privacy",
                    errors.experience && "prepare-experience-error"].filter(Boolean).join(" ")}>
                  {file ? "Change PDF" : "Choose PDF"}
                </button>
                <span id="prepare-file-status" className={layout.note} role="status" dir="auto">{file?.name ?? "No PDF selected"}</span>
              </div>
              <span id="prepare-pdf-limit" className={layout.note}>Up to {MAX_CV_PDF_PAGES} pages and 5 MB.</span>
              <span id="prepare-pdf-privacy" className={layout.note}>{inBrowser ? "Your browser reads the PDF on this device. Check the extracted text before using it." : "The server reads the PDF and deletes the temporary files when reading ends."}</span>
            </div> :
            <div className={styles.field}>
              <label htmlFor="prepare-experience-text">{inputs.experienceMethod === "manual" ? "What did you do?" : "CV text"}</label>
              <textarea id="prepare-experience-text" rows={4}
                placeholder={inputs.experienceMethod === "manual" ? "Describe your part in a project, class, club activity or job." : "Paste the sections of your CV you want to use."}
                value={inputs.experienceMethod === "manual" ? inputs.activity : inputs.cvText} maxLength={MAX_EXPERIENCE_LENGTH}
                dir="auto" disabled={busy} aria-invalid={Boolean(errors.experience)}
                aria-describedby={errors.experience ? "prepare-experience-error" : undefined}
                onChange={event => update(inputs.experienceMethod === "manual" ? { activity: event.target.value } : { cvText: event.target.value }, "experience")} />
            </div>}
          {errors.experience && <p id="prepare-experience-error" className={styles.error}>{errors.experience}</p>}
        </section>
        <div className={styles.submit}>
          {(errors.posting || errors.experience) && <div role="alert" ref={notices} tabIndex={-1} className={styles.errorSummary}>
            Check {errors.posting && errors.experience ? "both inputs" : errors.posting ? "the posting" : "your experience"} and try again.
          </div>}
          {busy && <p role="status">Reading the posting and your experience…</p>}
          <div className={layout.actions}>
            <button type="submit" className={styles.primary} disabled={!ready || busy}>{busy ? "Preparing draft…" : "Prepare CV draft"}{!busy && <Icon name="arrow" />}</button>
            {busy && <button type="button" className={layout.text} onClick={() => {
              pending.current?.abort();
              pending.current = null;
              setBusy(false);
            }}>Cancel preparation</button>}
            {!busy && result && <button type="button" className={layout.text} onClick={() => go(true)}>Open previous draft</button>}
          </div>
        </div>
      </form>
    </div>
  </div>;
}
