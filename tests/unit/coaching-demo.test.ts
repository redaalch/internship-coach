import assert from "node:assert/strict";
import test from "node:test";
import {
  approve, blank, catalog, current, empty, encodeProgress, example, excel, expenses, futureCV,
  jobs, lantern, later, plans, postings, restoreProgress, restoreScreen, review, sampleAtlas, total,
  type Plan, type Session, type Work,
} from "../../src/features/demo/coaching/model.ts";
import { documents } from "../../src/features/demo/auto/application.ts";

function practice(plan: Plan, work: Work): Session {
  return { plan, answer: "no", started: true, work: { [plan]: work } };
}

test("The three CSV rows supply the total and snack share", () => {
  assert.deepEqual(expenses.map(item => item.cost), [300, 200, 100]);
  assert.equal(total, 600);
  assert.equal(expenses.find(e => e.name === "Snacks")!.cost / total, .5);
});

test("Saved roles, skill counts and project choices use the supplied IDs", () => {
  assert.equal(jobs.length, 8);
  assert.equal(lantern.id, "04");
  const { required, preferred } = postings("API testing");
  assert.deepEqual(required.map(job => job.id), ["02", "03", "04", "06"]);
  assert.deepEqual(preferred.map(job => job.id), ["01", "05"]);
  assert.equal(catalog.length, 30);
  assert.equal(new Set(catalog.map(item => item.area)).size, 5);
  for (const id of ["T01", "T02"] as const) {
    const project = catalog.find(entry => entry.id === id)!;
    assert.equal(plans[id].time, project.estimated_hours + " hours");
    assert.match(project.skills, /API testing/);
  }
});

test("Checking steps, confirming empty work or supplying a repository link grants no evidence", () => {
  for (const plan of ["excel", "T01", "T02"] as const) {
    const item = { ...empty, confirmed: true, done: [true, true, true], repo: later.fixture_link_only };
    const session = practice(plan, item);
    assert.ok("error" in review(session));
    assert.equal(approve(session), undefined);
    assert.ok("error" in review(practice(plan, example(plan))));
  }
  for (const results of ["PASS first", "PASS first\nPASS second\nFAIL third", "3 passed, 1 failed"]) {
    assert.ok("error" in review(practice("T01", { ...example("T01"), results, confirmed: true })));
  }
});

test("Approving an Excel example changes only the Events Intern draft", () => {
  const session = practice("excel", { ...example("excel"), confirmed: true });
  assert.deepEqual(review(session), { proposal: excel.proposedLine });
  assert.ok(!futureCV("excel", session, sampleAtlas).includes(excel.proposedLine));
  const accepted = approve(practice("excel", { ...current(session), proposal: excel.proposedLine }))!;
  assert.ok(futureCV("excel", accepted, sampleAtlas).includes(excel.proposedLine));
  assert.doesNotMatch(futureCV("software", blank.software, sampleAtlas), /chart|snacks/);
});

test("Review, editing, decline and approval keep the Atlas snapshot and saved postings intact", () => {
  const snapshot = documents(sampleAtlas);
  for (const plan of ["T01", "T02"] as const) {
    const work = { ...example(plan), confirmed: true };
    const session = practice(plan, work);
    const { line } = plans[plan];
    assert.deepEqual(review(session), { proposal: line });
    const declined = { ...practice(plan, { ...work, proposal: line }), declined: true };
    assert.ok(!futureCV("software", declined, sampleAtlas).includes(line));
    assert.equal(approve(practice(plan, { ...work, proposal: "A teammate ran the tests." })), undefined);
    const accepted = approve(declined)!;
    const cv = futureCV("software", accepted, sampleAtlas);
    assert.ok(cv.includes(line));
    assert.match(cv, /Lantern Code/);
    assert.doesNotMatch(cv, /runner|teammate|example.com|PASS/);
    assert.deepEqual(documents(sampleAtlas), snapshot);
    assert.equal(postings("API testing").count, 6);
    const restored = restoreProgress(encodeProgress({ ...blank, software: accepted }));
    assert.equal(futureCV("software", restored.software, sampleAtlas), cv);
    assert.equal(current(restored.software).confirmed, false);
  }
});

test("Personal notes and custom approvals stay in memory and project checklists stay separate", () => {
  const line = "I tested the student events API.";
  const work = { ...example("T01"), sample: false, mine: line, repo: "https://example.org/personal", confirmed: true, proposal: line };
  const accepted = approve(practice("T01", work))!;
  const progress = { ...blank, software: { ...accepted, work: { ...accepted.work, T02: { ...empty, done: [true, false, false] } } } };
  const encoded = encodeProgress(progress);
  assert.doesNotMatch(encoded, /student|personal|PASS/);
  const restored = restoreProgress(encoded).software;
  assert.equal(restored.approved, undefined);
  assert.equal(current(restored).mine, "");
  assert.deepEqual(restored.work.T02?.done, [true, false, false]);
  assert.deepEqual(current(restored).done, [true, true, true]);
  assert.equal(restoreScreen("software-evidence", { ...blank, software: restored }, false), "software-practice");
});

test("Stale history and invalid storage cannot reopen an unconfirmed proposal", () => {
  assert.equal(restoreScreen("excel-evidence", blank, false), "excel-question");
  assert.equal(restoreScreen("software-project", blank, false), "software-question");
  assert.equal(restoreScreen("software-project", blank, true), "software-project");
  for (const raw of ["null", "invalid", "{}", '{"excel":{"plan":"T01","approved":"T01","work":[]}}']) {
    assert.deepEqual(restoreProgress(raw), blank);
  }
});
