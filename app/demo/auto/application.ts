import type { ComparisonRow } from "../../../lib/comparison.ts";
import { compare, exampleText, matchesFixture, readPosting, type Posting } from "../model.ts";
import story from "./software.json" with { type: "json" };

export { story };
export const atlas: Posting = {
  id: story.target_id,
  original: story.posting,
  employer: "Atlas Studio",
  role: "Software Development Intern",
  deadline: "15 May 2027",
  dates: "",
  eligibility: "",
  requirements: [
    { wording: "React", priority: "Required" },
    { wording: "Node.js API development", priority: "Required" },
    { wording: "API testing", priority: "Preferred" },
  ],
};
export const sampleCV = { title: story.project, text: story.initial_cv.join(" ") };
export const submissionKey = "internship-coach.demo.submitted.v1";

export type Draft = { lines: string[]; testingGap: boolean };
export type Application = { posting: Posting; draft: Draft };
export type Edit = {
  index: number;
  request: string;
  manual: boolean;
  sentence: string;
  testingGap: boolean;
};
export type AutoSession = {
  draft: Draft;
  undo?: Draft;
  edit?: Edit;
  preview?: Draft;
};
export type Submission = Application & { stored: boolean };
export type AutoScreen = "application" | "edit" | "preview" | "finish" | "submitted";
export const initialDraft: Draft = { lines: story.initial_cv, testingGap: false };

export function startEdit(index: number, draft: Draft): Edit {
  return { index, request: "", manual: false, sentence: "", testingGap: draft.testingGap };
}

export function isTesting(heading: string) {
  return /\b(?:API testing|testing APIs?)\b/i.test(heading);
}

export function isNode(heading: string) {
  return /\bnode(?:\.js)?\b/i.test(heading) && !isTesting(heading);
}

// Mentioning an API route alone doesn't supply an example of testing it.
function describesTesting(text: string) {
  return /\b(?:test\w*|verif\w*|validat\w*)\b/i.test(text) && /\b(?:APIs?|endpoints?|routes?)\b/i.test(text);
}

export function comparison({ posting, draft }: Application) {
  return posting.requirements.map(requirement => {
    const lines = isTesting(requirement.wording) ? draft.lines.filter(describesTesting) : draft.lines;
    const [row] = compare({
      posting: { ...posting, requirements: [requirement] }, projects: [sampleCV], corrections: [],
      entries: lines.map(text => ({
        text, project: story.project, kind: text === story.initial_cv[1] ? "unclear" : "own",
      })),
    });
    const gap = isTesting(row.wording) && draft.testingGap;
    const status = gap ? "missing" : row.status;
    return {
      ...row, status, gap,
      label: gap ? "No experience yet" : status === "supported" ? "Example found"
        : status === "clarify" ? "Needs clarification" : "No example in CV",
    };
  });
}

export function letterExcerpt(draft: Draft) {
  if (draft.lines.length === 2 && draft.lines[0] === story.initial_cv[0]) {
    if (draft.lines[1] === story.initial_cv[1]) return story.initial_letter_excerpt;
    if (draft.lines[1] === story.proposed_cv[1]) return story.proposed_letter_excerpt;
  }
  return draft.lines.join(" ");
}

// Only public, accepted wording enters a document. Requests and coaching notes
// never become part of the CV or cover letter.
export function documents({ posting, draft }: Application) {
  const { employer, role } = posting;
  const target = [role, employer].filter(Boolean).join(" · ");
  const cv = [story.student, target, "", story.project, ...draft.lines].join("\n");
  const letter = [
    employer ? `Dear ${employer} team,` : "Dear hiring team,", "",
    `I’m applying for the ${role} position${employer ? " at " + employer : ""}. ${letterExcerpt(draft)}`, "",
    posting.id === atlas.id && employer === atlas.employer
      ? "I’d welcome the chance to show you how the notes app works and to learn more about your writing product."
      : "I’d welcome the chance to show you how the notes app works and discuss the role.",
    "", "Best,", story.student,
  ].join("\n");
  return { target, cv, letter, both: `CV\n${cv}\n\n\nCover letter\n${letter}` };
}

export function exampleFor(row: ComparisonRow, { posting, draft }: Application) {
  if (!isNode(row.wording)) return;
  return posting.requirements.some(r => isTesting(r.wording)) && !draft.lines.some(describesTesting)
    ? story.correction : story.proposed_cv[1];
}

const normalize = (text: string) => text.trim().replaceAll("'", "’").replace(/\s+/g, " ").replace(/\.$/, "");

type Proposal = { draft: Draft } | { error: string } | { followUp: Edit };

export function propose(application: Application, edit: Edit): Proposal {
  const { draft, posting } = application;
  const row = comparison(application)[edit.index];
  const request = normalize(edit.request);
  if (!request) return { error: "Describe your contribution before previewing the change." };
  const example = exampleFor(row, application);
  const fullExample = example === story.correction && request === normalize(story.correction);
  const nodeOnly = example && request === normalize(story.proposed_cv[1]);
  // Arbitrary comments stay private. Ask explicitly for publishable wording
  // instead of copying any part of an unrecognized request into a draft.
  if (!edit.manual && !fullExample && !nodeOnly) {
    return { followUp: { ...edit, manual: true } };
  }
  const sentence = edit.manual ? edit.sentence.trim() : story.proposed_cv[1];
  if (!/^I (?:personally )?(?:built|made|created|developed|implemented|designed|tested|wrote|coded|added|maintained|fixed|updated|integrated|used|prepared|organized|managed|analyzed|ran|deployed|documented|led)\b/i.test(sentence)
    || /\b(private|confidential|teammate|our team|haven[’']t|never|didn[’']t|don[’']t|not|no experience|no tests)\b|[.!?]\s+\S|[\r\n]/i.test(sentence)) {
    return { error: "Write one sentence starting with your own action, such as “I built…”. Keep private comments in the request above." };
  }
  const lines = [...draft.lines];
  const index = lines.indexOf(row.evidence[0]?.wording);
  if (index < 0) lines.push(sentence);
  else lines[index] = sentence;
  const testingGap = !isTesting(row.wording) && (fullExample || edit.testingGap);
  if (testingGap && lines.some(describesTesting)) {
    return { error: "Your draft describes testing an API. Check the private testing note before continuing." };
  }
  const next = { lines, testingGap };
  const updated = comparison({ posting, draft: next })[edit.index];
  if (!updated.evidence.some(e => e.wording === sentence)) {
    return { error: `How did you use “${row.wording}”? Include that detail in the sentence for your drafts.` };
  }
  return { draft: next };
}

// Only a known fictional posting and preset changes can survive a reload.
function preset(id: string, corrected: boolean, testingGap: boolean): Application | undefined {
  const posting = id === atlas.id ? atlas : id === "example-studio" ? readPosting(exampleText, id) : undefined;
  if (!posting || (testingGap && (id !== atlas.id || !corrected))) return;
  return { posting, draft: { lines: corrected ? story.proposed_cv : story.initial_cv, testingGap } };
}

export function submissionPreset({ posting, draft }: Application) {
  const corrected = draft.lines[1] === story.proposed_cv[1];
  const example = preset(posting.id, corrected, draft.testingGap);
  if (example && matchesFixture(example, { posting, draft })) {
    return { id: posting.id, corrected, testingGap: draft.testingGap };
  }
}

export function encodeSubmissions(copies: Submission[]) {
  return JSON.stringify(copies.flatMap(copy => submissionPreset(copy) ?? []));
}

export function restoreSubmissions(raw: string | null): Submission[] {
  if (!raw) return [];
  try {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    return saved.flatMap(item => {
      if (typeof item?.corrected !== "boolean" || typeof item.testingGap !== "boolean") return [];
      const application = preset(item.id, item.corrected, item.testingGap);
      return application ? [{ ...application, stored: true }] : [];
    });
  } catch { return []; }
}
