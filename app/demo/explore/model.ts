import type { ComparisonRow } from "../../../lib/comparison.ts";
import type { Comparison, Posting, Project } from "../model.ts";
import story from "./explore.json" with { type: "json" };

export { story };
const listing = story.choices[0].examplePosting!;
export const designPosting: Posting = {
  id: story.id,
  role: listing.role,
  employer: listing.organization,
  original: [listing.role + " — " + listing.organization, listing.task, listing.requestedMaterial].join("\n"),
  eligibility: "", dates: "", deadline: "",
  requirements: [
    { wording: listing.task, priority: "Required" },
    { wording: listing.requestedMaterial, priority: "Required" },
  ],
};

export type Choice = { answer: string; title: string; why: string; potentialSample?: string };
export const filmChoices: Choice[] = story.choices.map((choice, i) => i === 0 ? {
  ...choice, why: "Choosing colors and fonts is part of designing posters and ads for events.",
} : choice);

export const activities: Choice[] = [
  { answer: "Helping someone learn", title: "Education Intern", why: "Education interns can help learners by explaining ideas and preparing activities." },
  { answer: "Organizing information", title: "Administrative Intern", why: "Administrative interns organize records so other people can find what they need." },
  { answer: "Solving problems with code", title: "Software Development Intern", why: "Software development involves turning problems into small features and testing how they work." },
  { ...filmChoices[0], answer: "Choosing colors and fonts", potentialSample: "A graphic you designed, if you have one." },
  { ...filmChoices[1], answer: "Writing invitations" },
  { ...filmChoices[2], answer: "Planning events" },
];

export type Exploration = {
  activity: string;
  choice?: Choice;
  confirmed?: Project;
  comparison?: Comparison;
};
export type ExploreScreen = "activity" | "interests" | "role" | "project-comparison" | "project-clarify";
export function isExplore(screen: string): screen is ExploreScreen {
  return ["activity", "interests", "role", "project-comparison", "project-clarify"].includes(screen);
}

export function restoreExplore(screen: ExploreScreen, state: Exploration): ExploreScreen {
  if (screen === "activity" || !state.activity.trim()) return "activity";
  if (screen === "interests" || !state.choice) return "interests";
  if (state.comparison && state.choice.title === designPosting.role &&
    (screen === "project-comparison" || screen === "project-clarify")) return screen;
  return "role";
}

export function madePoster(text: string) {
  return /\b(?:made|created|designed|illustrated|drew|produced|prepared|put together)\b[^.!?\n]*\bposters?\b/i.test(text)
    && !/\b(?:never|didn[’']t|not|teammate|someone else|our team)\b/i.test(text);
}
export function filmExample(text: string) {
  return madePoster(text) && !contributionError(text) && /\b(?:movie nights?|film club|cinema club|film screenings?)\b/i.test(text);
}

// A preference picks a direction. Only the explicit confirmation form supplies evidence.
const opening = /^(?:I(?:[’']ve)?\s+)?(?:(?:really|also|particularly|always|have|personally|just|mostly|especially|still|recently|once|already)\s+)*/i;
const action = /^(?:[a-z]+ed|made|wrote|built|taught|ran|drew|led|put together|took|gave|did|set up|sent|spoke|sang|chose|won|shot|read|held|sold|told|brought|cut|grew|make|design|write|help|teach|paint|run|plan|manage|organize|create|build|volunteer)\b/i;
const preference = /^(?:enjoy\w*|like\w*|love\w*|prefer\w*|want\w*|hope\w*|wish\w*|dream\w*|plan(?:ned)? to|decided to|tried to)\b/i;
export function contributionError(text: string) {
  const line = text.trim();
  if (!line) return "Describe something you did yourself.";
  const description = line.replace(opening, "");
  if (!action.test(description) || preference.test(description) || /\b(?:never|not|didn[’']t|haven[’']t|our team|my teammate|a teammate|we)\b/i.test(line)
    || line.split(/\s+/).length < (/^I\b/i.test(line) ? 3 : 2)) {
    return "Describe your own action. Start with “I made…”, “I wrote…” or another task you completed.";
  }
}

export function compareProject(activity: string, project: Project): Comparison {
  return {
    posting: designPosting,
    projects: [{ title: project.title, text: activity }],
    entries: [{ text: project.text, kind: "own", project: project.title }],
    corrections: [],
  };
}

// The work sample is a separate request from the design task. No upload is implied.
export function posterEvidence(data: Comparison, index: number): ComparisonRow | undefined {
  if (data.posting.id !== story.id) return;
  const entry = data.corrections.find(change => change.index === index)?.entry ?? data.entries[0];
  if (entry?.kind !== "own" || !madePoster(entry.text) || contributionError(entry.text)) return;
  const sample = index === 1;
  const supplied = entry.text.trim() === story.exampleAnswer && data.projects[0]?.text.trim() === story.exampleAnswer;
  return {
    ...data.posting.requirements[index],
    status: sample && !supplied ? "clarify" : "supported",
    evidence: [{ wording: entry.text, source: "Your work", section: entry.project }],
    explanation: !sample ? "You described making posters, the main task in this role."
      : supplied ? "The movie night poster is one example you could show. It gives the screening time and draws attention to the event."
        : "A poster could count as one sample. Check that you have a copy you can share.",
    question: sample && !supplied ? "Which poster could you show?" : undefined,
  };
}
