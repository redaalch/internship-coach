export const MAX_POSTING_LENGTH = 100_000;
export const MAX_POSTING_URL_LENGTH = 2_048;
export const MAX_AI_POSTING_LENGTH = 20_000;

export const SAMPLE_POSTING =
  "Applications close 15 May. The internship starts in June. Python is required. Docker is preferred.";

export const priorities = ["Required", "Preferred", "Unclear"] as const;
export type Priority = typeof priorities[number];
export type Requirement = { wording: string; priority: Priority };

export const postingFields = {
  deadline: "Application deadline",
  start: "Internship start",
  end: "Internship end",
  role: "Role title",
  employer: "Employer",
  work: "Work described",
  eligibility: "Eligibility",
} as const;

export type PostingField = keyof typeof postingFields;
export const dateFields = ["deadline", "start", "end"] as const;
export type DateField = typeof dateFields[number];
export type PostingReview = Record<PostingField, string> & { requirements: Requirement[]; dateConflicts: DateField[] };
export type PostingSource = { text: string; url?: string };

export function samePostingSource(previous: PostingSource | undefined, next: PostingSource) {
  return previous?.text === next.text && previous.url === next.url;
}

const headingMarker = /^(#{1,6})\s+/u;
const listMarker = /^(?:[-*+•–]\s+|\d+[.)]\s+)/u;
const employerBoilerplate = /^Chez [^,.;]{1,70}, nous (?:cultivons|valorisons|croyons)\b/iu;

const fieldLabels = new Map<string, PostingField | "period">([
  ["role", "role"], ["role title", "role"], ["job title", "role"], ["poste", "role"],
  ["intitulé du poste", "role"], ["employer", "employer"], ["company", "employer"],
  ["employeur", "employer"], ["entreprise", "employer"], ["eligibility", "eligibility"],
  ["admissibilité", "eligibility"], ["éligibilité", "eligibility"],
  ["application deadline", "deadline"], ["applications close", "deadline"], ["deadline", "deadline"],
  ["apply by", "deadline"], ["date limite de candidature", "deadline"], ["date limite", "deadline"],
  ["internship start", "start"], ["internship start date", "start"], ["start date", "start"],
  ["date de début", "start"], ["début du stage", "start"],
  ["internship end", "end"], ["internship end date", "end"], ["end date", "end"],
  ["date de fin", "end"], ["fin du stage", "end"],
  ["internship dates", "period"], ["internship period", "period"], ["dates du stage", "period"],
  ["période du stage", "period"], ["placement window", "period"], ["responsibilities", "work"], ["missions", "work"],
]);

const requiredWording = /\b(?:required|mandatory|must|vous devez|(?:le|la) candidat(?:e)? doit|obligatoires?|requis(?:es)?)\b/iu;
const preferredWording = /\b(?:preferred|optional|nice to have|a plus|un (?:plus|atout)|atouts?|facultati(?:f|ve)s?|souhaité(?:e|s|es)?)(?!\p{L})/iu;
const negatedRequirement = /\bnot\s+(?:an?\s+)?(?:required|mandatory)(?:\s+or\s+preferred)?\b/iu;
const negativePriority = /^(?:no|aucun(?:e)?)\s+.*\b(?:required|mandatory|requis(?:es)?|nécessaire|obligatoires?)\b|\b(?:not (?:preferred|necessary)|non requis(?:es)?|pas (?:obligatoire|requis(?:es)?|nécessaire))\b/iu;

const sections: [RegExp, Priority | "work" | "eligibility" | "other"][] = [
  [/^(?:required(?: (?:qualifications|requirements|skills|experience))?|(?:minimum|basic|essential) (?:qualifications|requirements|skills)|must[ -]haves?|compétences requises|exigences minimales|qualités requises(?: pour réussir dans ce rôle)?)$/iu, "Required"],
  [/^(?:preferred(?: (?:qualifications|requirements|skills|experience))?|desirable|nice[ -]to[ -]haves?|(?:compétences|qualifications) (?:souhaitées|appréciées)|atouts?)$/iu, "Preferred"],
  [/^(?:requirements|qualifications|skills|what you(?:['’]ll| will) bring|exigences|compétences|profil(?: recherché| du candidat)?)$/iu, "Unclear"],
  [/^(?:responsibilities|what you(?:['’]ll| will) do|duties|work described|missions|responsabilités)$/iu, "work"],
  [/^(?:eligibility|who can apply|admissibilité|éligibilité)$/iu, "eligibility"],
  [/^(?:about(?: us| the role)?|benefits|how to apply|application process|apply now|what we offer|avantages|comment postuler|emploi par mots[- ]clés|résumé de l['’]offre)$/iu, "other"],
];

const month = "(?:January|February|March|April|May|June|July|August|September|October|November|December|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)";
const day = "\\d{1,2}(?:st|nd|rd|th|er)?";
const date = String.raw`(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|(?:early[- ]|mid[- ]|late[- ])?(?:${day}\s+)?${month}(?:\s+${day}(?!\d)(?:,?\s+\d{4})?|\s+\d{4})?)`;
const range = new RegExp(String.raw`^(?:from\s+|du\s+|de\s+)?(${date})(?:\s*[–—-]\s*|\s+(?:to|through|until|au|à)\s+)(${date})(?=$|[\s.,;)])`, "iu");
const dateLead = new RegExp(String.raw`^(${date})(?=$|[\s.,;)])`, "iu");
const completeDate = new RegExp(`^(?:${date})$`, "iu");
const schedule: [DateField, RegExp][] = [
  ["deadline", /^(?:(?:the\s+)?(?:application|submission) deadline\s+(?:is\s+)?|applications?\s+(?:close(?:s)?|end(?:s)?|(?:is|are) due)\s+|(?:please\s+)?apply\s+(?:by|before|on)\s+|(?:la\s+)?date limite(?: de candidature)?\s+(?:est\s+)?|(?:les\s+)?candidatures\s+(?:clôturent|se terminent)\s+|(?:merci de\s+)?(?:candidater|postuler)\s+au plus tard\s+)(?:(?:on|by|le|before|avant(?: le)?)\s+)?/iu],
  ["start", /^(?:(?:the\s+)?internship\s+(?:starts?|begins?|will start|will begin)\s+|(?:le\s+)?stage\s+(?:commence|débute)\s+)(?:(?:on|in|en|le)\s+)?/iu],
  ["end", /^(?:(?:the\s+)?internship\s+(?:ends?|finishes?|will end|will finish)\s+|(?:le\s+)?stage\s+(?:se termine|prend fin)\s+)(?:(?:on|in|en|le)\s+)?/iu],
];
const periodLead = /^(?:(?:the\s+)?internship\s+(?:runs?|takes? place|is scheduled)\s+|(?:le\s+)?stage\s+se déroule\s+)/iu;
const joinedEnd = /^(?:,?\s+(?:and|et)\s+)(?:ends?|finishes?|se termine|prend fin)\s+(?:(?:on|in|en|le)\s+)?/iu;
const deadlineOptions = /^(?:(?:two\s+)?possible application deadlines are|deux dates limites de candidature (?:possibles )?sont)\s+/iu;
const alternativeDate = /^(?:\s+(?:or|ou)\s+)/iu;
const listedDate = /^(?:\s+(?:and|or|et|ou)\s+)/iu;
const unspecified = /^(?:not listed|not specified|unspecified|unknown|TBD|to be (?:determined|announced|confirmed)|non précisée?|à (?:déterminer|confirmer))\.?$/iu;

function visibleText(line: string) {
  return line.replace(/\[([^\]]+)\]\([^\n]*?\)/gu, "$1")
    .replace(/\*\*(\S(?:.*?\S)?)\*\*|__(\S(?:.*?\S)?)__/gu, "$1$2")
    .replace(/\\([\\~*_[\]#.+!|-])/gu, "$1");
}

function postingLine(original: string) {
  const line = original.trim();
  if (!line || line.startsWith("![") || line.startsWith("[![") || /^[-*_]{3,}$/u.test(line)) return;
  const heading = headingMarker.exec(line);
  const listItem = listMarker.exec(line);
  const content = line.slice((heading ?? listItem)?.[0].length ?? 0);
  const profile = heading?.[1] === "#" && /\[([^\[\]]+)\]\(([^()\s]+)\)$/u.exec(content);
  if (profile && profile.index > 0 && /\/companies\/[^/]+\/?$/u.test(profile[2].split(/[?#]/u)[0])) {
    const title = visibleText(content.slice(0, profile.index)).trim().replace(/\s+(?:at|chez|[|·–—-])$/iu, "").trimEnd();
    if (title) return { wording: title, heading, listItem, employer: visibleText(profile[1]).trim() };
  }
  const wording = visibleText(content).trim();
  if (wording) return { wording, heading, listItem };
}

function postingLines(text: string) {
  return text.split(/\r?\n/u).flatMap(line => {
    // Some job boards flatten an employer's heading and list into one paragraph.
    const heading = /\s+(qualités requises pour réussir dans ce rôle)\s*:?\s+(?=\p{L})/iu.exec(line);
    if (!heading) return [{ original: line, boilerplate: false }];
    const before = line.slice(0, heading.index);
    const rest = line.slice(heading.index + heading[0].length);
    const boilerplate = postingSentences(rest).find(sentence => employerBoilerplate.test(sentence));
    const boundary = boilerplate ? rest.indexOf(boilerplate) : rest.length;
    const qualifications = rest.slice(0, boundary).trimEnd();
    const items = qualifications.replace(/\s+(?=(?:[-•]\s+|Et vous ma[iî]trisez\b))/gu, "\n").split("\n");
    return [...[before, heading[1], ...items].map(original => ({ original, boilerplate: false })),
      ...(boilerplate ? [{ original: rest.slice(boundary), boilerplate: true }] : [])];
  });
}

function postingSentences(wording: string) {
  const sentences: string[] = [];
  let start = 0;
  for (const { index, 0: space } of wording.matchAll(/(?<=[.!?])\s+(?=\p{L})/gu)) {
    const prefix = wording.slice(start, index);
    const next = wording.slice(index + space.length);
    if (/\b(?:e\.g\.|i\.e\.|(?:Mr|Ms|Mrs|Dr|Prof)\.)$/iu.test(prefix)) continue;
    if (/\b(?:[A-Z]\.){2,}$/u.test(prefix)
      && !/^(?:You|We|They|Our|This|The|Candidates?|Applicants?|Interns?|Le|La|Les|Vous)\b/u.test(next)) continue;
    sentences.push(prefix);
    start = index + space.length;
  }
  sentences.push(wording.slice(start));
  return sentences;
}

function postingSection(wording: string) {
  const title = wording.replace(/\s*:\s*$/u, "");
  return sections.find(([pattern]) => pattern.test(title))?.[1];
}

export function isPostingSectionHeading(wording: string) {
  return postingSection(wording) !== undefined;
}

export function postingEvidenceLines(text: string) {
  return postingLines(text).flatMap(({ original }) => {
    const line = postingLine(original);
    if (!line) return [];
    if (line.employer) return [line.wording, line.employer];
    return line.heading || line.listItem ? [line.wording] : postingSentences(line.wording);
  });
}

function labeledField(sentence: string) {
  const label = /^([^:]+):\s*(.+)$/u.exec(sentence);
  const field = label && fieldLabels.get(label[1].trim().toLowerCase());
  if (field && label) return { field, value: label[2] };
}

function statedPostingDates(sentence: string, label = labeledField(sentence)): [DateField, string][] | undefined {
  if (label?.field === "deadline" || label?.field === "start" || label?.field === "end") {
    if (unspecified.test(label.value)) return [];
    return datesAfter(label.field, label.value, alternativeDate, true);
  }

  const periodPrefix = periodLead.exec(sentence)?.[0];
  const period = label?.field === "period" ? label.value : periodPrefix && sentence.slice(periodPrefix.length);
  if (period) {
    const match = range.exec(period);
    if (match) return [["start", match[1]], ["end", match[2]]];
    if (label?.field === "period") return [];
  }

  const options = deadlineOptions.exec(sentence);
  if (options) return datesAfter("deadline", sentence.slice(options[0].length), listedDate);

  for (const [field, lead] of schedule) {
    const prefix = lead.exec(sentence);
    if (!prefix) continue;
    const rest = sentence.slice(prefix[0].length);
    const facts = datesAfter(field, rest, alternativeDate);
    const first = facts[0]?.[1];
    const joined = field === "start" && first && joinedEnd.exec(rest.slice(first.length));
    if (joined && first) facts.push(...datesAfter("end", rest.slice(first.length + joined[0].length), alternativeDate));
    return facts;
  }
}

function datesAfter(field: DateField, wording: string, connector: RegExp, allowLiteral = false): [DateField, string][] {
  const facts: [DateField, string][] = [];
  for (let rest = wording, match; (match = dateLead.exec(rest));) {
    const value = match[1];
    facts.push([field, value]);
    rest = rest.slice(value.length);
    const next = connector.exec(rest);
    if (!next) break;
    rest = rest.slice(next[0].length);
  }
  if (!facts.length && allowLiteral) facts.push([field, wording]);
  return facts;
}

export function isCitedPostingDate(wording: string, field: DateField, quote: string) {
  return completeDate.test(quote) && postingSentences(wording).some(sentence =>
    statedPostingDates(sentence)?.some(([kind, date]) => kind === field && date === quote));
}

export function reviewPosting(text: string): PostingReview {
  const review: PostingReview = {
    deadline: "", start: "", end: "", role: "", employer: "", work: "", eligibility: "", requirements: [], dateConflicts: [],
  };
  const dates = { deadline: new Set<string>(), start: new Set<string>(), end: new Set<string>() };

  let section: typeof sections[number][1] | undefined;
  let headingEmployer = "";
  for (const { original, boilerplate } of postingLines(text)) {
    const line = postingLine(original);
    if (!line) continue;
    const { wording, heading, listItem } = line;
    if (boilerplate) {
      section = "other";
      continue;
    }
    const category = !listItem && postingSection(wording);
    if (category) {
      section = category;
      continue;
    }
    if (heading) {
      if (!review.role && heading[1].length === 1 && /\b(?:intern|stagiaire|stage)\b/iu.test(wording)
        && !/^(?:about|apply|our|looking|à propos|postuler)\b/iu.test(wording)) {
        review.role = wording;
        headingEmployer = line.employer ?? "";
      }
      section = undefined;
      continue;
    }
    if (listItem && (section === "Required" || section === "Preferred" || section === "Unclear")) {
      review.requirements.push({ wording, priority: statedPostingPriority(wording) ?? section });
      continue;
    }

    // Treat each sentence in prose as a candidate so dates and adjacent requirements stay separate.
    for (const sentence of postingSentences(wording)) {
      const label = labeledField(sentence);
      if (label && (label.field === "role" || label.field === "employer"
        || label.field === "work" || label.field === "eligibility")) {
        review[label.field] ||= label.value;
        continue;
      }
      const facts = statedPostingDates(sentence, label);
      if (facts) {
        for (const [field, date] of facts) dates[field].add(date);
        continue;
      }

      const explicitPriority = statedPostingPriority(sentence);
      if (section === "work" || section === "eligibility") {
        review[section] = [review[section], sentence].filter(Boolean).join("\n");
        if (explicitPriority === "Required" || explicitPriority === "Preferred") {
          review.requirements.push({ wording: sentence, priority: explicitPriority });
        }
        continue;
      }
      if (section === "other") continue;
      const priority = explicitPriority ?? section;
      if (priority) review.requirements.push({ wording: sentence, priority });
    }
  }

  review.employer ||= headingEmployer;
  for (const field of dateFields) {
    if (dates[field].size === 1) review[field] = dates[field].values().next().value ?? "";
    if (dates[field].size > 1) review.dateConflicts.push(field);
  }
  return review;
}

export function statedPostingPriority(wording: string): Priority | undefined {
  if (negativePriority.test(wording)) return "Unclear";
  const affirmative = wording.replace(negatedRequirement, "");
  const preferred = preferredWording.test(affirmative);
  const required = requiredWording.test(affirmative);
  if (affirmative !== wording) return preferred && !required ? "Preferred" : "Unclear";
  if (preferred && required) return "Unclear";
  if (preferred) return "Preferred";
  if (required) return "Required";
}
