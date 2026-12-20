import { entryLabel } from "./cv-entry-groups.ts";
import { sectionKey, sectionTitles, type CvSection, type SectionItem, type SectionKind } from "./cv-sections.ts";
import type { ExperienceEntry } from "./experience.ts";

const signals = {
  "skills-list": /\b(?:technologies|tech stack|outils|competences techniques|tools used)\b/u,
  technology: /\b(?:python|java(?:script)?|typescript|react|sql|html|css|node|docker|linux|nginx|wordpress|php|git|excel|kubernetes|aws|azure|figma|pandas|postgresql|mysql|laravel|express|sqlite|redis)\b/u,
  training: /\b(?:certifi\w*|accredit\w*|coursework|formation|training|certificat|badge)\b/u,
  education: /\b(?:bachelor|baccalaur\w*|licence|master|doctorat|doctorate|degree|university|universite|etudiant\w*|student|diplome)\b/u,
  language: /\b(?:french|francais|english|anglais|arabic|arabe|spanish|espagnol|native|bilingu\w*|fluent|proficiency|a1|a2|b1|b2|c1|c2)\b/u,
  interest: /\b(?:hobbies|interests|interets|loisirs|running|jogging|chess|echecs|photography|photographie|cinema|reading|lecture|hiking|randonnee)\b/u,
  award: /\b(?:award|awarded|prize|distinction|medaille|premier prix|first place)\b/u,
  publication: /\b(?:published|publie|publication|journal article|preprint)\b/u,
  activity: /\b(?:volunteer\w*|benevol\w*|club|association|competition|hackathon|tournament|tournoi)\b/u,
  project: /\b(?:projet|project|portfolio|prototype|dashboard|application|app|plateforme)\b/u,
  "job-title": /\b(?:intern|internship|stagiaire|stage|developer|developpeu\w*|engineer|ingenieur\w*|analyst|analyste|manager|technici\w*)\b/u,
  contribution: /\b(?:built|developed|tested|designed|implemented|documented|managed|deployed|calibrated|developpe|concu|teste|redige|mis en place|deploye)\b/u,
  "date-range": /\b(?:19|20)\d{2}\b.*\b(?:present|actuellement|(?:19|20)\d{2})\b/su,
} as const;

type Signal = keyof typeof signals;
type Mode = "unsorted" | "structure";
type Candidate = {
  id: string;
  section: SectionKind;
  at?: string;
  near?: string;
  cues: Signal[];
  context: Signal[];
};
type Destination = {
  id: string;
  section: SectionKind;
  grouped: boolean;
  cues: Signal[];
};
export type StructureInput = { mode: Mode; candidates: Candidate[]; destinations: Destination[] };
export type StructureMove = { item: string; destination: string };
type LocalCandidate = { item: SectionItem; section: string };
type LocalDestination = { section: Pick<CvSection, "title" | "kind">; heading?: SectionItem; label: string };
type StructureSnapshot = {
  input: StructureInput;
  candidates: Map<string, LocalCandidate>;
  destinations: Map<string, LocalDestination>;
};

const maxCandidates = 12;
const maxDestinations = 36;
const sectionKinds = (Object.keys(sectionTitles) as SectionKind[]).filter(kind => kind !== "contact" && kind !== "references" && kind !== "unsorted");
export const maxStructureRequestBytes = 24_000;

function normalized(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function cues(text: string): Signal[] {
  const value = normalized(text);
  return (Object.keys(signals) as Signal[]).filter(key => signals[key].test(value));
}

function meaningful(text: string) {
  return /\p{L}{2}/u.test(text) && !/^(?:page\s+\d+(?:\s*(?:of|sur|\/)\s*\d+)?|curriculum vitae|resume)$/iu.test(text.trim())
    && !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/iu.test(text.trim());
}

function anchor(text: string, lines: string[]) {
  const prefix = normalized(text.split(/\r\n?|\n/u, 1)[0]).split(" ").slice(0, 5).join(" ");
  return prefix.length < 5 ? -1 : lines.findIndex(line => line === prefix || line.startsWith(prefix + " "));
}

export function buildStructureSnapshot(entry: ExperienceEntry, mode: Mode): StructureSnapshot {
  const candidates = new Map<string, LocalCandidate>();
  const destinations = new Map<string, LocalDestination>();
  const input: StructureInput = { mode, candidates: [], destinations: [] };
  const lines = entry.original.split(/\r\n?|\n/u).map(normalized);
  const anchoredGroups: { id: string; line: number }[] = [];
  const items: { id: string; kind: SectionKind; section: string; item: SectionItem; at?: string }[] = [];

  function addDestination(id: string, section: Pick<CvSection, "title" | "kind">, heading?: SectionItem) {
    if (destinations.size >= maxDestinations) return;
    const label = heading ? (entryLabel(heading) || section.title) : section.title;
    destinations.set(id, { section, heading, label });
    input.destinations.push({ id, section: section.kind, grouped: !!heading, cues: heading ? cues(heading.wording) : [] });
    if (heading) anchoredGroups.push({ id, line: anchor(heading.wording, lines) });
  }

  // Keep room for missing sections even when a CV has many roles.
  sectionKinds.filter(kind => !entry.sections.some(section => section.kind === kind))
    .forEach(kind => addDestination("n-" + kind, { kind, title: sectionTitles[kind] }));
  entry.sections.forEach((section, si) => {
    if (section.kind !== "unsorted" && !sectionKinds.some(kind => kind === section.kind)) return;
    let at: string | undefined = section.kind === "unsorted" ? undefined : "s-" + si;
    if (at && !section.items.some(item => item.entry)) addDestination(at, section);
    else at = undefined;
    section.items.forEach((item, ii) => {
      if (item.entry) {
        at = `g-${si}-${ii}`;
        addDestination(at, section, item);
      } else if (meaningful(item.wording) && (mode === "structure" || section.kind === "unsorted")) {
        items.push({ id: `i-${si}-${ii}`, kind: section.kind, section: sectionKey(section), item, at });
      }
    });
  });

  const ordered = [...items.filter(row => row.kind === "unsorted"), ...items.filter(row => row.kind !== "unsorted")];
  for (const row of ordered.slice(0, maxCandidates)) {
    const line = anchor(row.item.wording, lines);
    const nearby = line < 0 ? undefined : anchoredGroups
      .filter(group => group.line >= 0 && Math.abs(group.line - line) <= 5)
      .sort((a, b) => Math.abs(a.line - line) - Math.abs(b.line - line))[0];
    candidates.set(row.id, { item: row.item, section: row.section });
    input.candidates.push({
      id: row.id, section: row.kind, at: row.at && destinations.has(row.at) ? row.at : undefined, near: nearby?.id,
      cues: cues(row.item.wording),
      context: line < 0 ? [] : cues(lines.slice(Math.max(0, line - 1), line + 3).join(" ")),
    });
  }
  return { input, candidates, destinations };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function knownCues(value: unknown): Signal[] | undefined {
  if (!Array.isArray(value) || value.length > Object.keys(signals).length
    || !value.every(cue => typeof cue === "string" && Object.hasOwn(signals, cue))) return;
  return [...new Set(value)] as Signal[];
}

export function readStructureInput(value: unknown): StructureInput | undefined {
  const { mode, candidates, destinations } = record(value);
  if ((mode !== "unsorted" && mode !== "structure") || !Array.isArray(candidates) || !Array.isArray(destinations)
    || !candidates.length || candidates.length > maxCandidates || !destinations.length || destinations.length > maxDestinations) return;
  const targetIds = new Set<string>();
  const parsedDestinations: Destination[] = [];
  for (const option of destinations) {
    const { id, section, grouped, cues } = record(option);
    const kind = sectionKinds.find(kind => kind === section);
    const checked = knownCues(cues);
    if (!kind || typeof id !== "string" || targetIds.has(id) || typeof grouped !== "boolean" || !checked) return;
    if (grouped ? !/^g-\d{1,4}-\d{1,4}$/u.test(id) : id !== "n-" + kind && !/^s-\d{1,4}$/u.test(id)) return;
    targetIds.add(id);
    parsedDestinations.push({ id, section: kind, grouped, cues: checked });
  }
  const itemIds = new Set<string>();
  const parsedCandidates: Candidate[] = [];
  for (const candidate of candidates) {
    const { id, section, at, near, cues, context } = record(candidate);
    const kind = section === "unsorted" ? section : sectionKinds.find(kind => kind === section);
    const checked = knownCues(cues);
    const vicinity = knownCues(context);
    if (!kind || (mode === "unsorted" && kind !== "unsorted") || typeof id !== "string"
      || !/^i-\d{1,4}-\d{1,4}$/u.test(id) || itemIds.has(id) || !checked || !vicinity) return;
    if (at !== undefined && (typeof at !== "string" || !targetIds.has(at))) return;
    if (near !== undefined && (typeof near !== "string" || !targetIds.has(near))) return;
    itemIds.add(id);
    parsedCandidates.push({ id, section: kind, at, near, cues: checked, context: vicinity });
  }
  return { mode, candidates: parsedCandidates, destinations: parsedDestinations };
}

export function readStructureMoves(value: unknown, input: StructureInput): StructureMove[] | undefined {
  const { moves } = record(value);
  if (!Array.isArray(moves) || moves.length > input.candidates.length) return;
  const seen = new Set<string>();
  const result: StructureMove[] = [];
  for (const move of moves) {
    const { item, destination } = record(move);
    const source = input.candidates.find(row => row.id === item);
    const target = input.destinations.find(row => row.id === destination);
    if (Object.keys(record(move)).length !== 2 || !source || !target || seen.has(source.id)
      || source.at === target.id || (target.id.startsWith("n-") && source.section === target.section)) return;
    seen.add(source.id);
    result.push({ item: source.id, destination: target.id });
  }
  return result;
}

export function applyStructureMove(sections: CvSection[], snapshot: StructureSnapshot, move: StructureMove): CvSection[] | undefined {
  const source = snapshot.candidates.get(move.item);
  const target = snapshot.destinations.get(move.destination);
  if (!source || !target) return;
  const from = sections.findIndex(section => sectionKey(section) === source.section && section.items.includes(source.item));
  if (from < 0) return;
  const key = sectionKey(target.section);
  const next = sections.map((section, index) => index === from
    ? { ...section, items: section.items.filter(item => item !== source.item) } : section);
  const to = next.findIndex(section => sectionKey(section) === key);
  if (to < 0) {
    if (target.heading) return;
    return [...next.filter(section => section.items.length), { ...target.section, items: [source.item] }];
  }
  const items = [...next[to].items];
  const start = target.heading ? items.indexOf(target.heading) : -1;
  if (target.heading && start < 0) return;
  // Section-level moves stay outside named groups.
  const boundary = items.findIndex((item, index) => index > start && item.entry);
  items.splice(boundary < 0 ? items.length : boundary, 0, source.item);
  next[to] = { ...next[to], items };
  return next.filter(section => section.items.length);
}
