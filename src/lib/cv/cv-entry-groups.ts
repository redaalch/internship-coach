import type { SectionItem, SectionKind } from "./cv-sections.ts";

export type CvEntryKind = "role" | "project" | "study" | "skill" | "activity";

const roles = /\b(?:intern|internship|developer|engineer|analyst|associate|assistant|manager|director|lead|clerk|officer|specialist|coordinator|consultant|supervisor|architect|technician|administrator|accountant|representative|teacher|nurse|recruiter|designer|volunteer|stagiaire|stage|alternance|alternant|developpeur|developpeuse|ingenieure?|technicien(?:ne)?|assistante?|consultante?|chef(?:fe)? de|responsable|chargee? (?:de|d)|agent|conseillere?|professeur|comptable|controleuse|controleur|caissiere?|hote(?:sse)? de caisse|employee?|vendeur|vendeuse|equipiere?|coordinateur|coordinatrice)\b/u;
const degrees = /\b(?:bachelor|master|baccalaureat|baccalaureate|licence|doctorat|doctorate|ph d|mba|bts|dut|bsc|msc|diplome|ingenierie|associate degree|high school diploma|classe preparatoire)\b/u;
const skillLabels = /^(?:programming(?: languages)?|languages|tools(?: and technologies)?|technologies|software|frontend|backend(?: and apis)?|data and ai|cloud and tools|frameworks(?: and libraries)?|databases|development tools|operating systems|technical skills|soft skills|programmation|langages(?: de programmation)?|outils|logiciels|bases de donnees|systemes d exploitation|competences(?: techniques| transversales)?)$/u;
const date = /\b(?:19|20)\d{2}\b/u;
const projectType = /^(?:personal|academic|course|team|side|open source) project$/u;
const titledWork: Partial<Record<SectionKind, CvEntryKind>> = { projects: "project", activities: "activity", experience: "role" };

function key(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function shortTitle(text: string) {
  return text.length <= 110 && key(text).split(" ").length <= 13 && !/[!?.]$/u.test(text);
}

function employerLine(text: string) {
  return shortTitle(text.replace(/\b(inc|corp|co|ltd)\.$/iu, "$1"));
}

export function looksLikeRole(text: string) {
  const title = key(text);
  return shortTitle(text) && roles.test(title)
    && !/^(?:i|we|my|our|je|j ai|nous|mon|ma|notre|the) /u.test(title)
    && !/^(?:professional|work|relevant|research) experience$/u.test(title);
}

export function looksLikeDate(text: string) {
  const normalized = key(text);
  return /^(?:de |du |depuis |from )?(?:\d{1,2}(?:er)? )?(?:(?:jan\w*|feb\w*|fevr\w*|mar\w*|apr\w*|avr\w*|may|mai|jun\w*|juin|jul\w*|juil\w*|aug\w*|aout|sep\w*|oct\w*|nov\w*|dec\w*|summer|winter|ete|spring|fall|autumn|automne|hiver|printemps|\d{1,2}) )?(?:19|20)\d{2}\b/u.test(normalized);
}

function hasDatedContext(line: string) {
  return [line, ...line.split(/[,|·]|\s[–—-]\s/u)].some(part => looksLikeDate(part.trim()));
}

function labelsSkill(line: string) {
  const parts = line.split(/[:：]/u, 2);
  return parts.length > 1 && skillLabels.test(key(parts[0]));
}

function startsEntry(kind: SectionKind, line: string): CvEntryKind | undefined {
  if (kind === "experience" && looksLikeRole(line)) return "role";
  if (kind === "education" && shortTitle(line) && degrees.test(key(line))) return "study";
  if (kind === "projects" && shortTitle(line) && (/^#{2,6}\s/u.test(line) || /^(?:project|projet)\b|\bproject$/u.test(key(line)))) return "project";
  if (kind === "skills" && labelsSkill(line)) return "skill";
  if (kind === "activities" && shortTitle(line) && (/^#{2,6}\s/u.test(line)
    || (/^\p{Lu}/u.test(line) && !/[:：]$/u.test(line)
      && /\b(?:challenge|hackathon|competition|contest|tournament|club|association|concours|defi|tournoi)\b/u.test(key(line))))) {
    return "activity";
  }
}

function dateBeforeRole(lines: string[], index: number) {
  const line = lines[index];
  const next = lines[index + 1];
  return next && looksLikeDate(line) && !looksLikeRole(lines[index - 1] ?? "")
    && (/[–—-]|\b(?:au|à|to|present|actuellement)\b/iu.test(line))
    && shortTitle(next) && !looksLikeDate(next) && !looksLikeRole(next)
    && !looksLikeRole(lines[index + 2] ?? "");
}

function roleStartBeforeMode(lines: string[], index: number) {
  if (!/^(?:remote|on site|onsite|hybrid|a distance|sur site|hybride)$/u.test(key(lines[index - 1] ?? ""))) return;
  let start = index - 2;
  if (!looksLikeDate(lines[start] ?? "")) return;
  const rangeStart = lines[start - 1] ?? "";
  if (looksLikeDate(rangeStart) && /[–—-]$/u.test(rangeStart)) start--;
  const employer = lines[start - 1] ?? "";
  if (employer && employerLine(employer) && !looksLikeDate(employer) && !labelsSkill(employer)) return start - 1;
  return start;
}

function projectStartBeforeType(lines: string[], index: number) {
  if (!projectType.test(key(lines[index])) || !looksLikeDate(lines[index - 1] ?? "")) return index;
  const hasTitle = (line: string | undefined) => line && shortTitle(line) && !looksLikeDate(line) && !labelsSkill(line);
  if (!hasTitle(lines[index - 2])) return index;
  return hasTitle(lines[index - 3]) ? index - 3 : index - 2;
}

export function organizeSectionItems(kind: SectionKind, items: SectionItem[]): SectionItem[] {
  const alreadyGrouped = items.some(item => item.entry);
  const contextualKind = titledWork[kind];
  return items.flatMap((item, itemIndex) => {
    if (item.entry || item.detail || item.attribution !== undefined) return [item];
    const lines = item.wording.split("\n");
    const next = items[itemIndex + 1];
    const previous = items[itemIndex - 1];
    if (contextualKind && next?.attribution !== undefined && shortTitle(lines[0]) && !hasDatedContext(lines[0])
      && !/[:：]$/u.test(lines[0]) && !labelsSkill(lines[0])) {
      // A short title followed by a dated subtitle and attributed work forms an entry.
      if (lines.slice(1).some(hasDatedContext)) return [{ ...item, entry: contextualKind }];
      if (lines.length === 1 && (kind === "projects" || looksLikeRole(lines[0]))
        && (!previous || previous.attribution !== undefined)
        && !/^(?:description|overview|context|responsibilities|technolog(?:y|ies)|details|tools)\b/u.test(key(lines[0]))) {
        return [{ ...item, entry: contextualKind }];
      }
    }
    if (alreadyGrouped) return [item];
    const entries = lines.flatMap((line, index) => {
      const entry = startsEntry(kind, line) ?? (kind === "experience" && dateBeforeRole(lines, index) ? "role" : undefined);
      if (!entry) return [];
      if (entry === "study" && lines.length === 1 && items.length === 1) return [];
      if (entry === "activity" && !/^#{2,6}\s/u.test(line)
        && !lines.slice(index, index + 5).some(looksLikeDate) && !/\b(?:19|20)\d{2}$/u.test(line)) return [];
      if (entry === "role" && !date.test(key(line)) && !line.includes("|") && !/^(?:role|poste)\s*[:：]/iu.test(line)
        && !lines.slice(Math.max(0, index - 1), index + 3).some(looksLikeDate)
        && items[itemIndex + 1]?.attribution === undefined) return [];
      const start = entry === "project" ? projectStartBeforeType(lines, index) : index;
      if (start !== index && startsEntry(kind, lines[start])) return [];
      return [{ index: start, entry }];
    });
    if (!entries.length) return [item];
    // A short employer or institution line often precedes its job title or degree.
    const lead = lines[entries[0].index - 1];
    const providerFirst = lead && !looksLikeDate(lead) && employerLine(lead);
    const periodFirst = looksLikeDate(lines[0]);
    const starts = entries.map(({ index, entry }, i) => {
      const preceding = lines[index - 1];
      const previousEntry = entries[i - 1]?.index ?? -2;
      const beforeMode = entry === "role" ? roleStartBeforeMode(lines, index) : undefined;
      if (beforeMode !== undefined && beforeMode > previousEntry) return { index: beforeMode, entry };
      if ((entry === "role" || entry === "study") && !looksLikeDate(lines[index]) && preceding && index - 1 > previousEntry
        && (entry === "role" ? employerLine(preceding) : shortTitle(preceding)) && !startsEntry(kind, preceding)) {
        if (looksLikeDate(preceding)) return { index: i === 0 || periodFirst ? index - 1 : index, entry };
        if (i === 0 || providerFirst) {
          const beforeEmployer = lines[index - 2];
          return { index: i === 0 && beforeEmployer && looksLikeDate(beforeEmployer) ? index - 2 : index - 1, entry };
        }
      }
      return { index, entry };
    });
    const intro = lines.slice(0, starts[0].index).join("\n");
    return [...(intro ? [{ ...item, wording: intro }] : []), ...starts.map(({ index, entry }, i) => ({
      wording: lines.slice(index, starts[i + 1]?.index).join("\n"), entry,
    }))];
  });
}

export function entryLabel(item: SectionItem) {
  const lines = item.wording.split("\n").filter(line => /[\p{L}\p{N}]/u.test(line));
  if (item.entry === "skill") return lines[0]?.split(/[:：]/u, 1)[0];
  if (item.entry === "role" && looksLikeDate(lines[0] ?? "")) return lines.find(looksLikeRole) ?? lines[1];
  if (item.entry === "study" && looksLikeDate(lines[0] ?? "")) return lines.find(line => startsEntry("education", line));
  return lines[0]?.replace(/^#{2,6}\s+/u, "");
}

export function sectionGroups(items: SectionItem[]) {
  type Group = { start: number; heading?: SectionItem & { entry: CvEntryKind }; items: SectionItem[] };
  const groups: Group[] = [];
  let current: Group = { start: 0, items: [] };
  for (const [index, item] of items.entries()) {
    if (item.entry) {
      if (current.heading || current.items.length) groups.push(current);
      current = { start: index, heading: { ...item, entry: item.entry }, items: [] };
    } else {
      current.items.push(item);
    }
  }
  if (current.heading || current.items.length) groups.push(current);
  return groups;
}
