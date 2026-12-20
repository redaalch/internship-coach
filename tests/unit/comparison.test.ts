import assert from "node:assert/strict";
import test from "node:test";
import { compareExperience, comparisonEvidence } from "../../src/lib/comparison.ts";
import { cvDocument } from "../../src/lib/cv/cv-preview.ts";
import { reviewPosting, samePostingSource } from "../../src/lib/postings/posting.ts";
import type { ExperienceEntry } from "../../src/lib/cv/experience.ts";
import { restoreExperience } from "../../src/lib/cv/experience.ts";
import type { PostingSession } from "../../src/lib/guest-session.ts";
import { emptyPosting, postingKey, readPostingSession, writeSession } from "../../src/lib/guest-session.ts";

const team = "My teammate built the API.";
const own = "I tested six endpoints and documented failures.";
const person: ExperienceEntry = { method: "paste", original: "old uncorrected wording", sections: [
  { kind: "contact", title: "Contact", items: [{ wording: "Alex Marlow\nalex@example.test" }] },
  { kind: "projects", title: "Projects", items: [{ wording: "Sensor lab", entry: "project" },
    { wording: own, attribution: "own" }, { wording: team, attribution: "others" }] },
] };

test("compares confirmed wording, preserves priority, and shows who built the API", () => {
  const evidence = comparisonEvidence([person]);
  assert.equal(evidence.length, 3);
  const requirements = ["Test API endpoints and document failures.", "Build an API.", "Experience with Docker."];
  const rows = compareExperience(requirements.map(wording => ({ wording, priority: "Required" })), evidence);
  assert.deepEqual(rows.map(row => row.wording), requirements);
  assert.deepEqual(rows.map(row => row.status), ["supported", "clarify", "missing"]);
  assert.equal(rows[0].evidence[0].wording, own);
  assert.ok(rows[1].evidence.some(item => item.wording === team && item.source === "Team or teammate contribution"));
  assert.ok(rows[1].question);
  assert.deepEqual(rows[2].evidence, []);
  assert.ok(rows.every(row => row.priority === "Required"));
  assert.equal(compareExperience([], evidence).length, 0);
});

test("mixed attribution and a specific API technology require confirmation", () => {
  const changed = structuredClone(person);
  changed.sections[1].items = [{ wording: "I tested endpoints while my teammate built the API.", attribution: "own" }];
  const [mixed] = compareExperience([{ wording: "Build an API.", priority: "Required" }], comparisonEvidence([changed]));
  assert.notEqual(mixed.status, "supported");
  changed.sections[1].items = [{ wording: "I built a SOAP API.", attribution: "own" }];
  const [rest] = compareExperience([{ wording: "Build a REST API.", priority: "Required" }], comparisonEvidence([changed]));
  assert.notEqual(rest.status, "supported");
});

function compareText(requirements: string[], personal: string, teammate = "") {
  const entry = structuredClone(person);
  entry.sections[1].items = [{ wording: personal, attribution: "own" }, { wording: teammate, attribution: "others" }];
  return compareExperience(requirements.map(wording => ({ wording, priority: "Required" })), comparisonEvidence([entry]));
}

test("future deployment in English or French does not support a deployment requirement", () => {
  for (const sentence of [
    "I will deploy the service to AWS next month",
    "Je vais déployer le service sur AWS le mois prochain",
    "Je déploierai le service sur AWS le mois prochain.",
    "I will build the service and deploy it to AWS.",
  ]) {
    for (const row of compareText(["Build the service.", "Deploy the service to AWS."], sentence)) {
      assert.equal(row.status, "missing", sentence);
      assert.deepEqual(row.evidence, []);
    }
  }
});

test("quotes only the completed clause when plans or negation are in the same sentence", () => {
  for (const [sentence, completed] of [
    ["I built a Python API and plan to deploy it to AWS", "I built a Python API"],
    ["J’ai développé une API Python et je vais la déployer sur AWS", "J’ai développé une API Python"],
    ["I built a Python API, but I did not deploy it to AWS.", "I built a Python API"],
    ["J’ai développé une API Python mais je ne l’ai pas déployée sur AWS.", "J’ai développé une API Python"],
    ["I haven’t deployed to AWS, but I built a Python API.", "I built a Python API."],
  ]) {
    const [api, deployment] = compareText(["Build a Python API.", "Deploy to AWS."], sentence);
    assert.equal(api.status, "supported", sentence);
    assert.deepEqual(api.evidence.map(item => item.wording), [completed], sentence);
    assert.equal(deployment.status, "missing", sentence);
    assert.deepEqual(deployment.evidence, []);
  }
});

test("keeps the French framework requirement and credits the two contributors separately", () => {
  const wording = "Expérience avec des frameworks Frontend (React, Angular, Vue.js) et Backend (Node.js, Django, Spring Boot, etc.).";
  const posting = reviewPosting("# Développeur full stack – Tanger, LOGICIEL LAB\n\n## Profil\n- " + wording);
  const entry = structuredClone(person);
  const frontend = "I built a React dashboard.";
  const api = "My teammate built the Node.js API.";
  entry.sections[1].items = [{ wording: frontend, attribution: "own" }, { wording: own, attribution: "own" },
    { wording: api, attribution: "others" }];
  const [row] = compareExperience(posting.requirements, comparisonEvidence([entry]));
  assert.equal(row.wording, wording);
  assert.equal(row.priority, "Unclear");
  assert.equal(row.status, "clarify");
  assert.deepEqual(row.evidence.map(({ wording, source }) => [wording, source]), [
    [frontend, "Your work"], [own, "Your work"], [api, "Team or teammate contribution"],
  ]);
  assert.equal(row.question, "Which backend feature, if any, did you personally implement?");
});

test("distinguishes an API route with a described request from an unfinished description", () => {
  const requirement = ["Node.js API development"];
  const [brief] = compareText(requirement, "I wrote a Node.js sharing route.");
  assert.equal(brief.status, "clarify");
  assert.equal(brief.question, "What request did your route handle, and what did it return?");
  const detailed = "I wrote a Node.js sharing route that handled POST requests and returned a signed share link.";
  const [described] = compareText(requirement, detailed);
  assert.equal(described.status, "supported");
  assert.equal(described.evidence[0].wording, detailed);
  assert.notEqual(compareText(requirement, "I wrote a Node.js guide about the API.")[0].status, "supported");
});

test("recognizes authored tests and treats a presentation in another language as related evidence", () => {
  const authored = "I wrote automated unit tests in pytest.";
  const presented = "I presented our marketing-class findings in English.";
  const [tests, presentation] = compareText(
    ["Écrire des tests unitaires automatisés.", "Présenter les résultats en français."], authored + " " + presented);
  assert.equal(tests.status, "supported");
  assert.equal(tests.evidence[0].wording, authored);
  assert.equal(presentation.status, "clarify");
  assert.equal(presentation.evidence[0].wording, presented);
  assert.match(presentation.question ?? "", /presented.*in French/i);
});

test("keeps a more specific confirmed example and separates a tool mention from using it", () => {
  const detail = "I tested six endpoints.";
  const [testing] = compareText(["Test API endpoints."], "I tested API endpoints. " + detail);
  assert.equal(testing.status, "supported");
  assert.equal(testing.evidence[0].wording, detail);
  const [building] = compareText(["Build an API."], "I built an admin page and used a public API.");
  assert.notEqual(building.status, "supported");
});

test("a planned dashboard and a course title do not provide evidence of implementation", () => {
  const [dashboard, python] = compareText(["Build a dashboard in Tableau.", "Développer une API en Python."],
    "I plan to build a dashboard in Tableau. Completed an introductory Python course.");
  for (const row of [dashboard, python]) {
    assert.equal(row.status, "missing");
    assert.deepEqual(row.evidence, []);
  }
  assert.equal(dashboard.question, "What dashboard, if any, did you build in Tableau?");
  assert.equal(python.question, "What API, if any, have you built with Python?");
});

test("accepts a different framework when the posting gives examples and keeps explicit tools distinct", () => {
  const [generic, specific, incidental] = compareText([
    "Experience with frontend frameworks (React, Angular, Vue.js).",
    "Frontend development with React.",
    "Experience with backend frameworks (Node.js, Django, Spring Boot).",
  ], "I built a Svelte dashboard. I developed a backend with TypeScript.");
  assert.equal(generic.status, "supported");
  assert.notEqual(specific.status, "supported");
  assert.notEqual(incidental.status, "supported");
});

test("the printable CV uses confirmed edits, keeps contact details and excludes teammate and unassigned work", () => {
  const edited = structuredClone(person);
  edited.sections[1].items.push({ wording: "Our team researched the sensors.", attribution: "unclear" });
  const document = cvDocument([edited]);
  assert.equal(document.name, "Alex Marlow");
  assert.equal(document.contact, "alex@example.test");
  assert.deepEqual(document.sections[0].groups, [{ heading: "Sensor lab", lines: [own] }]);
  assert.deepEqual(cvDocument([]).sections, []);
});

test("restores dated headings in older drafts without replaying the source or overwriting edits", () => {
  const corrected = "I verified twelve records.";
  const draft: ExperienceEntry = { method: "pdf", original: "I planned to export twenty records.", groupingVersion: 6, sections: [
    { kind: "projects", title: "Projects", items: [
      { wording: "Museum inventory\nCourse project, Autumn 2025" },
      { wording: corrected, attribution: "own" },
      { wording: "Shoreline map\nGIS practicum, Spring 2025" },
      { wording: "I checked the coordinates.", attribution: "own" },
      { wording: "I plan to publish the map.", attribution: "own" },
    ] },
  ] };
  assert.deepEqual(cvDocument([restoreExperience(draft)]).sections[0].groups, [
    { heading: "Museum inventory", metadata: ["Course project, Autumn 2025"], lines: [corrected] },
    { heading: "Shoreline map", metadata: ["GIS practicum, Spring 2025"], lines: ["I checked the coordinates."] },
  ]);
});

test("a failed session write cannot resurrect an older confirmation on another screen", () => {
  const value: PostingSession = { ...emptyPosting, text: "Most recent correction" };
  let full = true;
  let stored = JSON.stringify({ ...emptyPosting, text: "Old wording" });
  const storage = { getItem: () => stored, setItem: (_key: string, data: string) => {
    if (full) throw Error("quota exceeded");
    stored = data;
  }};
  Object.defineProperty(globalThis, "window", { configurable: true, value: { sessionStorage: storage } });
  try {
    assert.equal(writeSession(postingKey, value), false);
    assert.equal(readPostingSession().text, value.text);
    full = false;
    assert.equal(writeSession(postingKey, { ...value, text: "Saved again" }), true);
    assert.equal(readPostingSession().text, "Saved again");
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
});

test("keeps a verb with the task it describes in English and French", () => {
  for (const sentence of ["I built a dashboard and tested the API.", "J’ai créé un tableau de bord et testé l’API."]) {
    const evidence = [{ wording: sentence, section: "Projects", source: "Your work" as const }];
    const results = compareExperience(["Build an API.", "Test an API."].map(wording => ({ wording, priority: "Required" })), evidence);
    assert.notEqual(results[0].status, "supported");
    assert.equal(results[1].status, "supported");
  }
});

test("two employer links with identical text still have separate decisions", () => {
  const source = { text: "Internship", url: "https://example.test/a" };
  assert.ok(samePostingSource(source, { ...source }));
  assert.ok(!samePostingSource(source, { ...source, url: "https://example.test/b" }));
  assert.ok(!samePostingSource(undefined, source));
});
