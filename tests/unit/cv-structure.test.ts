import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../../src/app/api/cv-structure/route.ts";
import { sectionGroups } from "../../src/lib/cv/cv-entry-groups.ts";
import { suggestCvStructure } from "../../src/lib/cv/cv-structure-ai.ts";
import { applyStructureMove, buildStructureSnapshot, readStructureMoves } from "../../src/lib/cv/cv-structure.ts";
import type { ExperienceEntry } from "../../src/lib/cv/experience.ts";

const firstRole = "Avery Example | Developer Intern";
const period = "June 2025 to September 2025";
const skill = "Technologies: Docker and Nginx";
const language = "Français B2, anglais courant.";

function draft(): ExperienceEntry {
  return {
    method: "pdf",
    original: ["Avery Example", "sample@example.com", firstRole, period, skill, language].join("\n"),
    sections: [
      { kind: "contact", title: "Contact", items: [{ wording: "Avery Example\nsample@example.com" }] },
      { kind: "experience", title: "Experience", items: [
        { wording: firstRole + "\n" + period, entry: "role" },
        { wording: "I tested the API.", attribution: "own" },
        { wording: "Example Studio | Developer Intern", entry: "role" },
        { wording: "My teammate created the manual.", attribution: "others" },
      ] },
      { kind: "unsorted", title: "Unsorted", items: [{ wording: "…" }, { wording: skill }, { wording: language }] },
    ],
  };
}

test("auto-checks meaningful Unsorted fields with generic cues and excludes wording, names, contact details and dates", () => {
  const snapshot = buildStructureSnapshot(draft(), "unsorted");
  assert.deepEqual(snapshot.input.candidates.map(item => item.id), ["i-2-1", "i-2-2"]);
  assert.ok(snapshot.input.candidates[0].cues.includes("technology"));
  assert.equal(snapshot.input.candidates[0].near, "g-1-0");
  const payload = JSON.stringify(snapshot.input);
  assert.doesNotMatch(payload, /Avery|sample@example|Docker|Français|Nginx|2026/u);
  assert.ok(!snapshot.input.destinations.some(destination => destination.section === "contact"));
  assert.ok(buildStructureSnapshot(draft(), "structure").input.candidates.some(item => item.at === "g-1-0"));
  const clean = draft();
  clean.sections.pop();
  assert.equal(buildStructureSnapshot(clean, "unsorted").input.candidates.length, 0);
});

test("moves exact local wording into a named role and keeps both roles' attributions", () => {
  const entry = draft();
  const snapshot = buildStructureSnapshot(entry, "unsorted");
  const move = { item: "i-2-1", destination: "g-1-0" };
  const next = applyStructureMove(entry.sections, snapshot, move);
  assert.ok(next);
  assert.deepEqual(sectionGroups(next[1].items).map(group => group.items), [
    [{ wording: "I tested the API.", attribution: "own" }, { wording: skill }],
    [{ wording: "My teammate created the manual.", attribution: "others" }],
  ]);
  assert.ok(!applyStructureMove(next, snapshot, move));
  const updated = applyStructureMove(next, snapshot, { item: "i-2-2", destination: "n-languages" });
  assert.deepEqual(updated?.at(-1), { kind: "languages", title: "Languages", items: [{ wording: language }] });
  assert.equal(entry.sections[2].items.length, 3);
});

test("accepts only supplied source and target IDs and rejects additional model fields", () => {
  const { input } = buildStructureSnapshot(draft(), "unsorted");
  const move = { item: "i-2-1", destination: "g-1-0" };
  assert.deepEqual(readStructureMoves({ moves: [move] }, input), [move]);
  assert.deepEqual(readStructureMoves({ moves: [] }, input), []);
  for (const moves of [
    [move, move],
    [{ ...move, wording: "Invented", attribution: "own" }],
    [{ ...move, item: "i-1-1" }],
    [{ ...move, destination: "n-contact" }],
  ]) assert.equal(readStructureMoves({ moves }, input), undefined);
});

test("reconstructs an allowlisted Gemini payload and falls back on a provider error or missing key", async () => {
  const { input } = buildStructureSnapshot(draft(), "unsorted");
  const extra = { ...input, candidates: input.candidates.map(row => ({ ...row, wording: "Private text should never be forwarded" })) };
  const response = { moves: [{ item: "i-2-1", destination: "g-1-0" }] };
  let requests = 0;
  const request: typeof fetch = async (url, init) => {
    requests++;
    assert.match(String(url), /gemini-3\.5-flash-lite/u);
    assert.doesNotMatch(String(init?.body), /Private text|Avery|Docker|sample@example/u);
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(response) }] } }] });
  };
  const signal = new AbortController().signal;
  assert.deepEqual(await suggestCvStructure(extra, signal, { apiKey: "fixture-key", request }), response.moves);
  const notAllowed = { ...input, candidates: [{ ...input.candidates[0], cues: ["free-form private content"] }] };
  assert.equal(await suggestCvStructure(notAllowed, signal, { apiKey: "fixture-key", request }), undefined);
  assert.equal(await suggestCvStructure(input, signal, { request }), undefined);
  assert.equal(requests, 1);
  assert.equal(await suggestCvStructure(input, signal, {
    apiKey: "fixture-key", request: async () => Response.json({}, { status: 429 }),
  }), undefined);
});

test("requires consent and rejects cross-site and oversized structure requests", async () => {
  const { input } = buildStructureSnapshot(draft(), "unsorted");
  const make = (body: object, headers?: Record<string, string>) => new Request("http://localhost/api/cv-structure", {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
  });
  assert.equal((await POST(make({ input }))).status, 400);
  assert.equal((await POST(make({ consent: true, input }, { origin: "https://other.example" }))).status, 403);
  assert.equal((await POST(make({ consent: true, input: ".".repeat(25_000) }))).status, 413);
});
