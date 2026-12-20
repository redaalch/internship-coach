import { useState } from "react";
import { Dialog, ErrorMessage, Next } from "../ui";
import { fixture, isPosterLine, suggest, type Entry, type Options, type Section, type Suggestion } from "./model";
import common from "../demo.module.css";
import styles from "./builder.module.css";

export default function WritingAssistant({ section, index, entry, revisit, close, apply }: {
  section: Section; index: number; entry: Entry; revisit?: Suggestion; close: () => void;
  apply: (change: Suggestion, text: string) => void;
}) {
  const [request, setRequest] = useState(revisit?.request ?? "");
  const [options, setOptions] = useState<Options | undefined>(revisit?.options);
  const [version, setVersion] = useState<keyof Options>(revisit?.options.detailed === entry.text.trim() ? "shorter" : "detailed");
  const [error, setError] = useState("");
  const poster = isPosterLine(section, entry);
  function change(text: string) {
    setRequest(text);
    setError("");
    setOptions(undefined);
    setVersion("detailed");
  }
  function preview() {
    const result = suggest(section, entry, request);
    if (typeof result === "string") {
      setError(result);
      return;
    }
    setError("");
    const choice = result.detailed === entry.text.trim() ? "shorter" : "detailed";
    setVersion(choice);
    setOptions(result);
    requestAnimationFrame(() => document.getElementById("choice-" + choice)?.focus());
  }
  return <Dialog title={"Ask AI about " + (entry.title || section)} close={close}>
    <div className={styles.assist}>
      <h3>Original line</h3>
      <blockquote dir="auto">{entry.text}</blockquote>
      <form onSubmit={event => {
        event.preventDefault();
        if (options) apply({ original: entry.text, section, index, request, options }, options[version]);
        else preview();
      }}>
        <div className={common.between}>
          <label htmlFor="request">What would you like to change?</label>
          {poster && <button type="button" className={common.link} onClick={() => {
            change(fixture.project.studentRequest);
            document.getElementById("request")?.focus();
          }}>Use example</button>}
        </div>
        <textarea id="request" dir="auto" rows={3} maxLength={1000} value={request}
          placeholder={poster ? "How many posters did you make? Which tool did you use?" : "Can you shorten this description?"}
          onChange={event => change(event.target.value)} />
        <p className={common.hint}>Simulated suggestions. Your request stays in this tab.</p>
        <ErrorMessage message={error} />
        {options && <fieldset className={styles.alternatives}>
          <legend>Choose wording for your CV</legend>
          {(["detailed", "shorter"] as const).map(key => <label key={key}>
            <input id={"choice-" + key} type="radio" name="version" checked={version === key} onChange={() => setVersion(key)} />
            <span><b>{key === "shorter" ? "Shorter" : options[key] === entry.text.trim() ? "Keep original" : "Detailed"}</b><span>{options[key]}</span></span>
          </label>)}
        </fieldset>}
        <Next>{options ? "Apply change" : "Preview suggestions"}</Next>
      </form>
    </div>
  </Dialog>;
}
