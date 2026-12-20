import assert from "node:assert/strict";
import test from "node:test";
import { compareExperience, comparisonEvidence } from "../../src/lib/comparison.ts";
import { reviewExperience } from "../../src/lib/cv/experience.ts";
import { reviewPosting } from "../../src/lib/postings/posting.ts";
import { internshipKey, internshipSnapshot } from "../../src/lib/saved/saved-internships.ts";
import { snapshotSchema } from "../../src/lib/saved/saved-internship-validation.ts";

test("builds a comparison snapshot from confirmed data without raw CV or contact fields", () => {
  const confirmed = reviewPosting("# Lab intern\n\n## Required qualifications\n- Test API endpoints.");
  const review = { ...confirmed, role: "Unconfirmed title" };
  const entry = reviewExperience("paste", "Alex Fictional\nprivate@example.test\n\nProjects\nCampus app\nI tested six endpoints.");
  const project = entry.sections.find(section => section.kind === "projects");
  assert.ok(project);
  project.items.find(item => item.wording === "I tested six endpoints.")!.attribution = "own";
  const evidence = compareExperience(confirmed.requirements, comparisonEvidence([entry]));
  const decision = { action: "Ask the employer", reason: "Check the days", question: "Can I start in June?" } as const;
  const snapshot = internshipSnapshot({ source: { text: "Original posting body" }, review, confirmed, decision }, evidence);
  assert.ok(snapshot);
  assert.ok(snapshotSchema.safeParse(snapshot).success);
  assert.equal(snapshot.posting.role, "Lab intern");
  assert.deepEqual(snapshot.evidence[0].evidence, [{ wording: "I tested six endpoints.", section: "Projects", source: "Your work" }]);
  assert.deepEqual(snapshot.decision, decision);
  assert.doesNotMatch(JSON.stringify(snapshot), /private@example|Alex Fictional|Original posting body|Unconfirmed title/);
  assert.equal(snapshotSchema.safeParse({ ...snapshot, rawCv: entry.original }).success, false);
  assert.equal(snapshotSchema.safeParse({ ...snapshot, evidence: [{ ...evidence[0], priority: "Preferred" }] }).success, false);
  assert.equal(snapshotSchema.safeParse({ ...snapshot,
    evidence: [{ ...evidence[0], evidence: [{ ...evidence[0].evidence[0], original: entry.original }] }],
  }).success, false);
});

test("keys pasted sources consistently and lets a refreshed link update the same record", async () => {
  const first = await internshipKey({ text: "Title\r\nRequirement" });
  assert.equal(first, await internshipKey({ text: " Title\nRequirement\n" }));
  assert.notEqual(first, await internshipKey({ text: "A different title\nRequirement" }));
  const link = await internshipKey({ text: "Old scrape", url: "https://example.test/role?id=A#apply" });
  assert.equal(link, await internshipKey({ text: "New scrape", url: "https://example.test/role?id=A" }));
  assert.notEqual(link, await internshipKey({ text: "New scrape", url: "https://example.test/role?id=B" }));
});
