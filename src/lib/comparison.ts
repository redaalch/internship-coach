import type { ExperienceEntry } from "./cv/experience.ts";
import type { Requirement } from "./postings/posting.ts";

export const evidenceStatuses = {
  supported: "Supporting example available",
  clarify: "Needs clarification",
  missing: "No evidence provided",
} as const;
export type EvidenceStatus = keyof typeof evidenceStatuses;
export type Evidence = {
  wording: string;
  section: string;
  source: "Your work" | "Team or teammate contribution" | "Attribution unclear" | "Listed skill" | "Education or certification" | "Learning context";
};
export type ComparisonRow = Requirement & {
  status: EvidenceStatus;
  evidence: Evidence[];
  explanation: string;
  question?: string;
};

const terms = {
  frontend: /\b(?:front ?end|react(?:\.js)?|angular|vue(?:\.js)?|svelte)\b/u,
  backend: /\b(?:back ?end|node(?:\.js)?|express(?:\.js)?|django|spring boot|laravel|fastapi|flask)\b/u,
  sql: /\b(?:sql|mysql|postgres(?:ql)?|sqlite|mariadb|relational databases?|bases? de donnees relationnelles?)\b/u,
  nosql: /\b(?:nosql|mongodb|cassandra|dynamodb|firestore)\b/u,
  api: /\b(?:apis?|endpoints?|routes? (?:for|de)|routes?\b.*\b(?:node\.js|http|requests?|requetes?))\b/u,
  production: /\bproduction\b/u,
  rest: /\brest(?:ful)?\b/u,
  graphql: /\bgraphql\b/u,
  soap: /\bsoap\b/u,
  failures: /\b(?:failures?|bugs?|errors?|defauts?|erreurs?|echecs?|anomalies?)\b/u,
  automatedTests: /\b(?:unit tests?|automated (?:unit )?tests?|tests? (?:unitaires?|automatises?)|pytest)\b/u,
  signup: /\b(?:sign ?up|inscription|registration)\b/u,
  invalid: /\b(?:invalid\w*|incorrect\w*)\b/u,
  documentation: /\b(?:document\w*|consign\w*|redig\w*|manuals?|guides?|instructions?)\b/u,
  guide: /\b(?:guides?|manuals?)\b/u,
  troubleshooting: /\b(?:troubleshoot\w*|depann\w*)\b/u,
  support: /\b(?:support|assistance|help desk|service informatique)\b/u,
  email: /\b(?:e ?mails?|courriels?)\b/u,
  phone: /\b(?:phone|calls?|telephone|appels?)\b/u,
  duplicate: /\b(?:duplicat\w*|deduplicat\w*|doublons?)\b/u,
  spreadsheet: /\b(?:spreadsheets?|feuilles? de calcul|excel|google sheets)\b/u,
  survey: /\b(?:surveys?|questionnaires?|enquetes?)\b/u,
  customer: /\b(?:customers?|clients?|consommateurs?)\b/u,
  data: /\b(?:data|donnees?|surveys?|enquetes?|survey responses?|reponses?)\b/u,
  dashboard: /\b(?:dashboards?|tableaux? de bord)\b/u,
  macro: /\bmacros?\b/u,
  results: /\b(?:results?|findings?|resultats?)\b/u,
  french: /\b(?:french|francais)\b/u,
  english: /\b(?:english|anglais)\b/u,
  degree: /\b(?:degrees?|diplomes?|bac\+?\d|licences?|bachelor|master|bsc|msc|doctorat|phd)\b/u,
  computing: /\b(?:computer science|software engineering|informatique|genie logiciel)\b/u,
  ai: /\b(?:ai|ia|intelligence artificielle|artificial intelligence|llms?)\b/u,
} as const;

const actions = {
  build: /\b(?:build\w*|built|creat\w*|cree\w*|creer|construct\w*|develop\w*|implement\w*|design\w*|con(?:cu|cevoir)\w*|programm\w*|coded|ship\w*|ecri[tr]\w*)\b/u,
  test: /\b(?:test\w*|verify\w*|verif\w*|validat\w*|valide\w*)\b/u,
  document: /\b(?:document\w*|consign\w*|redig\w*|wrote|write|ecri[tr]\w*)\b/u,
  deploy: /\b(?:deploy\w*|deploi\w*|deplo[yi]\w*|host\w*|heberg\w*)\b/u,
  integrate: /\b(?:integrat\w*|integre\w*|integrer|connect\w*|connecte\w*)\b/u,
  present: /\b(?:present\w*|gave a talk|livre\w* une presentation)\b/u,
  analyze: /\b(?:analy[sz]\w*|clean(?:ed|ing)?|nettoy\w*|statistical analysis|pivot chart)\b/u,
  remove: /\b(?:remov\w*|deduplicat\w*|supprim\w*|elimin\w*)\b/u,
  respond: /\b(?:respond\w*|repli\w*|repon\w*|answer\w*|handled|trait\w*)\b/u,
  manage: /\b(?:manage\w*|gerer|gere\w*|administ\w*|maintain\w*|mainten\w*)\b/u,
} as const;

const namedTools = /(?<![\p{L}\p{N}])(?:react(?:\.js)?|angular|vue(?:\.js)?|svelte|node(?:\.js)?|express(?:\.js)?|django|spring boot|laravel|flask|fastapi|power bi|tableau|excel|python|typescript|javascript|java|php|ruby|docker|kubernetes|mongodb|postgres(?:ql)?|mysql|sqlite|sql|cassandra|aws|azure|gcp|linux|git(?:hub)?|pytest|html|css|c\+\+|c#)(?![\p{L}\p{N}])/gu;
const actionDetail = /\b(?:used|ran|set up|wrote|configured|migrat\w*|automat\w*|debug\w*|fixed|install\w*|utilis\w*|configur\w*|mis en place|corrig\w*)\b/u;
const authoredCode = /\b(?:write|writes|writing|written|wrote|ecri[tr]\w*)\s+(?:(?:an?|the|some|des|les|un|une|\d+)\s+)?(?:(?:automated|unit|integration|sql|python|node(?:\.js)?|sharing|rest|graphql|http|api)\s+){0,3}(?:tests?|queries|requetes?|scripts?|endpoints?|routes?|functions?|fonctions?)\b/u;
const quantifiedWork = /\b(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|deux|trois|quatre|cinq|sept|huit|neuf|dix)\s+(?:endpoints?|routes?|users?|utilisateurs?|tests?|rows?|lignes?|responses?|reponses?|records?|requests?|requetes?|bugs?|issues?)\b|\b\d+(?:[.,]\d+)?\s*%/u;
const negate = /\b(?:didn t|did not|haven t|have not|never|no experience|has no|without using|sans utiliser|aucune experience|jamais|(?:ne|n)(?:\s+\p{L}+){1,5}\s+pas)\b/u;
const learning = /\b(?:watch\w*|tutorials?|tutoriels?|read (?:about|the .*?documentation)|introductory .*?course|cours d initiation|suivi .*?(?:cours|formation))\b/u;
const intention = /\b(?:will|going to|plan(?:s|ned|ning)? to|want to|would like to|(?:compte|comptes|comptons|comptez|comptent) \p{L}+(?:er|ir|re)|prev(?:ois|oit|oyons|oyez|oient) de|(?:vais|va|allons|allez|vont) (?:(?:le|la|les|l|en|y) )?\p{L}+(?:er|ir|re)|(?:deploier|developper|implementer|tester)(?:ai|as|a|ons|ez|ont))\b/u;
const teammate = /^(?:(?:my|a|another|the) teammates?|(?:un|une|mon|ma) (?:coequipi\w*|collegue|binome))\b|\b(?:by (?:my|a) teammate|par (?:mon|ma|un|une) (?:coequipi\w*|binome|collegue))\b/u;
const shared = /^(?:we|our team|nous|notre equipe|l equipe)\b/u;
const mixedOwnership = /\b(?:while|but|whereas|and|mais|alors que|et) (?:my teammate|our team|we |a teammate|mon binome|ma coequipiere|mon coequipier|notre equipe|nous )/u;
const contributionOpening = /^(?:(?:i|je|j)\s+(?:(?:have|had|ai|avais)\s+)?)?(?:built|created|designed|implemented|tested|wrote|developed|documented|deployed|maintained|integrated|managed|led|calibrated|analyzed|configured|improved|organized|trained|prepared|ran|supported|contributed|developpe|concu|cree|teste|redige|documente|deploye|gere|organise|configure|analyse|maintenu|contribue|mis en place)\b/u;
const dateMinimum = /\b(?:at least|minimum|au moins|\d+\+? (?:years?|months?|ans|annees?|mois)|(?:one|two|three|four|five|un|une|deux|trois|quatre|cinq) (?:years?|months?|ans|annees?|mois))\b/u;
const ongoingStudy = /\b(?:in progress|expected|studying|currently|en cours|prevu\w*|en preparation|etudiant\w*)\b/u;
const stop = new Set(("and or the any are for have with using use that their they can must your this such like will plus about " +
  "experience skills skill knowledge strong modern preferred required apply equivalent proficiency ability familiarity including " +
  "les des une dans avec pour sur aux est ses lui que par qui plus maitrise connaissance capacite souhaitee informatique etc " +
  "language languages langages programmation moderne significant significative logiciels outils autres other similar " +
  "framework frameworks framework experience technologies projects project projets projet information years year months").split(" "));

const labels = {
  frontend: "frontend framework", backend: "backend framework", french: "French", english: "English",
  customer: "customer data", phone: "phone support", email: "email support", nosql: "NoSQL", sql: "relational databases",
} as const;
const questionTools = new Map([
  ["aws", "AWS"], ["azure", "Azure"], ["gcp", "Google Cloud"], ["power bi", "Power BI"], ["tableau", "Tableau"],
  ["python", "Python"], ["linux", "Linux"], ["mongodb", "MongoDB"], ["sql", "SQL"],
]);

function normalize(text: string) {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’'–—-]/gu, " ");
}

export function isContributionClaim(wording: string) {
  const text = normalize(wording).trim();
  return teammate.test(text) || shared.test(text) || mixedOwnership.test(text) || intention.test(text)
    || contributionOpening.test(text) || (negate.test(text) && Object.values(actions).some(action => action.test(text)));
}

function tools(text: string) {
  return new Set(Array.from(text.matchAll(namedTools), ([name]) => name.replace(/\.js$/u, "").replace(/^postgres$/u, "postgresql")));
}

export function unmentionedTool(requirement: string, experience: string) {
  const requested = tools(normalize(requirement));
  if (requested.size !== 1) return;
  const [name] = requested;
  if (tools(normalize(experience)).has(name)) return;
  return new Map([["aws", "AWS"], ["gcp", "Google Cloud"], ["api", "API"], ["sql", "SQL"], ["html", "HTML"],
    ["css", "CSS"], ["javascript", "JavaScript"], ["typescript", "TypeScript"], ["mongodb", "MongoDB"],
    ["postgresql", "PostgreSQL"], ["mysql", "MySQL"], ["power bi", "Power BI"], ["github", "GitHub"],
    ["php", "PHP"], ["sqlite", "SQLite"]]).get(name) ?? name[0].toUpperCase() + name.slice(1);
}

function keywords(text: string) {
  return new Set((text.match(/[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*/gu) ?? [])
    .filter(word => word.length >= 3 && !stop.has(word) && !/^\d/u.test(word)));
}

function matchingKeys<T extends string>(patterns: Record<T, RegExp>, text: string) {
  return (Object.keys(patterns) as T[]).filter(key => patterns[key].test(text));
}

const segments = new Intl.Segmenter(undefined, { granularity: "sentence" });
const coordinatedClauses = /\s*(?:[;,]\s*(?:(?:and|but|while|et|mais|alors que|tandis que)\s+)?|\s+(?:and|but|while|et|mais|alors que|tandis que)\s+)/iu;
const completedOpening = /^(?:i|we|my teammate|our team)\s+(?:built|wrote|ran|\p{L}+ed)\b|^(?:j|je|il|elle|nous|on)\s+(?:ai|a|avons|ont)\s+\p{L}+/u;

function completedPassages(wording: string) {
  const excludesWork = (text: string) => negate.test(text) || intention.test(text);
  if (!excludesWork(normalize(wording))) return [wording];

  // Keep verbatim clauses. A bare verb after a plan or negation can share that scope.
  let excluded = false;
  return wording.split(coordinatedClauses).map(clause => clause.trim()).filter(clause => {
    const text = normalize(clause);
    if (excludesWork(text)) {
      excluded = true;
      return false;
    }
    if (excluded && !completedOpening.test(text)) return false;
    excluded = false;
    return Boolean(clause);
  });
}

export function comparisonEvidence(entries: ExperienceEntry[]): Evidence[] {
  return entries.flatMap(entry => entry.sections.flatMap(section => {
    if (section.kind === "contact" || section.kind === "references") return [];
    return section.items.flatMap(item => item.wording.split(/\r?\n/u)
      .flatMap(line => Array.from(segments.segment(line), ({ segment }) => segment.trim()))
      .filter(Boolean).flatMap(completedPassages).map(wording => {
        const text = normalize(wording);
        let source: Evidence["source"] = "Attribution unclear";
        if (item.attribution === "others" || teammate.test(text)) source = "Team or teammate contribution";
        else if (learning.test(text)) source = "Learning context";
        else if (item.attribution === "own" && !shared.test(text) && !mixedOwnership.test(text)) source = "Your work";
        else if (section.kind === "skills" || section.kind === "languages" || item.detail === "technologies") source = "Listed skill";
        else if (section.kind === "education" || section.kind === "certifications") source = "Education or certification";
        return { wording, section: section.title, source };
      }));
  }));
}

function features(text: string) {
  const verbs = matchingKeys(actions, text);
  if (!verbs.includes("build") && authoredCode.test(text)) verbs.push("build");
  return {
    text, topics: matchingKeys(terms, text), actions: verbs, tools: tools(text), words: keywords(text),
  };
}

const conjunction = /\s+(?:and|et)\s+(?![^()]*\))/u;
const alternative = /\s+(?:or|ou)\s+(?![^()]*\))/u;

function requirementParts(wording: string) {
  return normalize(wording).split(conjunction).map(group => group.split(alternative)
    .map(text => ({ ...features(text), duration: dateMinimum.test(text) }))
    .filter(part => part.words.size || part.tools.size || part.topics.length))
    .filter(group => group.length);
}

export function describesPlannedWork(requirement: string, experience: string) {
  const parts = requirementParts(requirement);
  if (!parts.length) return false;
  for (const line of experience.split(/\r?\n/u)) {
    for (const { segment } of segments.segment(line)) {
      for (const clause of segment.split(coordinatedClauses)) {
        const text = normalize(clause);
        const intent = intention.exec(text);
        if (!intent || negate.test(text) || /\b(?:want to|would like to|if)\b/u.test(text)) continue;
        // Some French markers include the verb. English markers usually end just before it.
        const lead = intent[0].split(" ").at(-1) + " " + text.slice(intent.index + intent[0].length).trimStart().split(" ", 1)[0];
        const future = features(text);
        if (parts.every(group => group.some(part =>
          part.actions.length > 0 && part.actions.every(action => actions[action].test(lead)) &&
          (part.tools.size > 0 || part.topics.length > 0) &&
          [...part.tools].every(tool => future.tools.has(tool)) &&
          part.topics.every(topic => future.topics.includes(topic))))) return true;
      }
    }
  }
  return false;
}

type Part = ReturnType<typeof requirementParts>[number][number];
type Candidate = Evidence & ReturnType<typeof features> & { clauses: ReturnType<typeof features>[] };

function isToolOrTopicOnly(part: Part) {
  return !part.actions.length && (part.tools.size > 0 || part.topics.some(topic => ["frontend", "backend", "sql", "nosql", "french", "english"].includes(topic)));
}

function score(part: Part, candidate: Candidate) {
  const actionMatches = part.actions.filter(action => candidate.actions.includes(action));
  const topicMatches = part.topics.filter(topic => candidate.topics.includes(topic));
  const toolHits = [...part.tools].filter(tool => candidate.tools.has(tool)).length;
  const wordHits = [...part.words].filter(word => candidate.words.has(word)).length;
  const direct = Boolean(toolHits || topicMatches.length);
  // API work can be useful context for a backend requirement without proving framework experience.
  const relatedApi = part.topics.includes("backend") && candidate.topics.includes("api");
  const related = direct || relatedApi || wordHits >= (part.words.size === 1 ? 1 : 2);
  if (!related || (!part.tools.size && part.topics.length === 1 && topicMatches[0] === "data" && !actionMatches.length)) return;
  if (candidate.source === "Learning context" && !topicMatches.length &&
    part.topics.some(topic => topic === "api" || topic === "dashboard")) return;

  const genericExamples = /\b(?:comme|tel(?:le)?s? que|such as|including|etc)\b/u.test(part.text)
    || /\b(?:front ?end|back ?end|(?:bases? de donnees )?relationnelles?|relational databases?|nosql)(?: frameworks?)?\s*\(/u.test(part.text);
  const framework = part.topics.find(topic => topic === "frontend" || topic === "backend");
  const needsFramework = framework && (/\bframeworks?\b/u.test(part.text) ||
    (genericExamples && [...part.tools].some(tool => terms[framework].test(tool))));
  const hasFramework = framework && [...candidate.tools].some(tool => terms[framework].test(tool));
  const namedToolsCovered = !part.tools.size || (genericExamples
    ? toolHits > 0 || (needsFramework ? hasFramework : topicMatches.length > 0)
    : toolHits === part.tools.size);
  const topicsCovered = topicMatches.length === part.topics.length;
  const verbsCovered = actionMatches.length === part.actions.length;
  const didWork = candidate.actions.length > 0 || actionDetail.test(candidate.text);
  const documentedDegree = candidate.source === "Education or certification" && part.topics.includes("degree") && !ongoingStudy.test(candidate.text);
  const listedFamiliarity = candidate.source === "Listed skill" && isToolOrTopicOnly(part) && /\b(?:familiar\w*|knowledge|connaissance)\b/u.test(part.text);
  const verifiedWork = candidate.source === "Your work" && didWork;
  const groundedSubject = part.tools.size > 0 || part.topics.length > 0 || (part.words.size >= 2 && wordHits === part.words.size);
  // When different actions have different objects, check them within their own clause.
  // “I built a dashboard and tested the API” is evidence of testing the API.
  const scoped = candidate.clauses;
  const actionsOnSubject = scoped.length < 2 || !part.actions.length || scoped.some(clause =>
    part.actions.every(action => clause.actions.includes(action))
    && part.topics.every(topic => clause.topics.includes(topic))
    && (!part.tools.size || [...part.tools].some(tool => clause.tools.has(tool))));
  const supported = actionsOnSubject && !part.duration && namedToolsCovered && (!needsFramework || hasFramework)
    && topicsCovered && verbsCovered && groundedSubject &&
    (verifiedWork || documentedDegree || listedFamiliarity);
  const status: EvidenceStatus = supported ? "supported"
    : ["Team or teammate contribution", "Learning context"].includes(candidate.source) ? "missing"
    : "clarify";
  const scope = supported && verifiedWork && quantifiedWork.test(candidate.text) ? 2 : 0;
  return { candidate, status, direct, rank: toolHits * 5 + topicMatches.length * 3 + actionMatches.length * 2 + wordHits + scope };
}

const statusRank = { supported: 2, clarify: 1, missing: 0 };
type Hit = NonNullable<ReturnType<typeof score>>;

function nextQuestion(part: Part | undefined, hit: Hit | undefined) {
  if (!part) return "What is one example from a project, course, or job that you could add?";
  if (part.duration) return "How long did you personally do this work?";
  const candidate = hit?.candidate;
  const [namedTool] = part.tools;
  const tool = part.tools.size === 1 ? questionTools.get(namedTool) : undefined;
  if (part.topics.includes("api") && part.actions.includes("build") &&
    candidate?.source === "Your work" && /\broutes?\b/u.test(candidate.text) && !candidate.topics.includes("api")) {
    return "What request did your route handle, and what did it return?";
  }
  const language = part.topics.find(topic => (topic === "french" || topic === "english") && !candidate?.topics.includes(topic));
  if ((language === "french" || language === "english") && part.actions.includes("present")) {
    return `What have you presented in ${labels[language]}, if anything?`;
  }
  if (part.actions.includes("deploy") && tool) return `What did you personally deploy to ${tool}, if anything?`;
  if (part.actions.includes("build") && part.topics.includes("dashboard")) {
    return `What dashboard, if any, did you build${tool ? ` in ${tool}` : ""}?`;
  }
  if (part.actions.includes("analyze") && part.topics.includes("customer")) return "What customer data, if any, have you analyzed?";
  if (part.topics.includes("backend")) return "Which backend feature, if any, did you personally implement?";
  if (part.topics.includes("frontend")) return "Which frontend feature, if any, did you personally build?";
  if (part.topics.includes("api")) {
    if (part.actions.includes("test")) return "Which endpoints did you personally test?";
    if (!candidate) return `What API, if any, have you built${tool ? ` with ${tool}` : ""}?`;
    return "Which part of the API did you personally build or integrate?";
  }
  if (part.topics.includes("degree")) return "What qualification did you complete, if any?";
  const missing = part.topics.find(topic => topic in labels && !hit?.candidate.topics.includes(topic));
  if (missing && missing in labels) {
    const subject = labels[missing as keyof typeof labels];
    return `What experience, if any, do you have with ${subject}?`;
  }
  return hit?.candidate.source === "Attribution unclear" || hit?.candidate.source === "Team or teammate contribution"
    ? "Which part of this work did you personally complete?"
    : "What did you personally do that addresses this requirement?";
}

function assess(requirement: Requirement, candidates: Candidate[]): ComparisonRow {
  const parts = requirementParts(requirement.wording);
  const context = new Set<Candidate>();
  const matches = parts.map(group => {
    let best: { part: Part; hit?: Hit } = { part: group[0] };
    for (const part of group) {
      for (const candidate of candidates) {
        const hit = score(part, candidate);
        if (hit && (!best.hit || statusRank[hit.status] > statusRank[best.hit.status]
          || (hit.status === best.hit.status && hit.rank > best.hit.rank))) best = { part, hit };
      }
    }
    if (best.hit?.status !== "supported") {
      // Show the teammate who actually did the requested work alongside a partial personal example.
      const team = candidates.filter(item => item.source === "Team or teammate contribution")
        .map(candidate => score(best.part, candidate))
        .filter((hit): hit is Hit => Boolean(hit?.direct &&
          best.part.actions.every(action => hit.candidate.actions.includes(action))))
        .sort((a, b) => b.rank - a.rank)[0];
      if (team) context.add(team.candidate);
    }
    return best;
  });
  const unresolved = matches.find(({ hit }) => hit?.status !== "supported");
  const found = matches.flatMap(({ hit }) => hit ? [hit] : []);
  const status = matches.length && !unresolved ? "supported"
    : found.some(hit => hit.status !== "missing") ? "clarify" : "missing";
  const evidence = Array.from(new Set([...found.map(hit => hit.candidate), ...context]), ({ wording, section, source }) =>
    ({ wording, section, source }));
  let explanation = "Your confirmed experience has no example for this requirement.";
  if (status === "supported") {
    explanation = evidence.every(item => item.source === "Listed skill")
      ? "Your CV lists the skill the employer asks you to know."
      : "Your confirmed experience covers this requirement.";
  } else if (evidence.some(item => item.source === "Team or teammate contribution")) {
    explanation = found.some(hit => hit.status === "supported")
      ? "Your work supports part of this requirement. The comparison also shows related work by your team or teammate."
      : "The related example credits your team or teammate.";
  } else if (status === "clarify") {
    explanation = found.some(hit => hit.status === "supported")
      ? "Your example covers part of this requirement. Another part needs more detail."
      : "Your CV includes a related example. A detail about your work could clarify what it supports.";
  } else if (evidence.length) {
    explanation = "The related example describes learning or preparation.";
  }
  return { ...requirement, status, evidence, explanation,
    ...(status === "supported" ? {} : { question: nextQuestion(unresolved?.part, unresolved?.hit) }) };
}

export function compareExperience(requirements: Requirement[], evidence: Evidence[]): ComparisonRow[] {
  const candidates = evidence.map(item => {
    const text = normalize(item.wording);
    const segments = text.split(/(?:[,;]|\s+(?:and|et|but|mais)\s+)/u);
    const clauses = segments.length > 1 ? segments.map(features)
      .filter(clause => clause.actions.length || actionDetail.test(clause.text)) : [];
    return { ...item, ...features(text), clauses };
  });
  return requirements.filter(row => row.wording.trim()).map(requirement => assess(requirement, candidates));
}
