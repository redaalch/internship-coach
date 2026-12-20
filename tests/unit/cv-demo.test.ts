import assert from "node:assert/strict";
import test from "node:test";
import { editEntry, fixture, newCV, suggest, transferProject, undo, type Suggestion } from "../../src/features/demo/cv/model.ts";
import { story } from "../../src/features/demo/explore/model.ts";

const { project } = fixture;
const film = { title: project.title, dates: String(project.year), text: project.original };

test("Studio starts with Salma’s fictional CV and an unwritten project line", () => {
  const { data, template, panel } = newCV();
  assert.equal(template, "Studio");
  assert.equal(panel, "Projects");
  assert.equal(data.Profile.name, "Salma Idrissi");
  assert.equal(data.Education[0].title, "BA in Communication Studies");
  assert.equal(data.Education[0].dates, "2024–2027");
  assert.ok(data.Education[0].text.includes(fixture.school));
  assert.equal(data.Projects[0].text, "");
  assert.doesNotMatch(JSON.stringify(data), /Figma|six posters/i);
  assert.doesNotMatch(JSON.stringify(newCV(false).data), /Salma|film club|Ifrane/i);
});

test("Requests with incomplete, hypothetical or conflicting facts only prompt for clarification", () => {
  for (const request of [
    "", "Make it more detailed.", "I made six.", "I used Figma.", "I didn't make six in Figma.",
    "I made six in Figma. Actually I only made one.", "Did I make six in Figma?",
    "My teammate made six in Figma.", "I might design six posters in Figma.",
  ]) {
    const result = suggest("Projects", film, request);
    assert.equal(typeof result, "string", request);
    assert.doesNotMatch(String(result), /Figma|six|Designed/i);
  }
  assert.deepEqual(suggest("Projects", film, "I created 3 posters using Canva."), {
    detailed: "Designed 3 posters in Canva to promote the film club’s movie nights.",
    shorter: "Designed 3 film club posters in Canva.",
  });
});

test("A sample request cannot turn a different activity, someone else's work or a preference into a film club claim", () => {
  for (const text of [
    "I planned a fundraiser.", "My friend made posters for movie nights.", "We made film club posters.",
    "I like making posters for movie nights.", "I want to design posters for movie nights.",
    "I did not make posters for movie nights.", "I made posters for the school play.",
  ]) {
    assert.equal(typeof suggest("Projects", { ...film, text }, project.studentRequest), "string", text);
  }
  assert.equal(typeof suggest("Projects", { ...film, title: "Family events" }, project.studentRequest), "string");
  assert.equal(typeof suggest("Education", film, project.studentRequest), "string");
  const entry = { ...film, text: "I made a chart. I used weekly totals." };
  assert.deepEqual(suggest("Experience", entry, "Shorten this"), { detailed: entry.text, shorter: "I made a chart." });
});

test("Detailed, undo and shorter affect only the selected description and retain the chosen layout", () => {
  const original = editEntry(newCV(), "Projects", 0, { text: film.text });
  const options = suggest("Projects", film, project.studentRequest);
  if (typeof options === "string") assert.fail(options);
  const change: Suggestion = { section: "Projects", index: 0, original: film.text, request: project.studentRequest, options };
  const detailed = editEntry(original, "Projects", 0, { text: options.detailed }, change);
  assert.equal(detailed.data.Projects[0].text, project.detailed);
  const restored = undo({ ...detailed, template: "Column" });
  assert.equal(restored.template, "Column");
  assert.equal(restored.revisit, change);
  assert.deepEqual(restored.data, original.data);
  const shorter = editEntry(restored, "Projects", 0, { text: options.shorter }, change);
  assert.deepEqual(shorter.data, {
    ...original.data, Projects: [{ ...film, text: project.shorter }, ...original.data.Projects.slice(1)],
  });
  assert.equal(undo(editEntry(shorter, "Projects", 0, { text: "Manual edit" })).data, shorter.data);
});

test("A confirmed project uses the student's words and adding it to an existing draft is reversible", () => {
  const activity = { title: "Reading", text: "I helped a neighbour learn to read." };
  const personal = transferProject(undefined, activity, false);
  assert.deepEqual(personal.data.Projects, [{ ...activity, dates: "" }]);
  assert.doesNotMatch(JSON.stringify(personal.data), /Salma|movie|poster|film club/i);
  const confirmed = { title: "Film club posters", text: story.exampleAnswer };
  const sample = transferProject(undefined, confirmed, true);
  assert.equal(sample.data.Projects.length, 2);
  assert.equal(sample.data.Projects[0].text, confirmed.text);
  assert.doesNotMatch(JSON.stringify(sample.data), /six|Figma|picking colors/i);
  const existing = editEntry(newCV(), "Projects", 0, { text: "Keep this work." });
  const added = transferProject(existing, confirmed, true);
  assert.deepEqual(added.data.Projects.slice(1), existing.data.Projects);
  assert.deepEqual(undo(added).data, existing.data);
});
