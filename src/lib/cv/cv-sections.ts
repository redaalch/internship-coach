import type { Attribution, ExperienceMethod } from "./experience.ts";
import { looksLikeDate, looksLikeRole, sectionGroups, type CvEntryKind } from "./cv-entry-groups.ts";

export const sectionTitles = {
  contact: "Contact",
  summary: "Profile",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  skills: "Technical Skills",
  languages: "Languages",
  interests: "Interests",
  certifications: "Certifications",
  awards: "Awards",
  publications: "Publications",
  activities: "Activities",
  references: "References",
  other: "Additional information",
  unsorted: "Unsorted",
} as const;

export type SectionKind = keyof typeof sectionTitles;
type CvDetail = "technologies" | "recognition" | "activityReferences" | "roleContext";
export type SectionItem = { wording: string; attribution?: Attribution; entry?: CvEntryKind; detail?: CvDetail };
export type CvSection = { kind: SectionKind; title: string; items: SectionItem[] };
type SectionTitle = Pick<CvSection, "kind" | "title">;

const aliases: Record<SectionKind, string[]> = {
  contact: ["contact", "contacts", "contact info", "contact information", "contact details", "contactez moi", "personal information", "personal details", "coordonnees", "informations personnelles", "etat civil"],
  summary: ["profile", "profil", "profil professionnel", "professional profile", "summary", "professional summary", "professional expertise", "profile summary", "profile overview", "career summary", "summary of experience", "summary of qualifications", "about me", "about", "objective", "career objective", "resume summary", "presentation", "objectif", "objectifs", "objectif professionnel", "accroche", "a propos"],
  experience: ["experience", "experiences", "professional experience", "professional experiences", "experience professionnelle", "experiences professionnelles", "experience de travail", "parcours professionnel", "career history", "career progression", "career snapshots", "professional background", "work experience", "work experiance", "relevant experience", "work history", "employment history", "employment", "employment summary", "experience summary", "internships", "stage", "stages", "research experience", "teaching experience", "professional activities"],
  projects: ["projects", "project experience", "selected projects", "personal projects", "technical projects", "academic projects", "work samples", "projet", "projets", "projets techniques", "projets personnels", "projets academiques", "realisations", "portfolio"],
  education: ["education", "education certifications", "education and certifications", "education and skills", "education and training", "academic background", "academic qualifications", "academic credentials", "educational details", "educational qualifications", "qualifications", "formation", "formations", "formation cursus", "diplomes", "parcours academique", "etudes", "formation academique", "diplomes et formations", "formations et diplomes"],
  skills: ["skills", "technical skills", "technical expertise", "areas of expertise", "technical competencies", "technical proficiencies", "core skills", "core competencies", "key skills", "skills summary", "soft skills", "professional skills", "skills and tools", "skills and interests", "technical skills and interests", "tools", "tools and technologies", "technologies", "programming", "programming languages", "web languages", "software", "software skills", "competences", "competences techniques", "competences professionnelles", "competences informatiques", "competences et centres d interet", "savoir faire", "informatique", "logiciels", "outils", "techniques"],
  languages: ["languages", "language skills", "spoken languages", "languages and interests", "langues", "competences linguistiques", "langues parlees"],
  interests: ["interests", "hobbies", "hobbies and interests", "personal interests", "centres d interet", "centre d interet", "centres d interets", "loisirs", "interets"],
  certifications: ["certifications", "certificates", "certifications and professional training", "professional trainings and certifications", "licences and certifications", "licenses and certifications", "certificats", "certificats et formations"],
  awards: ["awards", "honors", "honours", "honors and awards", "awards and honors", "achievements", "accomplishments", "professional accomplishments", "distinctions", "prix et distinctions"],
  publications: ["publications", "publications scientifiques", "selected publications", "research publications", "articles scientifiques"],
  activities: ["activities", "competitions and activities", "extracurricular activities", "volunteering", "volunteer experience", "community service", "benevolat", "engagement associatif", "vie associative", "activites", "activites extra scolaires", "activites extrascolaires"],
  references: ["references", "professional references", "references professionnelles"],
  other: ["additional information", "personal qualities", "qualites", "informations complementaires", "divers", "information"],
  unsorted: [],
};

type SourceLine = { wording: string; attribution?: Attribution };
const headings = new Map(Object.entries(aliases).flatMap(([kind, names]) =>
  names.map(name => [name, kind as SectionKind] as const)));
const compactHeadings = new Map(Array.from(headings, ([title, kind]) => [title.replaceAll(" ", ""), kind]));
const skillSubheadings = new Set(["programming", "programming languages", "software", "tools", "tools and technologies", "technologies", "logiciels", "outils"]);
const skillTerms = /\b(?:python|javascript|typescript|java|sql|html|css|react|docker|git|excel|linux|ruby|pandas|scala|kotlin|matlab|swift)\b|C\+\+|C#|\.NET/giu;
const bullets = /^(?:[•●▪◦‣·∙■–—-]\s*|[+*]\s+|\(?\d{1,2}[.)]\s+)/u;
const detachedBullet = /^[•●▪◦‣∙■]$/u;
const lettersOrNumbers = /[\p{L}\p{N}]/u;
const lower = /^\p{Ll}/u;
const email = /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/iu;
const standaloneEmail = /^(?:(?:e-?mail|courriel)\s*[:：]\s*)?[\w.+-]+@[\w.-]+\.[a-z]{2,}$/iu;
const nameLabel = /^(?:full name|name|nom complet|nom)\s*[:：]\s*\p{L}/iu;
const nameWord = /^(?:\p{Lu}\p{L}*(?:[-’']\p{L}+)*|de|du|des|del|van|von|el|al)$/u;
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const action = /^(?:built|developed|designed|implemented|tested|created|managed|led|organized|assisted|supported|analyzed|maintained|wrote|prepared|coordinated|calibrated|improved|documented|deployed|participation|creation|developpement|developpe|mise en place|mis en place|realisation|realise|gestion|redaction|conception|analyse|cree|teste|documente)(?:\s|$)/u;
const workDescription = /^(?:responsible for|involved in|was (?:involved in|responsible for)|worked|working in|combined|contributed|provided|refined|handled|collaborated|used|performed|conducted|participated|interacted|reviewed|facilitated|helped|monitored|oversaw|accompagne|supervise|assure|effectue|contribue|redige|collabore|suivi (?:de|des|du|d)|maintenance (?:de|des|du|d))\b/u;

function normalized(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function titleKey(text: string) {
  return normalized(text.replace(/^\d{1,2}[.)]\s+/u, "").replace(/\s*&\s*/gu, " and "));
}

export function contributionSpeaker(text: string) {
  const value = normalized(text);
  if (/^(?:my teammates?|my colleague|mon (?:coequipier|collegue)|ma (?:coequipiere|collegue)|my team|mon equipe)\b/u.test(value)) return "others";
  if (/^(?:i|j ai|je|moi)\b/u.test(value)) return "own";
  if (/^(?:we|nous|on a|notre equipe)\b/u.test(value)) return "team";
}

export function contributionSection(kind: SectionKind) {
  return kind === "experience" || kind === "projects" || kind === "activities";
}

export function sectionItemDetail(kind: SectionKind, wording: string): CvDetail | undefined {
  if (contributionSection(kind) && /^(?:technologies(?: utilis[eé]es)?|tools and technologies|outils(?: utilis[eé]s)?|environnement techniques?|technical environment)\s*[:：]/iu.test(wording.trim())) {
    return "technologies";
  }
  if (kind === "experience" && /^(?:description(?: du poste| du projet)?|project description|role context)\s*[:：]/iu.test(wording.trim())) {
    return "roleContext";
  }
  if (kind !== "activities") return;
  const text = normalized(wording);
  if (/^(?:received|earned|awarded|obtained|recu|obtenu)\b/u.test(text)
    && /\b(?:participation certificate|certificate of participation|certificat de participation|attestation de participation)\b/u.test(text)) {
    return "recognition";
  }
  if (!wording.includes("\n") && /\|\s*(?:official (?:challenge|competition|event|hackathon)|(?:concours|defi|evenement) officiel)[.]?$/u.test(
    wording.trim().normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase(),
  )) return "activityReferences";
}

function listedHeading(key: string, printed: string) {
  const spaced = /^\p{L}(?: \p{L}){3,}$/u.test(key);
  const uppercase = /\p{Lu}/u.test(printed) && !/\p{Ll}/u.test(printed);
  return headings.get(key)
    ?? (spaced || uppercase ? compactHeadings.get(key.replaceAll(" ", "")) : undefined);
}

function headingKind(title: string) {
  const key = titleKey(title);
  return listedHeading(key, title)
    ?? (!contributionSpeaker(title) && !action.test(key) && !/[.!?]$/u.test(title) && key.split(" ").length <= 6
      && !/\b(?:certified|certificate|certification)\b/u.test(key) && !/^(?:ms|microsoft) project$/u.test(key)
      && ((/^\p{Lu}/u.test(title) && /\bproject$/u.test(key)) || /^projet (?:d equipe|de cours|de stage)\b/u.test(key))
      ? "projects" : undefined);
}

function headingAt(lines: readonly SourceLine[], index: number) {
  const wording = lines[index].wording.trim();
  if (lines[index].attribution || bullets.test(wording) && !/^\d/u.test(wording)) return;
  const marked = /^#{1,6}\s+/u.test(wording);
  const content = wording.replace(/^#{1,6}\s+/u, "");
  const [title, ...inline] = content.split(/\s*[:：]\s*|[ \t]{3,}/u);
  if (!marked && !inline.length && /[.!?]$/u.test(content)) return;
  let kind = headingKind(title.trim());
  if (kind === "summary" && !inline.length && titleKey(title) === "professional profile"
    && lines.slice(index + 1, index + 5).some((line, i) =>
      looksLikeRole(line.wording.trim()) && followedByDatedWork(lines, index + 1 + i, 15))) {
    kind = "experience";
  }
  if (inline.length && kind) {
    // The suffix is still source text, including any colons inside it.
    const separator = content.slice(title.length).match(/^(?:\s*[:：]\s*|[ \t]{3,})/u);
    const rest = content.slice(title.length + (separator?.[0].length ?? 0)).trim();
    return { kind, title: title.trim(), rest, lines: 1 };
  }
  const next = lines[index + 1];
  if (next && lettersOrNumbers.test(next.wording) && !/[.!?]$/u.test(next.wording) && !next.attribution && !inline.length) {
    const joined = title.trim() + " " + next.wording.trim().replace(/[:：]$/u, "");
    const wrapped = listedHeading(titleKey(joined), joined);
    if (wrapped) return { kind: wrapped, title: joined, rest: "", lines: 2 };
  }
  if (kind && !inline.length) return { kind, title: title.trim(), rest: "", lines: 1 };
  if (marked && lettersOrNumbers.test(content)) {
    return { kind: "other" as const, title: content.trim(), rest: "", lines: 1 };
  }
}

function profileLinks(text: string) {
  return text.split(/\s*[|•·]\s*/u).every(link =>
    /^(?:portfolio|github|linkedin|(?:https?:\/\/)?(?:www\.)?(?:github\.com\/[\w-]+|linkedin\.com\/in\/[\w%-]+)\/?)$/iu.test(link));
}

function standalonePhone(text: string) {
  const number = text.replace(/^(?:phone|mobile|t[eé]l(?:[eé]phone)?)\s*[.:：]?\s*/iu, "");
  if (!/^\+?\s*(?:\(\d{2,4}\)|\d)[\d .()-]*\d$/u.test(number)) return false;
  const length = number.replace(/\D/gu, "").length;
  return number.startsWith("+") ? length >= 10 && length <= 15 : length === 10;
}

function contactValue(wording: string) {
  const clean = wording.trim().replace(/^[^\p{L}\p{N}+(]+/u, "");
  if (standaloneEmail.test(clean)) return clean.match(email)?.[0].toLowerCase();
  if (standalonePhone(clean)) return clean.replace(/\D/gu, "");
}

function classifyHeader(lines: readonly SourceLine[]) {
  const fields = new Map<number, SectionKind>();
  const preamble: { index: number; text: string }[] = [];
  let contactTitle: string | undefined;
  let inOpeningSection = false;
  // A contact sidebar can interrupt a profile or education block in PDF reading order.
  for (let index = 0; index < Math.min(lines.length, 24); index++) {
    const text = lines[index].wording.trim();
    if (!lettersOrNumbers.test(text)) continue;
    const heading = headingAt(lines, index);
    if (!inOpeningSection && (heading?.kind === "summary" || heading?.kind === "education")) {
      inOpeningSection = true;
      index += heading.lines - 1;
      continue;
    }
    if (heading?.kind === "contact") contactTitle = heading.title;
    if (heading || lines[index].attribution) break;
    const clean = text.replace(/^[^\p{L}\p{N}+(]+/u, "");
    if (inOpeningSection) {
      if (standaloneEmail.test(clean) || standalonePhone(clean)) fields.set(index, "contact");
      continue;
    }
    if (preamble.length >= 8) break;
    const contact = profileLinks(clean) || standalonePhone(clean) || nameLabel.test(clean)
      || (email.test(clean) && !/[.!?]$/u.test(clean));
    if (!contact && (bullets.test(text) || contributionSpeaker(text))) break;
    preamble.push({ index, text });
    if (contact) fields.set(index, "contact");
  }

  const header = { fields, contactTitle };
  if (!fields.size && !contactTitle) return header;
  const nameIndex = preamble.findIndex(line => nameLabel.test(line.text) || !fields.has(line.index));
  const name = preamble[nameIndex];
  if (!name || looksLikeRole(name.text)) return header;
  const words = name.text.split(/\s+/u);
  const splitName = contactTitle && words.length === 1 && /^\p{Lu}{3,}$/u.test(name.text)
    && /^\p{Lu}{3,}$/u.test(preamble[nameIndex + 1]?.text ?? "");
  if (!(splitName || nameLabel.test(name.text) || (words.length >= 2 && words.length <= 5 && words.every(word => nameWord.test(word))))) return header;
  fields.set(name.index, "contact");
  if (splitName) fields.set(preamble[nameIndex + 1].index, "contact");

  const headlineIndex = preamble.findIndex((line, i) => i > nameIndex && !fields.has(line.index));
  const headline = preamble[headlineIndex];
  const next = preamble[headlineIndex + 1];
  if (!headline || looksLikeDate(next?.text ?? "") || headline.text.length > 110 || /[.!?]$/u.test(headline.text)) return header;
  const student = /\b(?:student|undergraduate|etudiante?|eleve)\b/u.test(normalized(headline.text));
  if (student || (!headline.text.includes("|") && looksLikeRole(headline.text))) fields.set(headline.index, "summary");
  return header;
}

function classifyOpeningProfile(lines: readonly SourceLine[], fields: Map<number, SectionKind>) {
  const openingBio = /^(?:experienced \p{L}+(?: \p{L}+){0,3} (?:offering|with)|over ?all \d+ years? of (?:professional )?experience|(?:etudiante?|eleve) en \d+(?:e|er)?|ingenieure? diplomee? (?:de|d)|en reconversion vers)\b/u;
  let start = 0;
  while (start < Math.min(lines.length, 24)) {
    if (headingAt(lines, start)) return;
    if (openingBio.test(normalized(lines[start].wording))) break;
    start++;
  }
  if (start >= Math.min(lines.length, 24)) return;
  const lead = lines.slice(Math.max(0, start - 5), start).findLastIndex(line => looksLikeRole(line.wording.trim()));
  if (lead >= 0) {
    const index = Math.max(0, start - 5) + lead;
    if (!fields.has(index) && !followedByDatedWork(lines, index)) fields.set(index, "summary");
  }
  for (let index = start; index < Math.min(lines.length, start + 80); index++) {
    const wording = lines[index].wording.trim();
    if (headingAt(lines, index) || lines[index].attribution
      || (looksLikeRole(wording) && followedByDatedWork(lines, index))) break;
    if (lettersOrNumbers.test(wording) && !fields.has(index) && !email.test(wording) && !standalonePhone(wording)) {
      fields.set(index, "summary");
    }
  }
}

function inferSection(text: string, method: ExperienceMethod): SectionKind {
  const key = normalized(text);
  if (method === "manual" || contributionSpeaker(text) || action.test(key)) return "experience";
  if (/^(?:b\s?sc|m\s?sc|bachelor(?:s)? (?:degree|of|in)|master(?:s)? (?:degree|of|in|en)|licence (?:en|de|professionnelle)|baccalaureat|doctorat (?:de|en)|ph d)\b/u.test(key)) {
    return "education";
  }
  if (email.test(text) && !/[.!?]$/u.test(text)) return "contact";
  if (/[,;|•]/u.test(text) && !/[.!?]$/u.test(text)) {
    const skills = text.match(skillTerms);
    if (skills && new Set(skills.map(skill => skill.toLowerCase())).size > 1) return "skills";
  }
  return "unsorted";
}

function followedByDatedWork(lines: readonly SourceLine[], index: number, lookahead = 6) {
  const [period, ...descriptions] = lines.slice(index + 1, index + lookahead)
    .map(line => line.wording.trim()).filter(line => lettersOrNumbers.test(line));
  return period && looksLikeDate(period) && /[–—-]|\b(?:to|au|present)\b/iu.test(period)
    && descriptions.some(line => bullets.test(line) || contributionSpeaker(line)
      || action.test(normalized(line)) || workDescription.test(normalized(line)));
}

function splitContributions(wording: string): string[] {
  const chunks: string[] = [];
  let current = "";
  let actor: ReturnType<typeof contributionSpeaker>;
  for (const { segment } of sentences.segment(wording)) {
    const next = contributionSpeaker(segment);
    if (current && next && next !== actor) {
      chunks.push(current.trim());
      current = "";
    }
    current += segment;
    actor = next ?? actor;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function sectionKey(section: SectionTitle) {
  return section.kind + ":" + titleKey(section.title).replaceAll(" ", "-");
}

export function groupCvSections(method: ExperienceMethod, lines: readonly SourceLine[], useLayoutCues = true): CvSection[] {
  const sections: CvSection[] = [];
  const header = useLayoutCues && method !== "manual" ? classifyHeader(lines) : undefined;
  if (header) classifyOpeningProfile(lines, header.fields);
  const recordedContacts = new Set<string>();
  const recordedContactRows = new Set<string>();
  let current: CvSection | undefined;
  let explicit = false;
  let blank = true;
  let pendingBullet = false;

  function select(kind: SectionKind, title: string = sectionTitles[kind]) {
    const key = sectionKey({ kind, title });
    const existing = sections.find(section => sectionKey(section) === key);
    if (existing) return existing;
    const section: CvSection = { kind, title, items: [] };
    sections.push(section);
    return section;
  }

  for (let index = 0; index < lines.length; index++) {
    let { wording, attribution } = lines[index];
    wording = wording.trim();
    if (!lettersOrNumbers.test(wording)) {
      if (!wording) {
        blank = true;
        pendingBullet = false;
      } else if (useLayoutCues && method === "pdf" && current && contributionSection(current.kind) && detachedBullet.test(wording)) {
        pendingBullet = true;
      }
      continue;
    }
    const carriedBullet = pendingBullet;
    pendingBullet = false;
    if (useLayoutCues && method === "pdf" && current?.kind !== "references" && !attribution) {
      const contact = contactValue(wording);
      if (recordedContactRows.has(wording) || (contact && recordedContacts.has(contact))) continue;
    }
    const heading = headingAt(lines, index);
    const withinSkills = explicit && current?.kind === "skills" && heading
      && (skillSubheadings.has(titleKey(heading.title)) || (heading.kind === "languages" && inferSection(heading.rest, method) === "skills"));
    const withinProjects = explicit && current?.kind === "projects" && heading
      && !headings.has(titleKey(heading.title))
      && (heading.kind === "projects" || /^#{2,6}\s/u.test(wording));
    const withinActivities = useLayoutCues && explicit && current?.kind === "activities" && /^#{2,6}\s/u.test(wording)
      && heading && !headings.has(titleKey(heading.title));
    const withinRoles = explicit && current?.kind === "experience" && heading?.rest
      && (titleKey(heading.title) === "stage" || titleKey(heading.title) === "internship");
    const technologyDetail = useLayoutCues && explicit && (current?.kind === "experience" || current?.kind === "projects")
      && heading?.kind === "skills" && heading.rest && /^(?:technologies|tools and technologies|outils)$/u.test(titleKey(heading.title));
    if (heading && !withinSkills && !withinProjects && !withinActivities && !withinRoles && !technologyDetail) {
      current = select(heading.kind, heading.title);
      index += heading.lines - 1;
      explicit = true;
      blank = true;
      if (!heading.rest) continue;
      wording = heading.rest;
    }

    const bullet = carriedBullet || bullets.test(wording);
    const text = wording.replace(bullets, "").trim();
    const actor = contributionSpeaker(text);
    const normalizedText = normalized(text);
    const isAction = action.test(normalizedText)
      || (useLayoutCues && explicit && current?.kind === "experience" && !lower.test(text) && workDescription.test(normalizedText));
    const previous = current?.items.at(-1);
    const headerKind = header?.fields.get(index);
    const sideContact = headerKind === "contact" && explicit;
    const role = !isAction && !actor && looksLikeRole(text);
    const pdfContinuation = useLayoutCues && method === "pdf" && previous?.attribution === "unclear"
      && !heading && !role && !looksLikeDate(text)
      && (lower.test(text) || (!blank
        && (/(?:[,;:]|\b(?:and|or|et|ou))$/u.test(previous.wording) || /[.!?]$/u.test(text) && text.split(/\s+/u).length >= 5)));
    const wraps = !headerKind && !bullet && !actor && !isAction && previous
      && (pdfContinuation || (!blank && lower.test(text)))
      && !/[.!?]$/u.test(previous.wording)
      && (previous.attribution === "unclear" || (previous.attribution === undefined && /[,;]$/u.test(previous.wording)));
    const continuing = current;
    const roleDate = current?.kind === "experience" && !blank && looksLikeDate(text)
      && current.items.at(-1)?.attribution === undefined;
    const nextIsDate = looksLikeDate(lines[index + 1]?.wording ?? "");
    const roleWithSignals = role && (text.includes("|") || nextIsDate);
    const unheadedRole = useLayoutCues && method !== "manual" && explicit && !heading && !bullet && role
      && (current?.kind === "education" || current?.kind === "skills" || current?.kind === "summary")
      && !/\b(?:degree|bachelor|master|licence|diplome)\b/u.test(normalizedText) && followedByDatedWork(lines, index);
    if (headerKind && !sideContact) current = select(headerKind, headerKind === "contact" ? header?.contactTitle : undefined);
    else if (unheadedRole) current = select("experience");
    else if (!current || (!explicit && !wraps && !roleDate)) current = select(roleWithSignals ? "experience" : inferSection(text, method));
    const section = sideContact ? select("contact", header?.contactTitle) : current;
    if (useLayoutCues && method === "pdf" && section.kind === "contact" && !attribution) {
      if (email.test(wording) || standalonePhone(wording)) recordedContactRows.add(wording);
      for (const part of wording.split(/[|•·;,\p{Co}]| {2,}/u)) {
        const contact = contactValue(part);
        if (contact) recordedContacts.add(contact);
      }
    }
    const last = section.items.at(-1);
    const detail = useLayoutCues && method !== "manual" ? sectionItemDetail(section.kind, text) : undefined;
    const roleMetadata = role && (!bullet || !useLayoutCues || method === "manual" || nextIsDate
      || /\b(?:19|20)\d{2}\s*[–—-]\s*(?:present|(?:19|20)\d{2})\b/iu.test(text));
    if (attribution) {
      section.items.push({ wording, attribution });
    } else if (detail && detail !== "technologies") {
      section.items.push({ wording: text, detail });
    } else if (wraps && last) {
      last.wording += " " + text;
    } else if (contributionSection(section.kind) && (bullet || actor || isAction || method === "manual")
      && !(section.kind === "experience" && (roleMetadata || looksLikeDate(text)))) {
      section.items.push(...splitContributions(text).map(part => ({ wording: part, attribution: "unclear" as const })));
    } else if (last && last.attribution === undefined && (section.kind !== "unsorted" || (!blank && section === continuing))) {
      last.wording += "\n" + wording;
    } else {
      section.items.push({ wording });
    }
    if (!sideContact) blank = false;
  }

  return sections;
}

export function groupEntryContributions(section: CvSection): CvSection {
  if (!contributionSection(section.kind)) return section;
  const items = sectionGroups(section.items).flatMap(({ heading, items }) => {
    if (!heading) return items;
    const grouped: SectionItem[] = [heading];
    for (const item of items) {
      const previous = grouped.at(-1);
      if (previous?.attribution === "unclear" && item.attribution === "unclear"
        && contributionSpeaker(previous.wording) === contributionSpeaker(item.wording)) {
        grouped[grouped.length - 1] = { ...previous, wording: previous.wording + "\n" + item.wording };
      } else {
        grouped.push(item);
      }
    }
    return grouped;
  });
  return { ...section, items };
}

export function moveSectionItem(sections: CvSection[], from: number, index: number, to: SectionTitle) {
  const item = sections[from].items[index];
  const key = sectionKey(to);
  let destination = sections.findIndex(section => sectionKey(section) === key);
  const next = sections.map((section, i) => i === from
    ? { ...section, items: section.items.filter((_, position) => position !== index) }
    : section);
  const moved = contributionSection(to.kind) && item.attribution === undefined
    ? { ...item, attribution: "unclear" as const }
    : item;
  if (destination < 0) destination = next.push({ ...to, items: [moved] }) - 1;
  else next[destination] = { ...next[destination], items: [...next[destination].items, moved] };
  return next.filter(section => section.items.length);
}

export function hasCvText(wording: string) {
  return lettersOrNumbers.test(wording);
}
