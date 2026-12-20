import { useState } from "react";
import { Clarify, Results } from "../comparison";
import { correct, type Contribution, type Correction, type Project } from "../model";
import { ErrorMessage, Heading, Icon, Next } from "../ui";
import {
  activities, compareProject, designPosting, filmChoices, filmExample, madePoster, story,
  type Choice, type Exploration, type ExploreScreen,
} from "./model";
import { Poster, Thread } from "./poster";
import { ConfirmProject, type Destination } from "./project";
import common from "../demo.module.css";
import styles from "./explore.module.css";

function Activity({ text, edit, next }: { text: string; edit: (value: string) => void; next: () => void }) {
  const [error, setError] = useState("");
  return <div className={styles.split}>
    <div>
      <Heading title={story.prompt}>Think of a class, a club, or a favor for a friend.</Heading>
      <Thread />
    </div>
    <form className={styles.activity} onSubmit={event => {
      event.preventDefault();
      if (!text.trim()) return setError("Describe an activity or use the example to get started.");
      next();
    }}>
      <div className={common.between}>
        <label htmlFor="activity">Your activity</label>
        <button type="button" className={common.link} onClick={() => {
          edit(story.exampleAnswer);
          setError("");
          document.getElementById("activity")?.focus();
        }}>Use example</button>
      </div>
      <textarea id="activity" dir="auto" placeholder={story.exampleAnswer} rows={4} value={text}
        maxLength={1200} onChange={event => { edit(event.target.value); setError(""); }} />
      <ErrorMessage message={error} />
      <div className={styles.actions}><Next>Continue</Next></div>
    </form>
  </div>;
}

function CopyTitle({ title }: { title: string }) {
  const [state, setState] = useState<"copied" | "manual">();
  async function copy() {
    try {
      await navigator.clipboard.writeText(title);
      setState("copied");
    } catch {
      setState("manual");
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>("#role-name")?.select());
    }
  }
  return <>
    <button className={common.link} onClick={copy}><Icon name="copy" />Copy job title</button>
    {state === "copied" && <span role="status">Job title copied.</span>}
    {state === "manual" && <label>Copy this job title<input id="role-name" readOnly value={title} /></label>}
  </>;
}

function Interests({ activity, choose, previous }: { activity: string; choose: (choice: Choice) => void; previous?: Choice }) {
  const film = filmExample(activity);
  const [title, setTitle] = useState(previous && !previous.answer ? previous.title : "");
  const [error, setError] = useState("");
  return <div className={film ? styles.withArt : styles.split}>
    <div>
      <h1 tabIndex={-1}>{story.followUp}</h1>
      <blockquote className={styles.quote} dir="auto">“{activity.trim()}”</blockquote>
      {film ? <div className={styles.options}>
        {filmChoices.map(choice => <button key={choice.title} onClick={() => choose(choice)}>
          {choice.answer} <Icon name="arrow" />
        </button>)}
      </div> : <p>Choose an activity that fits or enter a role you’re curious about. You can change your choice later.</p>}
    </div>
    {film ? <Poster color={false} /> : <div>
      <div className={styles.options}>
        {activities.map(choice => <button key={choice.title} onClick={() => choose(choice)}>
          {choice.answer} <Icon name="arrow" />
        </button>)}
      </div>
      <details className={styles.manual} open={!!previous && !previous.answer}>
        <summary>Choose a different role</summary>
        <form onSubmit={event => {
          event.preventDefault();
          if (!title.trim()) return setError("Enter a job title or choose an activity above.");
          choose({ title: title.trim(), answer: "", why: "Look at the everyday tasks in this role and see which ones you’d enjoy doing again." });
        }}>
          <label>Role to explore<input value={title} maxLength={120} dir="auto" onChange={e => { setTitle(e.target.value); setError(""); }} /></label>
          <ErrorMessage message={error} />
          <div className={styles.actions}><Next>Explore this role</Next></div>
        </form>
      </details>
    </div>}
  </div>;
}

function Role({ activity, choice, change, transfer }: {
  activity: string; choice: Choice; change: () => void; transfer: (to: Destination) => void;
}) {
  const film = filmExample(activity);
  const design = choice.title === designPosting.role && film;
  return <div className={film ? styles.withArt : styles.split}>
    <section className={design ? styles.design : undefined}>
      <div>
        <p className={styles.eyebrow}>A role to explore</p>
        <Heading title={choice.title}>{choice.why}</Heading>
        <div className={styles.tools}>
          <CopyTitle title={choice.title} />
          <button className={common.link} onClick={change}><Icon name="edit" />Change answer</button>
        </div>
      </div>
      {design ? <section className={styles.posting}>
        <div>
          <h2>Example posting</h2>
          <p><strong>{designPosting.role}</strong> · {designPosting.employer}</p>
          <p>{designPosting.requirements[0].wording}</p>
          <h3>What to send</h3>
          <p>{designPosting.requirements[1].wording}</p>
        </div>
        <div>
          <h3>Why your poster could count</h3>
          <p>The example uses bold lettering to draw attention to movie night and make the time easy to find.</p>
        </div>
      </section> : <section className={styles.posting}>
        <h2>{choice.potentialSample ? "A possible work sample" : "What to look for"}</h2>
        <p dir="auto">{choice.potentialSample || "Find one task you could show with an example from your activity."}</p>
        <p>Only include work you did yourself in your CV.</p>
      </section>}
      <div className={styles.actions}>
        {design && <button className={common.primary} onClick={() => transfer("compare")}>Compare this example <Icon name="arrow" /></button>}
        <button className={design ? common.secondary : common.primary} onClick={() => transfer("cv")}>Use this project in my CV</button>
      </div>
    </section>
    {film ? <Poster color={design} /> : <aside className={styles.reminder}>
      <h2>Where you started</h2><blockquote className={styles.quote} dir="auto">“{activity}”</blockquote>
      {choice.answer && <p>You chose “{choice.answer}”.</p>}
    </aside>}
  </div>;
}

export type ExploreState = Exploration & {
  selected?: number; correction?: Contribution; undo?: Correction[];
};
type Props = {
  screen: ExploreScreen;
  state: ExploreState;
  setState: (state: ExploreState) => void;
  existingCV: boolean;
  addProject: (project: Project, sample: boolean) => void;
  go: (to: ExploreScreen | "home", replace?: boolean) => void;
  back: (to: ExploreScreen | "home") => void;
};
export default function Explore({ screen, state, setState, existingCV, addProject, go, back }: Props) {
  const [destination, transfer] = useState<Destination>();
  const { activity, choice, confirmed, comparison, selected = 0 } = state;
  const previous: Record<ExploreScreen, [ExploreScreen | "home", string]> = {
    activity: ["home", "Home"], interests: ["activity", "Your activity"], role: ["interests", "Your answer"],
    "project-comparison": ["role", "Role to explore"], "project-clarify": ["project-comparison", "Comparison"],
  };
  const [target, label] = previous[screen];
  const project = confirmed ?? { title: filmExample(activity) ? "Film club posters" : madePoster(activity) ? "Poster design" : "My project", text: activity.trim() };
  const lastChange = comparison?.corrections.at(-1)?.entry;
  const proposal = screen === "project-comparison" && lastChange?.kind === "own"
    ? { title: lastChange.project || project.title, text: lastChange.text } : project;
  function confirm(next: Project) {
    const same = next.title === confirmed?.title && next.text === confirmed.text;
    const updated = same ? state : { activity, choice, confirmed: next };
    if (destination === "compare") {
      setState({ ...updated, comparison: updated.comparison ?? compareProject(activity, next) });
      go("project-comparison");
    } else {
      // A CV edit should not replace the confirmed evidence behind an existing comparison.
      if (!comparison) setState(updated);
      addProject(next, activity.trim() === story.exampleAnswer && madePoster(next.text));
    }
  }
  function correctRows(corrections: Correction[], undo?: Correction[]) {
    if (comparison) setState({ ...state, correction: undefined, undo, comparison: { ...comparison, corrections } });
  }
  return <div className={styles.explore}>
    <div className={styles.back}><button onClick={() => back(target)}><Icon name="back" />{label}</button></div>
    {screen === "activity" && <Activity text={activity} edit={text => setState({ activity: text })} next={() => go("interests")} />}
    {screen === "interests" && <Interests activity={activity} previous={choice} choose={value => {
      setState({ ...state, choice: value });
      go("role");
    }} />}
    {screen === "role" && choice && <Role activity={activity} choice={choice} change={() => back("interests")} transfer={transfer} />}
    {screen === "project-comparison" && comparison && <Results data={comparison} clarify={index => {
      setState({ ...state, selected: index, correction: selected === index ? state.correction : undefined });
      go("project-clarify");
    }} undo={state.undo && (() => correctRows(state.undo!))} nextLabel="Use this project in my CV" decide={() => transfer("cv")} />}
    {screen === "project-clarify" && comparison && <Clarify data={comparison} index={selected}
      draft={state.correction} edit={correction => setState({ ...state, correction })}
      cancel={() => { setState({ ...state, correction: undefined }); back("project-comparison"); }}
      apply={change => {
        correctRows(correct(comparison.corrections, change), comparison.corrections);
        back("project-comparison");
      }} />}
    {destination && <ConfirmProject initial={proposal} destination={destination} existing={destination === "cv" && existingCV}
      confirm={confirm} close={() => transfer(undefined)} />}
  </div>;
}
