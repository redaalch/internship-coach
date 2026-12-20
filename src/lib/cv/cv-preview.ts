import { entryLabel, organizeSectionItems, sectionGroups } from "./cv-entry-groups.ts";
import { contributionSection, contributionSpeaker, type SectionItem } from "./cv-sections.ts";
import type { ExperienceEntry } from "./experience.ts";
import { comparisonEvidence, isContributionClaim } from "../comparison.ts";

const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });

export function contributionPassages(wording: string) {
  return wording.split(/\r?\n/u).flatMap(line => Array.from(sentences.segment(line), ({ segment }) => segment.trim())).filter(Boolean);
}

export function experienceClaims(entries: ExperienceEntry[], inferUnclear = false) {
  return entries.map(entry => ({ ...entry, sections: entry.sections.map(section => ({
      ...section,
      items: section.items.flatMap(item => {
        if (section.kind === "contact" || section.kind === "references" || item.entry || item.detail) return [item];
        if (item.attribution && (!inferUnclear || item.attribution !== "unclear")) return [item];
        const parts = contributionPassages(item.wording);
        const claimed = parts.map(wording => {
          const speaker = contributionSpeaker(wording);
          const claim = item.attribution || isContributionClaim(wording) || speaker === "others" || speaker === "team";
          if (!claim) return undefined;
          return speaker === "own" || speaker === "others" ? speaker : "unclear";
        });
        if (!claimed.some(Boolean)) return [item];
        return parts.map((wording, i): SectionItem => claimed[i] ? { wording, attribution: claimed[i] } : { ...item, wording });
      }),
    })) }));
}

type DocumentGroup = { heading?: string; metadata?: string[]; lines: string[] };

export function cvDocument(entries: ExperienceEntry[]) {
  const sections = experienceClaims(entries).flatMap(entry => entry.sections);
  const contact = sections.filter(section => section.kind === "contact")
    .flatMap(section => section.items.flatMap(item => item.wording.split(/\r?\n/u))).map(line => line.trim()).filter(Boolean);
  const hasName = contact.length > 0 && /^[\p{L}\p{M} .’'-]+$/u.test(contact[0]) && contact[0].length < 100;
  const name = hasName ? contact[0] : "";
  const education = sections.filter(section => section.kind === "education")
    .flatMap(section => section.items.map(item => item.wording)).join("\n");
  const body = new Map<string, { groups: DocumentGroup[]; contributions: boolean }>();
  for (const section of sections) {
    if (["contact", "education", "references", "unsorted"].includes(section.kind)) continue;
    const workSection = contributionSection(section.kind);
    const groups = sectionGroups(organizeSectionItems(section.kind, section.items)).flatMap(({ heading, items }) => {
      const lines = items.flatMap(item => {
        if (item.attribution === "own") {
          return comparisonEvidence([{ method: "manual", original: "", sections: [{ ...section, items: [item] }] }])
            .filter(passage => passage.source === "Your work").map(passage => passage.wording);
        }
        return !workSection && item.attribution === undefined && item.wording ? [item.wording] : [];
      });
      if (!lines.length && (workSection || !heading?.wording)) return [];
      if (!heading || !workSection) return [{ heading: heading?.wording, lines }];
      const title = entryLabel(heading);
      const parts = heading.wording.split("\n").map(line => line.trim()).filter(Boolean);
      const titleIndex = parts.findIndex(line => line === title || line.replace(/^#{2,6}\s+/u, "") === title);
      const metadata = parts.filter((_, index) => index !== titleIndex);
      return [{ heading: title ?? heading.wording, ...(titleIndex >= 0 && metadata.length ? { metadata } : {}), lines }];
    });
    if (groups.length) body.set(section.title, { contributions: workSection, groups: [...body.get(section.title)?.groups ?? [], ...groups] });
  }
  return {
    name, contact: contact.slice(hasName ? 1 : 0).join("\n"), education,
    educationTitle: sections.find(section => section.kind === "education")?.title,
    sections: Array.from(body, ([title, content]) => ({ title, ...content })),
  };
}
