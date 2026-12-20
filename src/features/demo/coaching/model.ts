import { atlas, story, type Application } from "../auto/application.ts";
import excel from "./excel.json" with { type: "json" };
import jobs from "./saved-internships.json" with { type: "json" };
import catalog from "./project-list.json" with { type: "json" };
import { csv } from "./expenses.ts";

export { excel, jobs, catalog, csv };
export const later = story.later_session;
export const lantern = jobs.find(job => job.id === later.candidate_for_future_application)!;
export const sampleAtlas: Application = { posting: atlas, draft: { lines: story.proposed_cv, testingGap: false } };
export const expenses = csv.trim().split("\n").slice(1).map(line => {
  const [name, amount] = line.split(",");
  return { name, cost: Number(amount) };
});
export const total = expenses.reduce((sum, item) => sum + item.cost, 0);
export const skills = ["Node.js", "API testing", "Docker", "TypeScript", "React"] as const;
export type Skill = typeof skills[number];
export type Job = typeof jobs[number];

export function postings(skill: Skill) {
  const required = jobs.filter(job => job[skill] === "required");
  const preferred = jobs.filter(job => job[skill] === "preferred");
  return { required, preferred, count: required.length + preferred.length };
}

export const plans = {
  excel: {
    title: excel.project, time: "20 to 30 minutes", line: excel.proposedLine,
    mine: excel.studentReflection, results: "", repo: "",
    completion: "A chart with three labeled expenses and a sentence about what you noticed.",
    steps: [
      ["Open the receipts in Excel", "Download the CSV and check the three amounts."],
      ["Add the costs", "Select B5, choose AutoSum and check that it includes B2 through B4."],
      ["Chart the expenses", "Select A1 through B4. Insert a column chart and leave the total out."],
    ],
  },
  T01: {
    ...project(story.recommendation), line: later.proposed_profile_line, mine: later.personal_contribution,
    results: later.example_test_output.join("\n"), repo: later.fixture_link_only,
    steps: [
      ["Create a link for a valid note", "Check that the API returns a sharing link."],
      ["Handle a missing note", "Check that the API reports the note was not found."],
      ["Reject an unauthorized request", "Check that no link is created without permission."],
    ],
  },
  T02: {
    ...project(story.alternative), line: "Built and tested a task API for valid, empty and missing task requests.",
    mine: "I built a task endpoint and wrote all three API tests.",
    results: "PASS Creates a task\nPASS Rejects an empty name\nPASS Reports a missing task", repo: "",
    steps: [
      ["Create a task with valid input", "Check the new task and its ID."],
      ["Reject an empty task name", "Check for a validation error."],
      ["Request a task that doesn’t exist", "Check for a not-found response."],
    ],
  },
};

function project(id: string) {
  const item = catalog.find(entry => entry.id === id)!;
  return { title: item.project + ".", time: item.estimated_hours + " hours", completion: item.completion_example + "." };
}

export type Plan = keyof typeof plans;
export type Track = "excel" | "software";
export type Stage = "patterns" | "question" | "project" | "practice" | "paused" | "evidence" | "profile";
export type CoachScreen = `${Track}-${Stage}`;
export function isCoaching(screen: string): screen is CoachScreen {
  return /^(excel|software)-(patterns|question|project|practice|paused|evidence|profile)$/.test(screen);
}
export type Work = {
  done: boolean[]; mine: string; repo: string; results: string; confirmed: boolean;
  sample: boolean; proposal?: string;
};
type Approval = { plan: Plan; line: string; sample: boolean };
export type Session = {
  plan: Plan;
  answer?: "yes" | "no" | "unsure";
  started?: boolean;
  work: Partial<Record<Plan | "prior", Work>>;
  approved?: Approval;
  previous?: Approval | null;
  declined?: boolean;
};
export type Progress = Record<Track, Session>;
export const blank: Progress = { excel: { plan: "excel", work: {} }, software: { plan: "T01", work: {} } };
export const empty: Work = { done: [false, false, false], mine: "", repo: "", results: "", confirmed: false, sample: false };
export const workKey = (session: Session) => session.answer === "yes" ? "prior" : session.plan;
export const current = (session: Session) => session.work[workKey(session)] ?? empty;

export function restoreScreen(screen: CoachScreen, progress: Progress, testingGap: boolean): CoachScreen {
  const track = screen.startsWith("excel-") ? "excel" : "software";
  const session = progress[track];
  if (screen === "software-patterns" || screen.endsWith("-question")) return screen;
  if (screen.endsWith("-profile") && (session.approved || session.declined)) return screen;
  if (screen.endsWith("-project") && (session.answer === "no" || (track === "software" && testingGap && !session.answer))) return screen;
  if (session.started) {
    if (screen.endsWith("-paused") || (screen.endsWith("-evidence") && current(session).proposal !== undefined)) return screen;
    return `${track}-practice`;
  }
  return `${track}-question`;
}

export function example(plan: Plan): Work {
  const { mine, repo, results } = plans[plan];
  return { mine, repo, results, done: [true, true, true], confirmed: false, sample: true };
}

function sampleWork(plan: Plan, work: Work) {
  const preset = plans[plan];
  return work.sample && work.mine === preset.mine && work.results === preset.results && work.repo === preset.repo;
}

export function validateLine(plan: Plan, value: string) {
  if (!value.trim()) return "Write the sentence you want in your CV.";
  if (/\b(teammate|our team|we|private|confidential|haven[’']t|didn[’']t|never|not|no experience|going to|plan to)\b|https?:|[\r\n]/i.test(value)) {
    return "Describe just your contribution. Leave out team notes, links and private comments.";
  }
  if (plan === "excel" ? !/\b(chart\w*|graph\w*)\b/i.test(value)
    : !/\b(test\w*|check\w*|verif\w*)\b/i.test(value)) {
    return plan === "excel" ? "Describe the chart you made." : "Describe the tests you wrote or ran.";
  }
}

export function review(session: Session): { error: string } | { proposal: string } {
  const work = current(session);
  const plan = session.plan;
  if (work.repo && !/^https?:\/\/[^\s.]+(?:\.[^\s.]+)+/i.test(work.repo)) {
    return { error: "Enter a complete URL or clear the optional link." };
  }
  if (plan !== "excel" && session.answer !== "yes") {
    if (!work.results.trim()) return { error: "Paste the output for your three tests or load the example. A link alone can’t show the results." };
    if (!work.done.every(Boolean)) return { error: "Check off each completed test first." };
    if (/\bfail(?:ed|ing|ures?|s)?\b/i.test(work.results.replace(/\b0 (?:failed|failures?)\b/gi, "")) ||
      ((work.results.match(/\b(?:pass(?:ed|es)?|ok|success|succeeded)\b|[✓✔]/gi)?.length ?? 0) < 3 && !/\b3 (?:tests? )?passed\b/i.test(work.results))) {
      return { error: "Include passing results for all three tests. Check any failures before continuing." };
    }
  }
  if (!work.mine.trim()) return { error: "Describe what you did yourself or load the completed example." };
  if (!work.confirmed) return { error: "Confirm your own contribution before reviewing it." };
  if (sampleWork(plan, work)) return { proposal: plans[plan].line };
  const first = work.mine.trim().split(/(?<=[.!?])\s+|\r?\n/)[0];
  if (!/^I (?:personally )?(?:made|created|built|designed|charted|prepared|used|plotted|drew|added|ran|wrote|tested|implemented|checked|verified|developed|fixed|automated|covered|updated)\b/i.test(first)) {
    return { error: "Start with what you did, such as “I made…” or “I wrote…”. Keep team details in a separate sentence." };
  }
  const error = validateLine(plan, first);
  return error ? { error } : { proposal: first };
}

export function approve(session: Session): Session | undefined {
  const work = current(session);
  const line = work.proposal?.trim();
  if (!line || validateLine(session.plan, line) || "error" in review(session)) return;
  const sample = sampleWork(session.plan, work) && line === plans[session.plan].line;
  return { ...session, declined: false, previous: session.approved ?? null, approved: { line, plan: session.plan, sample } };
}

export function futureCV(track: Track, session: Session, base: Application) {
  const { approved } = session;
  const lines = track === "excel"
    ? [story.student, excel.role, "", "Student club", excel.experience]
    : [story.student, lantern.internship + " · " + lantern.fictional_employer, "", story.project, ...base.draft.lines];
  if (approved) {
    if (!approved.sample) lines.push("", "Additional experience");
    else if (approved.plan === "T02") lines.push("", "Task API");
    lines.push(approved.line);
  }
  return lines.join("\n");
}

export const coachingKey = "internship-coach.demo.coaching.v1";
// Store choices and preset IDs only. Rebuild examples from local fixtures.
// Free text, links, approvals of custom wording and confirmations stay in memory.
function encode(session: Session) {
  const work = Object.entries(session.work).map(([key, item]) => ({
    key, done: item.done, sample: sampleWork(key === "prior" ? session.plan : key as Plan, item),
  }));
  return { plan: session.plan, answer: session.answer, started: session.started, work,
    approved: session.approved?.sample ? session.approved.plan : undefined };
}
export function encodeProgress(progress: Progress) {
  return JSON.stringify({ excel: encode(progress.excel), software: encode(progress.software) });
}

export function restoreProgress(value: string | null): Progress {
  if (!value) return blank;
  try {
    const saved = JSON.parse(value);
    const read = (track: Track) => {
      const data = saved[track];
      const valid = (id: unknown): id is Plan => track === "excel" ? id === "excel" : id === "T01" || id === "T02";
      if (!valid(data?.plan) || !Array.isArray(data.work)) return blank[track];
      const session: Session = { plan: data.plan, started: data.started === true, work: {} };
      if (["yes", "no", "unsure"].includes(data.answer)) session.answer = data.answer;
      for (const entry of data.work) {
        const key: unknown = entry?.key;
        if (key !== "prior" && !valid(key)) continue;
        const item = entry.sample === true ? example(key === "prior" ? data.plan : key) : empty;
        session.work[key] = { ...item, done: item.done.map((_, i) => entry.done?.[i] === true) };
      }
      const approved: unknown = data.approved;
      if (valid(approved)) session.approved = { plan: approved, line: plans[approved].line, sample: true };
      return session;
    };
    return { excel: read("excel"), software: read("software") };
  } catch { return blank; }
}
