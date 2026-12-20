import test from "node:test";
import assert from "node:assert/strict";
import {
  blankDecision, compare, correct, encodeSample, exampleText, nodeExample, plans, project, readPosting, restoreSample,
  suggestEntries, summary, type Snapshot,
} from "../../src/features/demo/model.ts";

function fixture(): Snapshot {
  const { reason, action } = plans["Prepare application"];
  return {
    posting: readPosting(exampleText, "example-studio"),
    entries: suggestEntries([project]), projects: [project], corrections: [],
    decision: { ...blankDecision, eligibility: "Yes", dates: "Unsure", reviewed: true, plan: "Prepare application", reason, action },
  };
}

test("guided comparison limits a correction to one requirement and preserves original statements", () => {
  const data = fixture();
  const before = compare(data);
  assert.deepEqual(data.entries.map(e => e.kind), ["own", "unclear", "team", "learning"]);
  assert.deepEqual(before.map(r => r.status), ["supported", "clarify", "missing"]);
  assert.equal(before[1].question, "What did you build?");
  const corrections = correct([], { index: 1, entry: { text: nodeExample, project: project.title, kind: "own" } });
  const updated = compare({ ...data, corrections });
  assert.equal(updated[1].status, "supported");
  assert.deepEqual(updated[0], before[0]);
  assert.deepEqual(updated[2], before[2]);
  assert.equal(data.entries[1].text, "Our team used Node.js.");
  assert.equal(data.posting.original, exampleText);
  assert.ok(summary({ ...data, corrections }).includes(nodeExample));
  assert.deepEqual(compare(data), before);
});

test("unrelated, shared and learning examples keep the evidence open", () => {
  const data = fixture();
  for (const text of ["I made costumes.", "Our team used Node.js.", "I tried a Node.js tutorial."]) {
    const corrections = correct([], { index: 1, entry: { kind: "own", project: "", text } });
    const row = compare({ ...data, corrections })[1];
    assert.notEqual(row.status, "supported");
    assert.equal(row.evidence[0].wording, text);
    assert.ok(row.question);
  }
});

test("device storage contains only choices that reconstruct the fictional snapshot", () => {
  const data = fixture();
  data.corrections = [{ index: 1, entry: { text: nodeExample, project: project.title, kind: "own" } }];
  const encoded = encodeSample(data);
  assert.ok(encoded);
  assert.deepEqual(restoreSample(encoded), data);
  assert.doesNotMatch(encoded, /React|Node|Example Studio|Salma/);
  for (const patch of [
    { decision: { ...data.decision, reason: "Private reason" } },
    { posting: { ...data.posting, original: "Private posting" } },
    { projects: [{ ...project, title: "Private activity" }] },
    { entries: [{ ...data.entries[0], text: "Personal information" }] },
    { corrections: [{ index: 1, entry: { ...data.corrections[0].entry, text: "Private note" } }] },
  ]) assert.equal(encodeSample({ ...data, ...patch }), undefined);
  assert.equal(restoreSample("{"), undefined);
  assert.equal(restoreSample(encoded.replace("Prepare application", "unrecognized")), undefined);
});
