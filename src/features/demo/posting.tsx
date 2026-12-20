import { useState } from "react";
import { MAX_POSTING_LENGTH, priorities, type Requirement, type Priority } from "../../lib/postings/posting";
import { exampleUrl, exampleText, type Posting } from "./model";
import { ErrorMessage, Heading, Icon, Next, Note, Original } from "./ui";
import styles from "./demo.module.css";

export type Input = { paste: boolean; url: string; text: string };

export function AddPosting({ input, edit, review, atlas }: {
  input: Input; edit: (input: Input) => void; review: (text: string) => void; atlas: () => void;
}) {
  const [error, setError] = useState("");
  const { paste, text, url } = input;
  function change(patch: Partial<Input>) {
    edit({ ...input, ...patch });
    setError("");
  }
  function submit() {
    if (paste) {
      if (!text.trim() || /^https?:\/\/\S+$/i.test(text.trim())) {
        return setError("Paste the text of the internship posting or use the example.");
      }
      review(text);
    } else {
      if (url.trim() !== exampleUrl) return setError(url.trim()
        ? "Only the example link works in this demo. You can paste the posting text instead."
        : "Enter the example link or choose Paste posting text.");
      review(exampleText);
    }
  }
  return <div className={styles.intake}>
    <div>
      <Heading title="Add an internship posting.">Provide the internship you want to compare with your experience.</Heading>
      <Note>No account needed to start.</Note>
      <button type="button" className={styles.link} onClick={atlas}>Try Auto Mode with Atlas Studio <Icon name="arrow" /></button>
    </div>
    <form className={styles.panel} onSubmit={event => { event.preventDefault(); submit(); }}>
      <h2>{paste ? "Paste posting text" : "Import from a link"}</h2>
      <p>{paste ? "Copy the full description from the employer’s posting." : "Paste the link to the original internship posting."}</p>
      {paste ? <label>Internship posting text
        <textarea rows={8} value={text} maxLength={MAX_POSTING_LENGTH} dir="auto"
          placeholder="Include the role, requirements, eligibility and dates." onChange={e => change({ text: e.target.value })} />
      </label> : <label>Internship posting URL
        <span className={styles.url}><Icon name="link" />
          <input inputMode="url" type="text" autoComplete="off" maxLength={2048} placeholder="https://company.com/careers/internship"
            value={url} onChange={e => change({ url: e.target.value })} />
        </span>
      </label>}
      <p className={styles.hint}>You’ll review the posting before confirming it.</p>
      <div className={styles.between}>
        <button type="button" className={styles.link} onClick={() => change(paste ? { text: exampleText } : { url: exampleUrl })}>
          {paste ? "Use example text" : "Use example link"}
        </button>
        <span className={styles.hint}>{paste ? "Example Studio" : "Demo import only"}</span>
      </div>
      <ErrorMessage message={error} />
      <Next>{paste ? "Review posting" : "Import posting"}</Next>
      <p className={styles.or}>or</p>
      <button type="button" className={styles.secondary} onClick={() => change({ paste: !paste })}>
        {paste ? "Import from a link" : "Paste posting text"}<Icon name="arrow" />
      </button>
      <p className={styles.footnote}>Next, check the posting and confirm the details.</p>
    </form>
  </div>;
}

export function ReviewPosting({ posting, url, edit, confirm }: {
  posting: Posting; url?: string; edit: (posting: Posting) => void; confirm: () => void;
}) {
  const [error, setError] = useState("");
  const { requirements } = posting;
  function change(patch: Partial<Posting>) {
    setError("");
    edit({ ...posting, ...patch });
  }
  function updateRow(index: number, patch: Partial<Requirement>) {
    change({ requirements: requirements.map((req, i) => index === i ? { ...req, ...patch } : req) });
  }
  function submit() {
    if (!posting.role.trim()) return setError("Enter the role title from the posting.");
    if (!requirements.length || requirements.some(r => !r.wording.trim())) {
      return setError("Include at least one requirement and fill in or remove any empty rows.");
    }
    confirm();
  }
  function field(name: "role" | "employer" | "eligibility" | "dates" | "deadline", label: string) {
    return <label>{label}<input value={posting[name]} dir="auto" required={name === "role"}
      onChange={e => change({ [name]: e.target.value })} /></label>;
  }
  return <div className={styles.review}>
    <div>
      <Heading title="Review and confirm posting.">Check the role, requirements and dates against the original posting. Correct anything that’s missing or inaccurate.</Heading>
      <Original title="Original posting">
        {posting.id === "example-studio" && <p className={styles.hint}>Fictional example posting</p>}
        <p className={styles.raw} dir="auto">{posting.original}</p>
        {url && <p className={styles.hint}>{url}</p>}
      </Original>
      <Note>The original text stays unchanged while you review the details.</Note>
    </div>
    <form className={styles.panel} onSubmit={e => { e.preventDefault(); submit(); }}>
      <section>
        <h2>Role details</h2>
        <p>Verify the role and employer against the source.</p>
        <div className={styles.fields}>{field("role", "Role title *")}{field("employer", "Company")}</div>
      </section>
      <section>
        <h2>Requirements</h2>
        <p>Keep the employer’s wording. Check whether each requirement is required, preferred or unclear.</p>
        <div className={styles.reqLabels}><span>Original wording</span><span>Priority</span></div>
        {requirements.map((req, index) => <div key={index} className={styles.req}>
          <textarea rows={1} aria-label={`Original wording ${index + 1}`} required value={req.wording} dir="auto"
            onChange={e => updateRow(index, { wording: e.target.value })} />
          <select aria-label={`Priority ${index + 1}`} value={req.priority}
            onChange={e => updateRow(index, { priority: e.target.value as Priority })}>
            {priorities.map(item => <option key={item}>{item}</option>)}
          </select>
          <button type="button" className={styles.secondary} aria-label={`Remove requirement ${index + 1}`}
            onClick={() => change({ requirements: requirements.filter((_, i) => i !== index) })}><Icon name="remove" /></button>
        </div>)}
        <button type="button" className={styles.link} onClick={() => {
          change({ requirements: [...requirements, { wording: "", priority: "Unclear" }] });
          requestAnimationFrame(() => document.querySelectorAll<HTMLTextAreaElement>("main textarea")[requirements.length]?.focus());
        }}><Icon name="plus" />Add requirement</button>
      </section>
      <section>
        <h2>Eligibility and dates</h2>
        <p>Keep these separate from the technical requirements.</p>
        {field("eligibility", "Eligibility")}
        <div className={styles.fields}>{field("dates", "Internship dates")}{field("deadline", "Application deadline")}</div>
        <p className={styles.hint}>Leave any details the posting doesn’t mention blank.</p>
      </section>
      <ErrorMessage message={error} />
      <div className={styles.bottom}>
        <p className={styles.hint}>Next, add your experience. You can review it before comparing.</p>
        <Next>Confirm posting</Next>
      </div>
    </form>
  </div>;
}
