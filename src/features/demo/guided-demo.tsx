"use client";

import { useEffect, useRef, useState } from "react";
import {
  blankDecision, correct, demoKey, encodeSample, exampleText, project, readPosting, restoreSample, suggestEntries,
  type Contribution, type Correction, type Posting, type Snapshot,
} from "./model";
import { AddPosting, ReviewPosting, type Input } from "./posting";
import { blankProject, Contributions, Experience, type Method } from "./experience";
import { Clarify, Results } from "./comparison";
import { Decide, Save, type Location } from "./decision";
import { Action, Dialog, Icon } from "./ui";
import {
  atlas, encodeSubmissions, initialDraft, restoreSubmissions, sampleCV, submissionKey, submissionPreset,
  type AutoScreen, type AutoSession, type Submission,
} from "./auto/application";
import Mode from "./auto/mode";
import AutoWorkspace, { ApplicationFrame } from "./auto/workspace";
import Explore, { type ExploreState } from "./explore/flow";
import { isExplore, restoreExplore, type ExploreScreen } from "./explore/model";
import Builder from "./cv/builder";
import { newCV, transferProject, type BuilderState } from "./cv/model";
import Coach from "./coaching/coach";
import {
  blank, coachingKey, encodeProgress, isCoaching, restoreProgress, restoreScreen, sampleAtlas,
  type CoachScreen, type Progress, type Stage, type Track,
} from "./coaching/model";
import styles from "./demo.module.css";

const screens = ["home", "posting", "review", "experience", "contributions", "comparison", "clarify", "decision", "save", "saved"] as const;
type GuidedScreen = typeof screens[number];
type Screen = GuidedScreen | "mode" | AutoScreen | CoachScreen | ExploreScreen | "project-cv";
function isGuided(screen: Screen): screen is GuidedScreen {
  return screens.some(item => item === screen);
}
const previous: Partial<Record<Screen, [Screen, string]>> = {
  posting: ["home", "home"], review: ["mode", "modes"], experience: ["review", "posting review"],
  contributions: ["experience", "experience"], comparison: ["contributions", "contributions"],
  clarify: ["comparison", "comparison"], decision: ["comparison", "comparison"], save: ["decision", "your decision"],
  saved: ["home", "home"],
};
type DialogName = "samples" | "reset" | "coaching";
type Saved = { data: Snapshot; location: Location };
const initialInput: Input = { paste: false, url: "", text: "" };
function initialData(): Snapshot {
  return {
    posting: { id: "", original: "", role: "", employer: "", dates: "", deadline: "", eligibility: "", requirements: [] },
    projects: [blankProject], entries: [], corrections: [], decision: blankDecision,
  };
}

export default function GuidedDemo() {
  const [screen, setScreen] = useState<Screen>("home");
  const [dialog, setDialog] = useState<DialogName>();
  const [input, setInput] = useState(initialInput);
  const [method, setMethod] = useState<Method>("choose");
  const [data, setData] = useState(initialData);
  const [confirmed, setConfirmed] = useState(false);
  const [selected, setSelected] = useState(0);
  const [draft, setDraft] = useState<Contribution>();
  const [undo, setUndo] = useState<Correction[]>();
  const [saved, setSaved] = useState<Saved>();
  const [notice, setNotice] = useState("");
  const [last, setLast] = useState<GuidedScreen>("posting");
  const [resume, setResume] = useState<GuidedScreen>("review");
  const [auto, setAuto] = useState<AutoSession>({ draft: initialDraft });
  const [autoPosting, setAutoPosting] = useState<Posting>();
  const editingRequirement = auto.edit && autoPosting?.requirements[auto.edit.index].wording;
  const [copies, setCopies] = useState<Submission[]>([]);
  const [archiveId, setArchiveId] = useState("");
  const copy = copies.find(item => item.posting.id === archiveId);
  const locked = copies.find(item => item.posting.id === data.posting.id);
  const submittedAtlas = copies.find(item => item.posting.id === atlas.id);
  const base = submittedAtlas ?? (autoPosting?.id === atlas.id ? { posting: autoPosting, draft: auto.draft } : sampleAtlas);
  const [progress, setProgress] = useState<Progress>(blank);
  const [exploration, setExploration] = useState<ExploreState>({ activity: "" });
  const [cv, setCV] = useState<BuilderState>();
  const [cvOrigin, setCVOrigin] = useState<"home" | "role" | "project-comparison">("home");
  const [stored, setStored] = useState(true);
  const [origin, setOrigin] = useState<Screen>("home");
  const track: Track = screen.startsWith("excel-") ? "excel" : "software";
  const stage = screen.split("-")[1] as Stage;
  const session = progress[track];
  const focusRow = useRef<number | null>(null);
  const previousScreen = useRef(screen);
  const postingNumber = useRef(0);
  const back = previous[screen];
  const step = isGuided(screen) ? Math.min(4, Math.ceil(screens.indexOf(screen) / 2)) : 0;

  // Browser history carries only screen names. A previous entry cannot bypass
  // confirmation after a change, reset or reload.
  useEffect(() => {
    try {
      const sample = restoreSample(localStorage.getItem(demoKey) ?? "");
      if (sample) setSaved({ data: sample, location: "device" });
      setCopies(restoreSubmissions(localStorage.getItem(submissionKey)));
      setProgress(restoreProgress(localStorage.getItem(coachingKey)));
    } catch { setStored(false); }
    // Keep the router's initial entry intact so Back doesn't reload the page
    // and discard in-memory edits made on the first screen after Home.
    window.history.replaceState({ ...window.history.state, demo: "home", from: undefined }, "", "/demo");
  }, []);
  useEffect(() => {
    function restore() {
      if (window.location.pathname !== "/demo") return;
      const to = window.history.state?.demo as Screen;
      let target: Screen = "home";
      if (to === "saved" && saved) target = to;
      else if (to === "project-cv") target = cv ? to : "home";
      else if (isExplore(to)) target = restoreExplore(to, exploration);
      else if (isCoaching(to)) target = restoreScreen(to, progress, base.draft.testingGap);
      else if (to === "submitted" && copy) target = to;
      else if (to === "mode" && data.posting.id) target = to;
      else if (isGuided(to) && screens.indexOf(to) <= screens.indexOf(last)
        && (to !== "clarify" || selected < data.posting.requirements.length)) target = to;
      else if (autoPosting && ["application", "edit", "preview", "finish"].includes(to)) {
        if (locked) { setArchiveId(locked.posting.id); target = "submitted"; }
        else if ((to === "edit" && !auto.edit) || (to === "preview" && !auto.preview)) target = "application";
        else target = to;
      }
      if (screen === "clarify" && target === "comparison") focusRow.current = selected;
      if (screen === "project-clarify" && target === "project-comparison") focusRow.current = exploration.selected ?? 0;
      setDialog(undefined);
      setScreen(target);
      if (target !== to) window.history.replaceState({ demo: target }, "", target === "home" ? "/demo" : `/demo?step=${target}`);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [last, saved, data.posting, selected, screen, copy, locked, autoPosting, auto, progress, base.draft.testingGap, exploration, cv]);

  useEffect(() => {
    const row = (screen === "comparison" || screen === "project-comparison") && focusRow.current !== null
      && document.getElementById(`result-${focusRow.current}`);
    const heading = document.querySelector("main h1");
    if (row) {
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "center" });
      focusRow.current = null;
    } else {
      window.scrollTo(0, 0);
      if (screen !== previousScreen.current && heading instanceof HTMLElement) heading.focus({ preventScroll: true });
    }
    previousScreen.current = screen;
    document.title = `${heading?.textContent ?? "Demo"} | Internship Coach demo`;
  }, [screen]);

  function go(to: Screen, replace = false) {
    setDialog(undefined);
    setScreen(to);
    if (isGuided(to) && to !== "saved" && screens.indexOf(to) > screens.indexOf(last)) setLast(to);
    if (screen === to && !replace) return;
    const path = to === "home" ? "/demo" : `/demo?step=${to}`;
    if (replace) window.history.replaceState({ demo: to }, "", path);
    else window.history.pushState({ demo: to, from: screen }, "", path);
  }
  function returnTo(to: Screen) {
    if (screen === "clarify") focusRow.current = selected;
    if (screen === "project-clarify") focusRow.current = exploration.selected ?? 0;
    if (window.history.state?.from === to) window.history.back();
    else go(to, true);
  }
  function reset() {
    setNotice("");
    try {
      localStorage.removeItem(demoKey);
      localStorage.removeItem(submissionKey);
      localStorage.removeItem(coachingKey);
    }
    catch { setNotice("This tab was reset. Browser storage was unavailable."); }
    setSaved(undefined);
    setProgress(blank);
    setExploration({ activity: "" });
    setCV(undefined);
    setCVOrigin("home");
    setOrigin("home");
    setCopies([]);
    setArchiveId("");
    setAutoPosting(undefined);
    setAuto({ draft: initialDraft });
    setResume("review");
    setData(initialData());
    setConfirmed(false);
    setMethod("choose");
    setInput(initialInput);
    setDraft(undefined);
    setUndo(undefined);
    setSelected(0);
    setLast("posting");
    go("home", true);
    if (screen === "home") requestAnimationFrame(() => document.querySelector<HTMLElement>("main h1")?.focus());
  }
  function saveCoaching(next: Progress) {
    setProgress(next);
    try {
      localStorage.setItem(coachingKey, encodeProgress(next));
      setStored(true);
    } catch { setStored(false); }
  }
  function coach(story: Track, page: Stage) {
    if (!isCoaching(screen)) setOrigin(screen);
    go(`${story}-${page}`);
  }
  function save() {
    const encoded = encodeSample(data);
    let location: Location = "memory";
    if (encoded) {
      try {
        localStorage.setItem(demoKey, encoded);
        location = "device";
      } catch { location = "blocked"; }
    }
    setSaved({ data, location });
  }
  function review(text: string, withProject?: boolean) {
    setOrigin("home");
    if (data.posting.original !== text || withProject !== undefined) {
      const posting = text === atlas.original ? atlas
        : readPosting(text, text === exampleText ? "example-studio" : `draft-${++postingNumber.current}`);
      const software = posting.id === atlas.id;
      setData({ ...initialData(), posting, projects: [software ? sampleCV : withProject ? project : blankProject] });
      setMethod(software ? "cv" : withProject ? "write" : "choose");
      setAutoPosting(undefined);
      setAuto({ draft: initialDraft });
      setUndo(undefined);
      setConfirmed(false);
      setSelected(0);
      setDraft(undefined);
      setLast("posting");
    }
    setResume("review");
    go("mode");
  }
  function loadAtlas() {
    setInput({ ...initialInput, paste: true, text: atlas.original });
    review(atlas.original, true);
  }
  function openCopy(id: string) {
    setArchiveId(id);
    go("submitted");
  }
  function startAuto(posting: Posting) {
    if (locked) return openCopy(locked.posting.id);
    if (auto.edit) {
      const index = posting.requirements.findIndex(row => row.wording === editingRequirement);
      // Mode asks before dropping a pending edit for a removed requirement.
      setAuto({ draft: auto.draft, undo: auto.undo, edit: index < 0 ? undefined : { ...auto.edit, index } });
    }
    setAutoPosting(posting);
    if (data.posting.role !== posting.role || !data.posting.requirements.some(r => r.wording.trim())) {
      setData({ ...data, posting });
    }
    go("application");
  }
  function submit() {
    if (!autoPosting || locked) return;
    const snapshot: Submission = { posting: autoPosting, draft: auto.draft, stored: false };
    const next = [...copies, snapshot];
    if (submissionPreset(snapshot)) {
      try {
        localStorage.setItem(submissionKey, encodeSubmissions(next));
        snapshot.stored = true;
      } catch { /* The read-only copy is still available in memory. */ }
    }
    setCopies(next);
    setAuto({ draft: auto.draft });
    setArchiveId(autoPosting.id);
    if (origin === "application" || origin === "finish") setOrigin("submitted");
    go("submitted", true);
  }
  function sample(withProject: boolean) {
    setInput({ ...initialInput, paste: true, text: exampleText });
    review(exampleText, withProject);
  }
  function reviewExperience() {
    if (!data.entries.length) setData({ ...data, entries: suggestEntries(data.projects) });
    go("contributions");
  }
  function updateCorrections(corrections: Correction[]) {
    setData({ ...data, corrections });
    setDraft(undefined);
    setLast("comparison");
  }
  const savedView = screen === "saved" && saved;
  const application = screen === "submitted" ? copy : autoPosting && { posting: autoPosting, draft: auto.draft };
  return <div className={styles.demo} data-screen={screen} data-auto={!isGuided(screen)}>
    <header>
      <div className={styles.bar}>
        <button className="brand" onClick={() => go("home")}><span className="brand-mark" aria-hidden="true" />Internship Coach</button>
        <nav aria-label="Demo">
          <span>Demo · Sample data</span>
          {screen === "home" && <button onClick={() => setDialog("coaching")}>Coaching</button>}
          {isCoaching(screen) && stage !== "patterns" && ["application", "submitted", "finish", "comparison"].includes(origin) &&
            <button onClick={() => go(origin)}>{origin === "comparison" ? "Comparison" : "Application"}</button>}
          {isGuided(screen) && !["home", "posting", "saved"].includes(screen) &&
            <button onClick={() => { setResume(screen); go("mode"); }}>Switch mode</button>}
          <button onClick={() => setDialog("samples")}>Samples</button>
          <button onClick={() => setDialog("reset")}>Reset</button>
        </nav>
      </div>
    </header>
    <main id="main" tabIndex={-1}>
      {back && <div className={styles.progress}>
        <button onClick={() => returnTo(back[0])}><Icon name="back" />Back to {back[1]}</button>
        <div>Step {step} of 4 <span aria-hidden="true">{[1, 2, 3, 4].map(i => <i key={i} data-done={step >= i} />)}</span></div>
      </div>}
      {screen === "home" && <div className={styles.home}>
        <div>
          <h1 tabIndex={-1}>Where would you like to start?</h1>
          <p>No account needed to start.</p>
          {saved && <button className={styles.link} onClick={() => go("saved")}>Open saved comparison <Icon name="arrow" /></button>}
          {notice && <p role="status">{notice}</p>}
        </div>
        <nav aria-label="Choose a task">
          <Action title="Compare an internship" hint="Bring a posting. Check whether the work and dates fit your plans." onClick={() => go("posting")} />
          <Action title="Create a CV" hint="Build a CV from coursework, projects, club activities or paid work." onClick={() => {
            setCV(cv ?? newCV());
            setCVOrigin("home");
            go("project-cv");
          }} />
          <button className={styles.quiet} onClick={() => go("activity")}>I’m not sure where to start <Icon name="arrow" /></button>
        </nav>
      </div>}
      {screen === "posting" && <AddPosting input={input} atlas={loadAtlas} edit={next => {
        setInput(next);
        setLast("posting");
      }} review={review} />}
      {screen === "mode" && <ApplicationFrame posting={data.posting}>
        <button className={styles.modeBack} onClick={() => returnTo("posting")}><Icon name="back" />Back to posting</button>
        <Mode posting={data.posting} locked={!!locked} resume={!!autoPosting} auto={startAuto}
          editingRequirement={editingRequirement} resumeEdit={() => go("edit")}
          guided={posting => {
            if (posting !== data.posting) setData({ ...data, posting });
            go(screens.indexOf(resume) <= screens.indexOf(last) ? resume : "review");
          }} />
      </ApplicationFrame>}
      {isCoaching(screen) && <Coach key={screen} track={track} stage={stage} session={session}
        base={base} submitted={!!submittedAtlas} stored={stored}
        save={value => saveCoaching({ ...progress, [track]: value })}
        go={(page, replace) => go(`${track}-${page}`, replace)} leave={() => go(origin)}
        returnLabel={origin === "home" ? "Home" : origin === "comparison" ? "Comparison" : isGuided(origin) ? "Guided Mode" : "Application"} />}
      {screen === "project-cv" && cv && <Builder state={cv} save={setCV}
        from={cvOrigin === "home" ? "Home" : cvOrigin === "role" ? "Role to explore" : "Comparison"}
        back={() => returnTo(cvOrigin === "home" ? "home" : restoreExplore(cvOrigin, exploration))} />}
      {isExplore(screen) && <Explore key={screen} screen={screen} state={exploration}
        setState={setExploration} existingCV={!!cv} addProject={(entry, sample) => {
          setCV(transferProject(cv, entry, sample));
          setCVOrigin(screen === "project-comparison" ? screen : "role");
          go("project-cv");
        }} go={go} back={returnTo} />}
      {!isGuided(screen) && !isCoaching(screen) && !isExplore(screen) && screen !== "mode" && screen !== "project-cv" && application &&
        <AutoWorkspace key={screen} screen={screen} app={application} session={auto}
          coach={application.posting.id === atlas.id ? stage => coach("software", stage) : undefined}
          update={setAuto} navigate={go} submit={submit} copy={copy} />}
      {screen === "review" && <ReviewPosting posting={data.posting} url={input.paste ? undefined : input.url.trim()}
        edit={posting => {
          const changed = posting.requirements !== data.posting.requirements;
          const corrections = changed ? data.corrections.flatMap(change => {
            const original = data.posting.requirements[change.index];
            const index = posting.requirements.length === data.posting.requirements.length
              ? change.index : posting.requirements.indexOf(original);
            return posting.requirements[index]?.wording === original.wording ? [{ ...change, index }] : [];
          }) : data.corrections;
          setData({ ...data, posting, corrections });
          if (changed) { setDraft(undefined); setUndo(undefined); }
          setLast("review");
        }} confirm={() => go("experience")} />}
      {screen === "experience" && <Experience posting={data.posting} projects={data.projects} method={method} choose={setMethod}
        sample={data.posting.id === atlas.id ? sampleCV : project}
        edit={projects => {
          setData({ ...data, projects, entries: [], corrections: [] });
          setConfirmed(false);
          setUndo(undefined);
          setDraft(undefined);
          setLast("experience");
        }} review={reviewExperience} />}
      {screen === "contributions" && <Contributions posting={data.posting} projects={data.projects}
        entries={data.entries} confirmed={confirmed} confirm={() => setConfirmed(true)} compare={() => go("comparison")}
        edit={entries => {
          setData({ ...data, entries, corrections: [] });
          setConfirmed(false);
          setDraft(undefined);
          setUndo(undefined);
          setLast("contributions");
        }} />}
      {screen === "comparison" && <Results data={data}
        coach={data.posting.id === atlas.id ? () => coach("software", "question") : undefined} clarify={index => {
        if (selected !== index) setDraft(undefined);
        setSelected(index);
        go("clarify");
      }} undo={undo && (() => { updateCorrections(undo); setUndo(undefined); })} decide={() => go("decision")} />}
      {screen === "clarify" && <Clarify data={data} index={selected} draft={draft} edit={setDraft}
        cancel={() => { setDraft(undefined); returnTo("comparison"); }}
        apply={change => {
          setUndo(data.corrections);
          updateCorrections(correct(data.corrections, change));
          returnTo("comparison");
        }} />}
      {screen === "decision" && <Decide data={data} back={() => returnTo("comparison")}
        edit={decision => { setData({ ...data, decision }); setLast("decision"); }} record={() => go("save")} />}
      {(screen === "save" || savedView) && <Save key={screen} data={savedView ? savedView.data : data}
        location={savedView || saved?.data === data ? saved?.location : undefined} opened={!!savedView}
        replace={!!saved} save={save} reopen={() => go("saved")} />}
    </main>
    {(dialog === "samples" || dialog === "coaching") && <Dialog title={dialog === "samples" ? "Choose a sample" : "What should I learn next?"} close={() => setDialog(undefined)}>
      <div className={styles.options}>
        <Action title="Excel chart" hint="Use Salma’s club receipts to practice for an events internship." onClick={() => coach("excel", "question")} />
        <Action title="Saved internships" hint="Compare eight software roles and choose a testing project." onClick={() => coach("software", "patterns")} />
      </div>
      {(["excel", "software"] as const).map(item => <div key={item}>
        {progress[item].started && <button className={styles.link} onClick={() => coach(item, "practice")}>
          Resume {item === "excel" ? "Excel chart" : "API testing"}
        </button>}
        {progress[item].approved && <button className={styles.link} onClick={() => coach(item, "profile")}>
          Open {item === "excel" ? "Events Intern" : "Lantern Code"} CV
        </button>}
      </div>)}
      {dialog === "samples" && <>
        <p>Pick a fictional posting, then choose Auto Mode or Guided Mode.</p>
        {data.posting.id && <p>This replaces your current draft. Your saved copy stays available.</p>}
        <div className={styles.options}>
          <Action title="Atlas Studio" hint="Prepare a CV and cover letter with Salma’s sample CV." onClick={loadAtlas} />
          <Action title="Sample posting" hint="Software development intern at Example Studio" onClick={() => sample(false)} />
          <Action title="Shared notes project" hint="Load the posting and sample experience together." onClick={() => sample(true)} />
        </div>
        {copies.map(({ posting }) => <button key={posting.id} className={styles.link} onClick={() => openCopy(posting.id)}>
          Open submitted copy · {posting.employer || posting.role}
        </button>)}
        {saved && <button className={styles.link} onClick={() => go("saved")}>Open saved comparison</button>}
      </>}
    </Dialog>}
    {dialog === "reset" && <Dialog title="Reset the demo?" close={() => setDialog(undefined)}>
      <p>This clears drafts, coaching progress, saved comparisons and submitted demo copies on this device. Your live workspace stays intact.</p>
      <button className={styles.primary} onClick={reset}>Reset demo</button>
    </Dialog>}
  </div>;
}
