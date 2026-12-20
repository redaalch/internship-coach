import assert from "node:assert/strict";
import test from "node:test";
import {
  atlas, comparison, documents, encodeSubmissions, exampleFor, initialDraft, propose,
  restoreSubmissions, startEdit, story, type Application,
} from "../../src/features/demo/auto/application.ts";
import { exampleText, readPosting } from "../../src/features/demo/model.ts";

const original = { posting: atlas, draft: initialDraft };
const alternate = { posting: readPosting(exampleText, "example-studio"), draft: initialDraft };

function change(app: Application, index: number, request: string, sentence?: string) {
  const result = propose(app, {
    ...startEdit(index, app.draft), request, manual: !!sentence, sentence: sentence ?? "",
  });
  assert.ok("draft" in result, JSON.stringify(result));
  return { ...app, draft: result.draft };
}

test("Auto preview leaves the original intact and keeps the testing gap out of both documents", () => {
  const before = documents(original);
  const preview = change(original, 1, story.correction.replace("’", "'"));
  assert.equal(preview.posting.id, "01");
  assert.deepEqual(comparison(preview).map(row => row.label), ["Example found", "Example found", "No experience yet"]);
  assert.deepEqual(comparison(original).map(row => row.status), ["supported", "clarify", "missing"]);
  assert.deepEqual(documents(original), before);
  assert.deepEqual(preview.draft.lines, story.proposed_cv);
  const { cv, letter, both } = documents(preview);
  assert.ok(cv.includes(story.proposed_cv[1]));
  assert.ok(letter.includes(story.proposed_letter_excerpt));
  assert.doesNotMatch(both, /tests|testing|haven|experience yet/i);
  assert.equal(documents({ ...preview, draft: { ...preview.draft, testingGap: false } }).both, both);
});

test("A free-form request stays private and needs relevant wording", () => {
  const edit = { ...startEdit(1, initialDraft), request: "I prefer to keep this detail private." };
  const result = propose(original, edit);
  assert.ok("followUp" in result);
  assert.equal(result.followUp.request, edit.request);
  for (const sentence of ["I wrote a poem.", "I built the Node.js route. I haven't tested it.", "Our team used Node.js."]) {
    assert.ok("error" in propose(original, { ...result.followUp, sentence }));
  }
  const sentence = "I built an API endpoint in Node.js to export notes.";
  const custom = change(original, 1, edit.request, sentence);
  assert.equal(documents(custom).both.split(sentence).length, 3);
  assert.doesNotMatch(documents(custom).both, /private|sharing links/);
  assert.equal(comparison(custom)[2].evidence.length, 0);
  const withTests = change(custom, 2, "Another example", "I wrote API tests for the export endpoint.");
  assert.equal(comparison(withTests)[2].status, "supported");
  assert.equal(comparison(withTests)[1].evidence[0].wording, sentence);
  assert.equal(exampleFor(comparison(withTests)[1], withTests), story.proposed_cv[1]);
});

test("A new testing contribution resolves a previous private testing gap", () => {
  const initial = change(original, 1, story.correction);
  const updated = change(initial, 2, "Add my new work", "I tested the API with Postman.");
  assert.equal(updated.draft.testingGap, false);
  assert.equal(comparison(updated)[2].status, "supported");
  assert.equal(comparison(initial)[2].gap, true);
});

test("Example Studio keeps its optional AI requirement independent of Atlas Studio", () => {
  const row = comparison(alternate)[1];
  const example = exampleFor(row, alternate);
  assert.equal(example, story.proposed_cv[1]);
  const edited = change(alternate, 1, example);
  assert.match(comparison(edited)[2].wording, /AI integration/);
  assert.equal(comparison(edited)[2].status, "missing");
  assert.equal(edited.draft.testingGap, false);
  assert.doesNotMatch(documents(edited).both, /Atlas Studio|testing|writing product/);
});

test("Submitted storage can only reconstruct known presets, even with custom edits to a sample", () => {
  const corrected = change(original, 1, story.correction);
  const samples = [corrected, alternate];
  const custom = [
    { ...original, posting: { ...atlas, employer: "Private name" } },
    { ...original, posting: { ...atlas, original: "Private posting" } },
    change(original, 1, "A new line", "I created a privateNotes endpoint in Node.js."),
  ];
  const stored = encodeSubmissions([...samples, ...custom].map(app => ({ ...app, stored: false })));
  assert.deepEqual(JSON.parse(stored), [
    { id: "01", corrected: true, testingGap: true },
    { id: "example-studio", corrected: false, testingGap: false },
  ]);
  assert.deepEqual(restoreSubmissions(stored), samples.map(app => ({ ...app, stored: true })));
  for (const raw of [null, "invalid", "{}", '[null,{"id":"01","corrected":false,"testingGap":true}]']) {
    assert.deepEqual(restoreSubmissions(raw), []);
  }
});
