import { useState } from "react";
import type { Project } from "../model";
import { Dialog, ErrorMessage, Next } from "../ui";
import { contributionError } from "./model";
import common from "../demo.module.css";

export type Destination = "compare" | "cv";

export function ConfirmProject({ initial, destination, confirm, close, existing }: {
  initial: Project; destination: Destination; confirm: (project: Project) => void; close: () => void; existing?: boolean;
}) {
  const [title, setTitle] = useState(initial.title);
  const [text, setText] = useState(initial.text);
  const [error, setError] = useState("");
  return <Dialog title="Confirm your contribution" close={close}>
    <p>Keep only the work you did yourself. You can change the wording before you continue.</p>
    <form onSubmit={event => {
      event.preventDefault();
      const issue = !title.trim() ? "Give your project a title." : contributionError(text);
      if (issue) return setError(issue);
      confirm({ title: title.trim(), text: text.trim() });
    }}>
      <label>Project title<input value={title} maxLength={120} dir="auto" onChange={e => { setError(""); setTitle(e.target.value); }} /></label>
      <label>What did you do yourself?
        <textarea dir="auto" value={text} rows={4} maxLength={1200} onChange={e => { setError(""); setText(e.target.value); }} />
      </label>
      {existing && <p>This adds a project to your current demo CV. You can undo it in the editor.</p>}
      <ErrorMessage message={error} />
      <Next>{destination === "compare" ? "Confirm and compare" : "Add to CV"}</Next>
    </form>
  </Dialog>;
}
