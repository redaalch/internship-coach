import assert from "node:assert/strict";
import test from "node:test";
import { compareExperience, comparisonEvidence } from "../../src/lib/comparison.ts";
import { reviewPosting } from "../../src/lib/postings/posting.ts";
import { correctPreparationOwner, gapMessage, preparationEvidence, prepareExperience, roleCv } from "../../src/lib/cv/prepare-cv.ts";
import { reviewExperience } from "../../src/lib/cv/experience.ts";

const posting = reviewPosting([
  "# API Quality Intern", "Employer: Atlas Studio", "## Required qualifications",
  "- Test API endpoints and document failures.", "- Deploy a service to AWS.",
  "## Preferred qualifications", "- Docker experience.",
].join("\n"));
const personal = "I tested six endpoints and documented the failures.";
const source = `My teammate built the API. ${personal} I plan to deploy it to AWS.`;

test("prepares the CV and gaps from personal completed work", () => {
  const entries = prepareExperience("manual", source);
  assert.equal(entries[0].original, source);
  const evidence = comparisonEvidence(entries);
  assert.deepEqual(evidence.map(item => item.source), ["Team or teammate contribution", "Your work"]);
  const rows = compareExperience(posting.requirements, evidence);
  assert.deepEqual(rows.map(row => [row.priority, row.status]), [
    ["Required", "supported"], ["Required", "missing"], ["Preferred", "missing"],
  ]);
  assert.deepEqual(rows[0].evidence.map(item => item.wording), [personal]);
  assert.deepEqual(rows[1].evidence, []);
  assert.equal(gapMessage(rows[1], source), "Your experience describes a plan to do this work.");
  assert.equal(gapMessage(rows[2], source), "Your experience doesn’t mention Docker.");
  assert.deepEqual(roleCv(entries, rows).sections.flatMap(section => section.groups.flatMap(group => group.lines)), [personal]);
});

test("describes planned work only when the action and tool appear together", () => {
  const aws = posting.requirements[1];
  for (const [wording, planned] of [
    ["Je vais déployer le service sur AWS.", true],
    ["I tested the API and plan to deploy it to AWS.", true],
    ["I will read the AWS deployment docs.", false],
    ["I will not deploy to AWS.", false],
    ["I plan to deploy to Azure. I read about AWS.", false],
    ["I plan to use AWS and deploy to Azure.", false],
  ] as const) {
    const missing = { ...aws, status: "missing" as const, evidence: [], explanation: "" };
    assert.equal(gapMessage(missing, wording), planned
      ? "Your experience describes a plan to do this work."
      : "Your experience doesn’t include a supporting example for this requirement.");
  }
});

test("asks about ownership when the matching work is shared", () => {
  const entries = prepareExperience("manual", "We tested six endpoints and documented the failures. I calibrated a sensor.");
  const rows = compareExperience(posting.requirements, comparisonEvidence(entries));
  assert.equal(rows[0].status, "clarify");
  assert.equal(rows[0].evidence[0].source, "Attribution unclear");
  assert.equal(rows[0].question, "Which endpoints did you personally test?");
  const printed = JSON.stringify(roleCv(entries, rows));
  assert.match(printed, /I calibrated a sensor\./u);
  assert.doesNotMatch(printed, /We tested/u);
});

test("leads with matched contributions and keeps education and skills intact", () => {
  const entries = prepareExperience("paste", [
    "## Skills", "Python, Git", "", "## Projects", "I built a Python API.", personal, "",
    "## Education", "BSc Computer Science, Brookvale College",
  ].join("\n"));
  const rows = compareExperience(posting.requirements, comparisonEvidence(entries));
  const document = roleCv(entries, rows);
  assert.equal(document.education, "BSc Computer Science, Brookvale College");
  assert.deepEqual(document.sections.map(section => section.title), ["Projects", "Skills"]);
  assert.deepEqual(document.sections[0].groups[0].lines, [personal, "I built a Python API."]);
  assert.deepEqual(document.sections[1].groups[0].lines, ["Python, Git"]);
});

test("uses the same contribution rules for Profile and Profil in new and previously imported CVs", () => {
  for (const [header, profile, team, plan, done, education, skills] of [
    ["Profile", "Computer science student.", "My teammate deployed the service to AWS.",
      "I plan to deploy it to AWS.", personal, "Education\nBSc Computer Science", "Skills\nPython, Git"],
    ["Profil", "Étudiante en informatique.", "Mon coéquipier a déployé le service sur AWS.",
      "Je vais déployer le service sur AWS.", "J’ai testé six endpoints.", "Formation\nMaster en informatique", "Compétences\nPython, Git"],
  ]) {
    const wording = `${header}\n${profile} ${team} ${plan} ${done}\n\n${education}\n\n${skills}`;
    for (const entries of [prepareExperience("paste", wording), [reviewExperience("paste", wording)]]) {
      const rows = compareExperience(posting.requirements, preparationEvidence(entries));
      assert.notEqual(rows[1].status, "supported");
      const document = roleCv(entries, rows);
      assert.equal(document.education, education.split("\n")[1]);
      const printed = document.sections.flatMap(section => section.groups.flatMap(group => group.lines));
      assert.ok(printed.includes(profile));
      assert.ok(printed.includes(done));
      assert.ok(printed.includes("Python, Git"));
      assert.doesNotMatch(printed.join("\n"), /AWS/u);
      assert.equal(entries[0].original, wording);
    }
  }
});

test("updates gaps and printable work after ownership is confirmed beside an unassigned quote", () => {
  const prose = reviewPosting("You must test API endpoints and document failures.");
  for (const quote of ["Tested six endpoints and documented the failures.", "We tested six endpoints and documented the failures."]) {
    const entries = prepareExperience("manual", quote);
    const [row] = compareExperience(prose.requirements, preparationEvidence(entries));
    assert.equal(row.status, "clarify");
    assert.equal(row.evidence[0].wording, quote);
    assert.equal(row.evidence[0].source, "Attribution unclear");
    assert.equal(roleCv(entries, [row]).sections.length, 0);
    const adjusted = correctPreparationOwner(entries, row.evidence[0], personal, "own")!;
    const confirmed = compareExperience(prose.requirements, preparationEvidence(adjusted));
    assert.equal(confirmed[0].status, "supported");
    assert.deepEqual(roleCv(adjusted, confirmed).sections[0].groups[0].lines, [personal]);
    assert.equal(adjusted[0].original, quote);
    const other = correctPreparationOwner(entries, row.evidence[0], quote, "others")!;
    assert.equal(roleCv(other, []).sections.length, 0);
  }
});

test("keeps imported project titles and dated volunteer work with their own bullets when ranked", () => {
  const testing = "I tested six endpoints and documented the failures.";
  const sql = "I wrote SQL queries to find overdue items.";
  const tutor = "I helped classmates trace Python loops.";
  const entries = prepareExperience("pdf", [
    "Projects", "Library checkout data", "Database course project, Spring 2026", "",
    sql, "", "Campus events API", "Software engineering course project, Fall 2026", "",
    "My teammate built the API.", testing, "I plan to deploy it to AWS.", "",
    "Volunteer experience", "Peer tutor, introductory programming", "Student study group, Fall 2026", "", tutor,
  ].join("\n"));
  const rows = compareExperience(posting.requirements, preparationEvidence(entries));
  assert.equal(rows[1].status, "missing");
  assert.equal(rows[2].status, "missing");
  const [projects, volunteering] = roleCv(entries, rows).sections;
  assert.deepEqual(projects.groups, [
    { heading: "Campus events API", metadata: ["Software engineering course project, Fall 2026"], lines: [testing] },
    { heading: "Library checkout data", metadata: ["Database course project, Spring 2026"], lines: [sql] },
  ]);
  assert.deepEqual(volunteering.groups, [
    { heading: "Peer tutor, introductory programming", metadata: ["Student study group, Fall 2026"], lines: [tutor] },
  ]);
});
