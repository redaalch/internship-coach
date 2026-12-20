import assert from "node:assert/strict";
import test from "node:test";
import { importPosting, publicPostingUrl } from "../../src/lib/postings/posting-import.ts";
import { SAMPLE_POSTING, postingEvidenceLines, reviewPosting } from "../../src/lib/postings/posting.ts";

const publicUrl = "https://jobs.acme.com/openings/intern";
const demoKey = "fixture-key";

test("paste and Firecrawl use the same exact requirements and separate dates", async () => {
  const request: typeof fetch = async (url, options) => {
    assert.equal(url, "https://api.firecrawl.dev/v2/scrape");
    assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer " + demoKey);
    const body = JSON.parse(String(options?.body));
    assert.equal(body.url, publicUrl);
    assert.deepEqual(body.formats, ["markdown"]);
    assert.equal(body.storeInCache, false);
    return Response.json({
      success: true,
      data: {
        markdown: SAMPLE_POSTING,
        metadata: { sourceURL: publicUrl, title: "Unrelated page metadata", statusCode: 200 },
      },
    });
  };
  const imported = await importPosting(publicUrl, new AbortController().signal, { apiKey: demoKey, request });
  assert.deepEqual(imported, { status: 200, data: { text: SAMPLE_POSTING, url: publicUrl } });
  assert.ok("data" in imported);
  assert.deepEqual(reviewPosting(imported.data.text), reviewPosting(SAMPLE_POSTING));
  assert.deepEqual(reviewPosting(SAMPLE_POSTING), {
    deadline: "15 May", start: "June", end: "", role: "", employer: "", eligibility: "", work: "",
    dateConflicts: [],
    requirements: [
      { wording: "Python is required.", priority: "Required" },
      { wording: "Docker is preferred.", priority: "Preferred" },
    ],
  });
});

test("keeps a range without assigning the end year to its start", () => {
  const { deadline, start, end } = reviewPosting(
    "Applications close before 15 May. The internship runs from June through August 2027.",
  );
  assert.deepEqual({ deadline, start, end }, { deadline: "15 May", start: "June", end: "August 2027" });
});

test("reads French internship ranges without filling the application deadline", () => {
  for (const text of ["Période du stage : de juin à août", "Le stage se déroule de juin à août."]) {
    const { deadline, start, end, dateConflicts } = reviewPosting(text);
    assert.deepEqual({ deadline, start, end, dateConflicts }, { deadline: "", start: "juin", end: "août", dateConflicts: [] });
  }
  const { deadline, start, end } = reviewPosting("Le stage se déroule du 1er juin au 31 août.");
  assert.deepEqual({ deadline, start, end }, { deadline: "", start: "1er juin", end: "31 août" });
});

test("flags competing internship start dates while keeping the shared end date", () => {
  const { deadline, start, end, dateConflicts } = reviewPosting(
    "Période du stage : de juin à août\nLe stage se déroule de juillet à août.",
  );
  assert.deepEqual({ deadline, start, end, dateConflicts }, { deadline: "", start: "", end: "août", dateConflicts: ["start"] });
});

test("reads an explicit end in the same sentence as the start", () => {
  const { start, end } = reviewPosting("The internship starts in June and ends in August.");
  assert.deepEqual({ start, end }, { start: "June", end: "August" });
});

test("leaves unspecified and conflicting dates for the student to check", () => {
  const { deadline, start, end, dateConflicts } = reviewPosting(
    "Applications close 15 May. Applications close June 1. Internship start: TBD\nEnd date: Not listed",
  );
  assert.deepEqual({ deadline, start, end, dateConflicts }, { deadline: "", start: "", end: "", dateConflicts: ["deadline"] });
});

test("recognizes explicit short and mandatory wording without rewriting either", () => {
  const { requirements } = reviewPosting("Python required. Docker preferred. Java is mandatory.");
  assert.deepEqual(requirements, [
    { wording: "Python required.", priority: "Required" },
    { wording: "Docker preferred.", priority: "Preferred" },
    { wording: "Java is mandatory.", priority: "Required" },
  ]);
});

test("separates a trailing company profile link from a job title", () => {
  const title = "Stage : Développeur(se) F/H";
  const heading = `# ${title}[CGI](https://www.welcometothejungle.com/en-GB/companies/cgi)`;
  const posting = reviewPosting(heading);
  assert.equal(posting.role, title);
  assert.equal(posting.employer, "CGI");
  assert.deepEqual(postingEvidenceLines(heading), [title, "CGI"]);
  assert.equal(reviewPosting(heading + "\nEmployer: CGI France").employer, "CGI France");

  const linkedTitle = reviewPosting("# [Data Intern](https://jobs.example.org/companies/atlas/jobs/123)");
  assert.equal(linkedTitle.role, "Data Intern");
  assert.equal(linkedTitle.employer, "");
});

test("keeps employer wording in French and recognizes explicit posting fields", () => {
  const result = reviewPosting([
    "# Stagiaire en développement", "Entreprise : Société Exemple", "Date limite : 15 mai",
    "Le stage débute en juin et se termine en août.", "## Compétences requises", "- **Python**",
    "## Atouts", "- Maîtrise de Docker.", "## Missions", "- Développer l’API interne.",
  ].join("\n"));
  assert.equal(result.role, "Stagiaire en développement");
  assert.equal(result.employer, "Société Exemple");
  assert.equal(result.deadline, "15 mai");
  assert.equal(result.start, "juin");
  assert.equal(result.end, "août");
  assert.equal(result.work, "Développer l’API interne.");
  assert.deepEqual(result.requirements, [
    { wording: "Python", priority: "Required" },
    { wording: "Maîtrise de Docker.", priority: "Preferred" },
  ]);
});

test("reads all entries under a French profile and stops before job search tags", () => {
  const review = reviewPosting([
    "**Missions :**",
    "- Intégration des API et gestion des bases de données (SQL, NoSQL).",
    "## **Profil**",
    "- Diplôme en informatique ou équivalent (Bac+3 ou expérience significative).",
    "- Expérience avec des frameworks Frontend (React, Angular, Vue.js) et Backend (Node.js, Django, Spring Boot, etc.).",
    "- Une expérience dans un environnement de R&D ou sur des projets innovants est un plus.",
    "Emploi par mots-clés :",
    "- Developpeur",
    "- Tanger",
    "## **Résumé de l'offre**",
    "Candidature par email, sans compte.",
  ].join("\n"));

  assert.deepEqual(review.requirements, [
    { wording: "Diplôme en informatique ou équivalent (Bac+3 ou expérience significative).", priority: "Unclear" },
    {
      wording: "Expérience avec des frameworks Frontend (React, Angular, Vue.js) et Backend (Node.js, Django, Spring Boot, etc.).",
      priority: "Unclear",
    },
    { wording: "Une expérience dans un environnement de R&D ou sur des projets innovants est un plus.", priority: "Preferred" },
  ]);
  assert.equal(review.work, "Intégration des API et gestion des bases de données (SQL, NoSQL).");
});

test("flags negation and sentences mixing priority for review", () => {
  const { requirements } = reviewPosting(
    "Python is not required. No prior experience is required. Java is required and Go is preferred. Docker is preferred but not required.",
  );
  assert.deepEqual(requirements, [
    { wording: "Python is not required.", priority: "Unclear" },
    { wording: "No prior experience is required.", priority: "Unclear" },
    { wording: "Java is required and Go is preferred.", priority: "Unclear" },
    { wording: "Docker is preferred but not required.", priority: "Preferred" },
  ]);
});

test("keeps verbatim negated requirements and affirmative priorities", () => {
  const requirements = [
    { wording: "Python is not a required skill", priority: "Unclear" },
    { wording: "No prior experience is mandatory", priority: "Unclear" },
    { wording: "Python is required", priority: "Required" },
    { wording: "Docker is preferred but not required", priority: "Preferred" },
  ];
  assert.deepEqual(reviewPosting(requirements.map(({ wording }) => wording).join("\n")).requirements, requirements);
});

test("rejects non-public links and skips Firecrawl when the key is absent", async () => {
  for (const url of [
    "ftp://public.example.com/job", "http://localhost/job", "http://127.0.0.1/job",
    "https://docs.internal/job", "https://user:password@jobs.acme.com/opening",
  ]) {
    assert.equal(publicPostingUrl(url), null);
  }
  const failIfCalled: typeof fetch = () => { throw new Error("unexpected request"); };
  const result = await importPosting(publicUrl, new AbortController().signal, { request: failIfCalled });
  assert.deepEqual(result, { status: 503, error: "Link import is unavailable. Paste the posting text to continue." });
});

test("blocked and expired pages produce the paste fallback", async () => {
  const signal = new AbortController().signal;
  for (const markup of [
    { markdown: "# Sign in to view this position" },
    { markdown: "Expired job", metadata: { statusCode: 404 } },
    { markdown: " " },
  ]) {
    const request: typeof fetch = async () => Response.json({ success: true, data: markup });
    const result = await importPosting(publicUrl, signal, { apiKey: demoKey, request });
    assert.deepEqual(result, { status: 502, error: "We couldn’t read that posting. Try again or paste the posting text." });
  }
});

test("distinguishes Firecrawl timeout from an unreadable page", async () => {
  const request: typeof fetch = async () => new Response(null, { status: 504 });
  const result = await importPosting(publicUrl, new AbortController().signal, { apiKey: demoKey, request });
  assert.deepEqual(result, { status: 504, error: "Import took too long. Try again or paste the posting text." });
});

test("extracts explicit requirements from prose without breaking abbreviations", () => {
  const text = "Applicants must be authorized to work with U.S. partners. You must test API endpoints and document failures. Docker is preferred.";
  assert.deepEqual(reviewPosting(text).requirements, [
    { wording: "Applicants must be authorized to work with U.S. partners.", priority: "Required" },
    { wording: "You must test API endpoints and document failures.", priority: "Required" },
    { wording: "Docker is preferred.", priority: "Preferred" },
  ]);
});

test("keeps explicit prose from an imported posting alongside headed requirements", () => {
  const imported = [
    "# Software Quality Intern", "[Atlas Studio](https://example.test/atlas)", "Chicago, IL", "## Job details",
    "You must test API endpoints and document failures. Work with the U.S. quality team.",
    "## Responsibilities", "You must be available during U.S. business hours.", "Reports to the quality lead.",
    "## Profil", "- Vous devez tester les API et documenter les erreurs.", "- Docker est un plus.",
  ].join("\n");
  const { requirements } = reviewPosting(imported);
  assert.deepEqual(requirements.map(item => [item.priority, item.wording]), [
    ["Required", "You must test API endpoints and document failures."],
    ["Required", "You must be available during U.S. business hours."],
    ["Required", "Vous devez tester les API et documenter les erreurs."],
    ["Preferred", "Docker est un plus."],
  ]);
});

test("separates a flattened French qualifications block from job duties and company copy", () => {
  const text = "# Stage développeur\n" +
    "Tu travailleras sur une application de test avec Python et Git. " +
    "Qualités requises pour réussir dans ce rôle Étudiant en informatique : - Autonomie - Anglais B2 requis, selon la mission " +
    "Et vous maîtrisez SQL ou Python. Chez Atlas, nous cultivons une équipe accueillante.";
  assert.deepEqual(reviewPosting(text).requirements, [
    { wording: "Étudiant en informatique :", priority: "Required" },
    { wording: "Autonomie", priority: "Required" },
    { wording: "Anglais B2 requis, selon la mission", priority: "Required" },
    { wording: "Et vous maîtrisez SQL ou Python.", priority: "Required" },
  ]);
});
