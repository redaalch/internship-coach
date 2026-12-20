import assert from "node:assert/strict";
import test from "node:test";
import { compare } from "../../src/features/demo/model.ts";
import { atlas } from "../../src/features/demo/auto/application.ts";
import {
  compareProject, contributionError, designPosting, filmChoices, filmExample, restoreExplore, story,
} from "../../src/features/demo/explore/model.ts";

const project = { title: "Film club posters", text: story.exampleAnswer };
const comparison = compareProject(story.exampleAnswer, project);

test("Film club interests suggest distinct roles without becoming achievements", () => {
  assert.ok(filmExample(story.exampleAnswer));
  assert.deepEqual(filmChoices.map(choice => choice.title), [
    "Graphic Design Intern", "Copywriting Intern", "Event Planning Intern",
  ]);
  for (const choice of filmChoices) assert.ok(contributionError(choice.answer));
  for (const words of ["I helped a friend with homework.", "I enjoyed a movie.", "I designed a poster for a fair.", "My teammate made film club posters."]) {
    assert.equal(filmExample(words), false);
  }
});

test("A preference or a plan alone cannot confirm a project", () => {
  for (const words of [
    "", "I love graphic design.", "I really enjoy picking colors and fonts.", "I have always liked making posters.",
    "I plan to make posters.", "I decided to write invitations.", "I never made posters.", "We organized that event.",
  ]) assert.ok(contributionError(words), words);
  for (const words of ["I taught my neighbour to read.", "Made posters for movie nights.", "I coordinated a festival.", "I wrote an invitation."]) {
    assert.equal(contributionError(words), undefined, words);
  }
});

test("The design posting and its work sample stay separate from the Atlas software application", () => {
  assert.notEqual(designPosting.id, atlas.id);
  assert.equal(designPosting.id, "film-club");
  assert.equal(designPosting.employer, atlas.employer);
  assert.equal(designPosting.requirements.length, 2);
  const rows = compare(comparison);
  assert.deepEqual(rows.map(row => row.status), ["supported", "supported"]);
  assert.deepEqual(rows.map(row => row.evidence[0].wording), [story.exampleAnswer, story.exampleAnswer]);
  assert.doesNotMatch(JSON.stringify(comparison), /API testing|React|Node.js|Figma|Picking colors/);
});

test("Custom confirmations keep the original answer, and a sample remains to be checked", () => {
  const own = { ...project, text: "I designed a poster for opening night." };
  const data = compareProject(story.exampleAnswer, own);
  assert.equal(data.projects[0].text, story.exampleAnswer);
  assert.equal(data.entries[0].text, own.text);
  assert.deepEqual(compare(data).map(row => row.status), ["supported", "clarify"]);
  const replacement = { ...data.entries[0], kind: "team" as const, text: "A teammate made the poster." };
  const revised = compare({ ...data, corrections: [{ index: 0, entry: replacement }] });
  assert.notEqual(revised[0].status, "supported");
  assert.deepEqual(revised[1], compare(data)[1]);
});

test("Browser history cannot recover cleared evidence or recreate an unconfirmed project", () => {
  const state = { activity: story.exampleAnswer, choice: filmChoices[0] };
  assert.equal(restoreExplore("role", { activity: "" }), "activity");
  assert.equal(restoreExplore("role", { activity: "New activity" }), "interests");
  assert.equal(restoreExplore("project-comparison", state), "role");
  assert.equal(restoreExplore("project-clarify", { ...state, comparison }), "project-clarify");
  assert.equal(restoreExplore("project-comparison", { ...state, comparison, choice: filmChoices[1] }), "role");
});
