import { comparisonEvidence, describesPlannedWork, unmentionedTool, type ComparisonRow, type Evidence } from "../comparison.ts";
import { contributionPassages, cvDocument, experienceClaims } from "./cv-preview.ts";
import { confirmExperience, reviewExperience, type Attribution, type ExperienceEntry, type ExperienceMethod } from "./experience.ts";

export function prepareExperience(method: ExperienceMethod, wording: string) {
  return confirmExperience(experienceClaims([reviewExperience(method, wording)], true));
}

export function preparationEvidence(entries: ExperienceEntry[]) {
  return comparisonEvidence(experienceClaims(entries));
}

export function correctPreparationOwner(entries: ExperienceEntry[], quote: Evidence, wording: string, attribution: Attribution) {
  let changed = false;
  const updated = experienceClaims(entries).map(entry => ({ ...entry, sections: entry.sections.map(section => ({
    ...section,
    items: section.items.flatMap(item => {
      if (changed || section.title !== quote.section || item.attribution !== "unclear") return [item];
      if (item.wording === quote.wording) {
        changed = true;
        return [{ ...item, wording, attribution }];
      }
      const parts = contributionPassages(item.wording);
      const index = parts.indexOf(quote.wording);
      if (index < 0) return [item];
      changed = true;
      return parts.map((part, i) => i === index ? { ...item, wording, attribution } : { ...item, wording: part });
    }),
  })) }));
  return changed ? confirmExperience(updated) : undefined;
}

export function roleCv(entries: ExperienceEntry[], rows: ComparisonRow[]) {
  const relevance = new Map<string, number>();
  for (const row of rows) {
    const weight = row.priority === "Required" ? 4 : row.priority === "Preferred" ? 2 : 1;
    for (const item of row.evidence) {
      if (item.source === "Your work" && row.status !== "missing") {
        relevance.set(item.wording, Math.max(relevance.get(item.wording) ?? 0, weight + (row.status === "supported" ? 1 : 0)));
      }
    }
  }
  const printable = entries.map(entry => ({
    ...entry,
    sections: entry.sections.map(section => section.kind === "unsorted"
      ? { ...section, kind: "experience" as const, title: "Experience" } : section),
  }));

  const document = cvDocument(printable);
  const rank = (group: { lines: string[] }) => group.lines.reduce((best, line) => Math.max(best, relevance.get(line) ?? 0), 0);
  for (const section of document.sections) {
    section.groups.filter(group => !group.heading).forEach(group => {
      group.lines.sort((a, b) => (relevance.get(b) ?? 0) - (relevance.get(a) ?? 0));
    });
    section.groups.sort((a, b) => rank(b) - rank(a));
  }
  document.sections.sort((a, b) => rank(b.groups[0]) - rank(a.groups[0]) ||
    Number(b.contributions) - Number(a.contributions));
  return document;
}

export function gapMessage(row: ComparisonRow, experienceWording: string) {
  if (row.status === "supported") return "You have a supporting example.";
  if (row.evidence.some(passage => passage.source === "Attribution unclear")) {
    return "Your experience has a related example. Clarify which part you did.";
  }
  if (row.evidence.some(passage => passage.source === "Team or teammate contribution")) {
    return "This example credits your team or teammate. Add a personal example if you have one.";
  }
  if (row.status === "clarify") return "Your experience has a related example. Add the detail the requirement asks for.";
  if (!row.evidence.length && describesPlannedWork(row.wording, experienceWording)) return "Your experience describes a plan to do this work.";
  const tool = unmentionedTool(row.wording, experienceWording);
  if (tool) return `Your experience doesn’t mention ${tool}.`;
  return "Your experience doesn’t include a supporting example for this requirement.";
}
