import { compareExperience, evidenceStatuses, type ComparisonRow, type Evidence } from "../../lib/comparison.ts";
import { reviewPosting, type Requirement } from "../../lib/postings/posting.ts";
import { posterEvidence } from "./explore/model.ts";

export const exampleUrl = "https://example.com/internships/software-development";
export const exampleText = `Software development intern — Example Studio
Required: React
Required: Node.js API development
AI integration is a plus.
Eligibility: Undergraduates
Internship dates: June through August 2027
Deadline: 15 May 2027`;

export const project = {
  title: "Shared notes app",
  text: "I built the React note editor. Our team used Node.js. A teammate handled MongoDB. I tried an AI tutorial, but the app has no AI feature.",
};
export const nodeExample = "I built the Node.js route that creates sharing links.";
export const sourceLabels = {
  own: "Your work",
  team: "Teammates’ work",
  learning: "Learning activity",
  unclear: "Needs clarification",
};
export type Kind = keyof typeof sourceLabels;
export type Contribution = { kind: Kind; text: string; project: string };
export type Project = typeof project;
export type Posting = {
  id: string;
  original: string;
  role: string;
  employer: string;
  eligibility: string;
  dates: string;
  deadline: string;
  requirements: Requirement[];
};
export type Correction = { index: number; entry: Contribution };
export type Comparison = {
  posting: Posting;
  projects: Project[];
  entries: Contribution[];
  corrections: Correction[];
};
export const plans = {
  "Prepare application": {
    hint: "Get your CV and project examples ready for this opportunity.",
    reason: "I can explain my work on the React editor.",
    action: "Add the note editor to my CV after class.",
  },
  "Clarify requirement": {
    hint: "Find out what the employer expects before you decide.",
    reason: "I want to check what the team expects me to build.",
    action: "Ask the recruiter which Node.js tasks the intern will handle.",
  },
  "Build experience": {
    hint: "Work on an example you can explain and demonstrate.",
    reason: "I want to practice integrating an AI feature.",
    action: "Try a note summarizer in a separate practice project this weekend.",
  },
};
export type Plan = keyof typeof plans;
export const answers = ["Yes", "No", "Unsure"] as const;
export type Answer = (typeof answers)[number] | "";
export type Decision = {
  eligibility: Answer;
  dates: Answer;
  reviewed: boolean;
  plan: Plan | "";
  reason: string;
  action: string;
};
export const blankDecision: Decision = { eligibility: "", dates: "", reviewed: false, plan: "", reason: "", action: "" };
export type Snapshot = Comparison & { decision: Decision };

export function readPosting(original: string, id: string): Posting {
  const result = reviewPosting(original);
  const [title, employer] = original.split(/\r?\n/)[0].split(/\s+[—–]\s+/);
  const requirements = result.requirements.map(({ wording, priority }) => ({
    wording: wording.replace(/^(?:required|preferred|unclear)\s*:\s*/i, ""), priority,
  }));
  return {
    id, original,
    role: result.role || (employer ? title : ""),
    employer: result.employer || employer || "",
    dates: [result.start, result.end].filter(Boolean).join(" through "),
    eligibility: result.eligibility, deadline: result.deadline,
    requirements: requirements.length ? requirements : [{ wording: "", priority: "Unclear" }],
  };
}

// These are editable suggestions. Only the student can confirm attribution.
function suggestKind(statement: string): Kind {
  if (/^(?:my |a |the )?teammates?\b/i.test(statement)) return "team";
  if (/\b(tutorials?|learning|learned|practiced|studied)\b/i.test(statement)) return "learning";
  if (/^I (built|created|wrote|made|designed|tested|implemented|managed|developed|organized|integrated|analyzed)\b/i.test(statement)) return "own";
  return "unclear";
}

export function suggestEntries(projects: Project[]): Contribution[] {
  return projects.flatMap(({ title, text }) =>
    text.split(/\n+|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean)
      .map(text => ({ text, project: title, kind: suggestKind(text) })));
}

const sources: Record<Kind, Evidence["source"]> = {
  own: "Your work", team: "Team or teammate contribution", learning: "Learning context", unclear: "Attribution unclear",
};

function evidenceFor(entry: Contribution): Evidence {
  const text = entry.text.trim();
  const kind = entry.kind === "own" && /^(our team|we|my teammate|a teammate)\b|\b(tutorial|I plan to|I did not|I didn't|I haven't)\b/i.test(text)
    ? "unclear" : entry.kind;
  return { source: sources[kind], wording: text, section: entry.project };
}

function explain(row: ComparisonRow): ComparisonRow {
  const item = row.evidence[0];
  if (!item) return row;
  const quote = item.wording.replace(/\.$/, "");
  if (row.wording === "Node.js API development" && item.source === "Your work" && quote === nodeExample.slice(0, -1)) {
    return { ...row, status: "supported", question: undefined,
      explanation: "You identified the Node.js route you built and what it creates." };
  }
  if (item.source === "Attribution unclear") {
    return { ...row, status: "clarify", question: quote === "Our team used Node.js" ? "What did you build?" : "Which part did you do yourself?",
      explanation: quote === "Our team used Node.js"
        ? "This describes the team’s tools. Which part did you build yourself?"
        : "It’s unclear which part you did yourself." };
  }
  if (item.source === "Learning context") {
    return { ...row, status: "missing", explanation: quote === "I tried an AI tutorial, but the app has no AI feature"
      ? "You tried a tutorial. The app itself has no AI feature."
      : "This example describes learning. Add a project where you put it into practice." };
  }
  if (row.status === "supported" && row.wording === "React" && quote === "I built the React note editor") {
    return { ...row, explanation: "The note editor is a React interface you built yourself." };
  }
  if (row.status === "clarify" && item.source === "Your work") {
    return { ...row, explanation: "Your example relates to this requirement. A specific detail would help explain your contribution." };
  }
  return row;
}

// A correction belongs to one requirement. Never rewrite the original student statements.
export function compare(data: Comparison): ComparisonRow[] {
  const { posting, entries, corrections } = data;
  const rows = compareExperience(posting.requirements, entries.map(evidenceFor));
  return rows.map((row, index) => {
    const poster = posterEvidence(data, index);
    if (poster) return poster;
    const change = corrections.find(c => c.index === index);
    if (!change) return explain(row);
    const entry = evidenceFor(change.entry);
    const [updated] = compareExperience([posting.requirements[index]], [entry]);
    if (!updated.evidence.length) {
      return { ...updated, evidence: [entry], explanation: "How does this example relate to the requirement? You can add detail or leave it open." };
    }
    return explain(updated);
  });
}

export function correct(changes: Correction[], change: Correction) {
  return [...changes.filter(c => c.index !== change.index), change];
}

export function summary(data: Snapshot) {
  const { posting, decision } = data;
  const rows = compare(data);
  return [
    [posting.role, posting.employer].filter(Boolean).join(" · "),
    `Eligibility — ${posting.eligibility || "Not stated"} (${decision.eligibility})`,
    `Internship dates — ${posting.dates || "Not stated"} (${decision.dates})`,
    `Application deadline — ${posting.deadline || "Not stated"} (reviewed)`,
    "",
    ...rows.flatMap(row => [
      `${row.wording} (${row.priority}) · ${evidenceStatuses[row.status]}`,
      ...row.evidence.map(item => `“${item.wording}” (${item.source})`),
      row.explanation, "",
    ]),
    decision.plan, decision.reason, `Next action — ${decision.action}`,
  ].join("\n");
}

export const demoKey = "internship-coach.demo.guided.v1";

// Persist only choices from a closed set. Rebuild the fictional text from the
// fixtures on reopen. Free text, URLs, files and identity never go to storage.
export function restoreSample(value: string): Snapshot | undefined {
  try {
    const { plan, eligibility, dates, corrected } = JSON.parse(value);
    if (typeof plan !== "string" || !Object.hasOwn(plans, plan) || !answers.includes(eligibility)
        || !answers.includes(dates) || typeof corrected !== "boolean") return;
    const { reason, action } = plans[plan as Plan];
    return {
      posting: readPosting(exampleText, "example-studio"),
      projects: [project], entries: suggestEntries([project]),
      corrections: corrected ? [{ index: 1, entry: { kind: "own", text: nodeExample, project: project.title } }] : [],
      decision: { plan: plan as Plan, reason, action, eligibility, dates, reviewed: true },
    };
  } catch { return; }
}

export function encodeSample(snapshot: Snapshot) {
  const { plan, dates, eligibility } = snapshot.decision;
  const encoded = JSON.stringify({ plan, dates, eligibility, corrected: snapshot.corrections.length > 0 });
  const sample = restoreSample(encoded);
  if (sample && matchesFixture(sample, snapshot)) return encoded;
}

// Compare the entire restored fixture, independent of the order of object keys.
export function matchesFixture<T>(sample: T, current: T) {
  const serialized = (s: T) => JSON.stringify(s, (_, value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
  });
  return serialized(sample) === serialized(current);
}
