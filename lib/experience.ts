import { groupCvSections, groupEntryContributions, hasCvText, sectionItemDetail, type CvSection, type SectionItem } from "./cv-sections.ts";
import { looksLikeDate, organizeSectionItems, sectionGroups } from "./cv-entry-groups.ts";

export const MAX_EXPERIENCE_LENGTH = 30_000;
export const MAX_CV_PDF_BYTES = 5_000_000;
export const MAX_CV_PDF_PAGES = 5;

export const experienceMethods = ["manual", "paste", "pdf"] as const;
export type ExperienceMethod = typeof experienceMethods[number];

export const attributions = {
  own: "My contribution",
  others: "Team or teammate contribution",
  unclear: "Other or unclear",
} as const;

export type Attribution = keyof typeof attributions;
export type ActivityInput = { project: string; mine: string; team: string };
const currentGroupingVersion = 6;
export type ExperienceEntry = {
  method: ExperienceMethod;
  original: string;
  sections: CvSection[];
  groupingVersion?: 2 | 3 | 4 | 5 | typeof currentGroupingVersion;
  aiStructureChecked?: true;
  guidedActivity?: true;
};

export function activityInput(entry: ExperienceEntry): ActivityInput {
  const items = entry.sections.flatMap(section => section.items);
  return {
    project: items.find(item => item.entry === "project")?.wording ?? "",
    mine: items.filter(item => item.attribution === "own").map(item => item.wording).join("\n"),
    team: items.filter(item => item.attribution === "others").map(item => item.wording).join("\n"),
  };
}

export function guidedActivity(input: ActivityInput, original = [input.project, input.mine, input.team].filter(Boolean).join("\n\n")): ExperienceEntry {
  const items: SectionItem[] = [];
  if (input.project) items.push({ wording: input.project, entry: "project" });
  if (input.mine) items.push({ wording: input.mine, attribution: "own" });
  if (input.team) items.push({ wording: input.team, attribution: "others" });
  return { method: "manual", original, guidedActivity: true, sections: [{ title: "Projects and experience", kind: "projects", items }] };
}

type PreviousEntry = Omit<ExperienceEntry, "sections"> & {
  passages: { wording: string; attribution: Attribution }[];
};

function joinDateLines(wording: string) {
  const lines: string[] = [];
  for (const line of wording.split("\n")) {
    const previous = lines.at(-1);
    if (previous && /[–—-]\s*$/u.test(previous) && looksLikeDate(previous) && looksLikeDate(line)) {
      lines[lines.length - 1] = previous.trimEnd() + " " + line.trimStart();
    } else lines.push(line);
  }
  return lines.join("\n");
}

function normalizeImportedItems(kind: CvSection["kind"], items: SectionItem[]) {
  const prepared: SectionItem[] = [];
  for (const item of items) {
    const previous = prepared.at(-1);
    const joinedTitle = kind === "activities" && !item.entry && item.attribution === undefined && !item.detail
      && item.wording.length <= 120 && /^\p{Lu}[^:\n]+:\s*\p{Lu}[^\n]+$/u.test(item.wording)
      && previous?.attribution !== undefined && /\b(?:for (?:the )?(?:challenge|competition)|pour (?:le )?(?:défi|concours))$/iu.test(previous.wording.trimEnd());
    if (joinedTitle && previous) {
      prepared[prepared.length - 1] = { ...previous, wording: previous.wording.trimEnd() + " " + item.wording };
      continue;
    }
    if (item.entry === "role" || item.entry === "activity") {
      const lines = joinDateLines(item.wording).split("\n");
      const context = item.entry === "role" ? lines.findIndex((line, index) =>
        index > 0 && sectionItemDetail(kind, line) === "roleContext") : -1;
      prepared.push({ ...item, wording: (context < 0 ? lines : lines.slice(0, context)).join("\n") });
      if (context >= 0) prepared.push({ wording: lines.slice(context).join("\n"), detail: "roleContext" });
      continue;
    }
    const detail = item.detail ?? (!item.entry ? sectionItemDetail(kind, item.wording) : undefined);
    if (detail) {
      const { attribution, ...wording } = item;
      prepared.push({ ...wording, detail, ...(attribution && attribution !== "unclear" ? { attribution } : {}) });
    } else prepared.push(item);
  }
  return prepared;
}

function organizeSections(sections: CvSection[], imported = false) {
  return sections.filter(section => section.items.length).map(section => {
    const items = organizeSectionItems(section.kind, section.items);
    return { ...section, items: imported ? normalizeImportedItems(section.kind, items) : items };
  });
}

function removePdfFooters(lines: string[]) {
  const pageNumbers = new Map<string, Set<string>>();
  const counters = lines.flatMap((line, index) => {
    const match = line.match(/^page\s+([1-9]\d*)\s*(?:of|sur|\/)\s*([1-9]\d*)$/iu);
    if (!match || Number(match[1]) > Number(match[2])) return [];
    const [, page, total] = match;
    const numbers = pageNumbers.get(total) ?? new Set<string>();
    numbers.add(page);
    pageNumbers.set(total, numbers);
    return [{ index, total }];
  });
  for (const { index, total } of counters) {
    const caption = lines[index - 1] === "" ? index - 2 : index - 1;
    const namedFooter = /^.+\s[–—-]\s(?:curriculum vitae|cv|r[eé]sum[eé])$/iu.test(lines[caption] ?? "");
    if (namedFooter) lines[caption] = "";
    if (namedFooter || (pageNumbers.get(total)?.size ?? 0) > 1) lines[index] = "";
  }
}

function extractSections(method: ExperienceMethod, original: string, includeHeader: boolean) {
  const lines = original.split(/\r\n?|\n/u).map(line => line.trim());
  if (includeHeader && method === "pdf") removePdfFooters(lines);
  return organizeSections(groupCvSections(method, lines.map(wording => ({ wording })), includeHeader), includeHeader && method !== "manual");
}

export function reviewExperience(method: ExperienceMethod, original: string): ExperienceEntry {
  const sections = extractSections(method, original, true);
  return method === "manual" ? { method, original, sections }
    : { method, original, sections: sections.map(groupEntryContributions), groupingVersion: currentGroupingVersion };
}

export function updateExperienceSources(entries: ExperienceEntry[], method: ExperienceMethod, original: string,
  { regroupOldImport = false } = {}) {
  const saved = entries.find(entry => entry.method === method && entry.original === original);
  const useSaved = saved && (!regroupOldImport || method === "manual" || saved.groupingVersion === currentGroupingVersion);
  const source = useSaved ? saved : reviewExperience(method, original);
  if (!source.sections.length) return;
  if (method === "manual") return saved ? entries : [...entries, source];

  const activities = entries.filter(entry => entry.method === "manual");
  if (useSaved && activities.length === entries.length - 1) return entries;
  const currentCv = entries.findIndex(entry => entry.method !== "manual");
  if (currentCv < 0) return [...entries, source];
  activities.splice(currentCv, 0, source);
  return activities;
}

export function restoreExperience(entry: ExperienceEntry | PreviousEntry): ExperienceEntry {
  if ("sections" in entry) {
    const { method, original } = entry;
    const sections = organizeSections(entry.sections, method !== "manual");
    if (method === "manual" || entry.groupingVersion !== undefined) return { ...entry, sections };
    // Only regenerate an import if every saved field matches the old extraction.
    if (JSON.stringify(sections) === JSON.stringify(extractSections(method, original, false))) {
      return reviewExperience(method, original);
    }
    return { ...entry, sections, groupingVersion: 2 };
  }
  const { method, original, passages } = entry;
  const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
  const oldWording = original.split(/\r\n?|\n/u)
    .flatMap(line => Array.from(sentences.segment(line), ({ segment }) => segment.trim())).filter(Boolean);
  if (passages.length === oldWording.length
    && passages.every(({ wording, attribution }, i) => wording === oldWording[i] && attribution === "unclear")) {
    return reviewExperience(method, original);
  }
  // An edited snapshot is the source of truth, including passages the student cleared.
  const lines = passages.map(({ wording, attribution }) => ({
    wording, attribution: attribution === "unclear" ? undefined : attribution,
  }));
  const sections = organizeSections(groupCvSections(method, lines, false));
  return method === "manual" ? { method, original, sections } : { method, original, sections, groupingVersion: 2 };
}

export function confirmExperience(entries: ExperienceEntry[]): ExperienceEntry[] {
  return entries
    .map(entry => ({
      ...entry,
      sections: entry.sections
        .map(section => ({
          ...section,
          items: sectionGroups(section.items).flatMap(({ heading, items }) => {
            const kept = items.filter(item => hasCvText(item.wording));
            if (!heading) return kept;
            if (hasCvText(heading.wording)) return [heading, ...kept];
            return kept.length ? [{ ...heading, wording: "" }, ...kept] : [];
          }),
        }))
        .filter(section => section.items.length),
    }))
    .filter(entry => entry.sections.length);
}

export const cvOcrErrors = {
  choosePdf: "Choose a PDF file.",
  tooLarge: "This PDF is larger than 5 MB. Choose a smaller file.",
  tooManyPages: "This PDF has more than 5 pages. Choose a shorter file.",
  unreadable: "We couldn’t read this PDF. Try an unlocked copy, paste your CV text, or describe your experience.",
  unavailable: "PDF reading is unavailable. Try again, paste your CV text, or describe your experience.",
  timeout: "Reading the PDF took too long. Try again, paste your CV text, or describe your experience.",
  tooMuchText: "This PDF has too much text to review here. Paste the sections you want to use.",
} as const;

