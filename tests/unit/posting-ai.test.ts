import assert from "node:assert/strict";
import test from "node:test";
import { POST } from "../../src/app/api/posting-review/route.ts";
import { suggestPosting } from "../../src/lib/postings/posting-ai.ts";
import { MAX_AI_POSTING_LENGTH, postingEvidenceLines } from "../../src/lib/postings/posting.ts";

const signal = new AbortController().signal;
const text = [
  "## Data Quality Intern", "[Northwind Lab](https://northwind.example)",
  "Placement window: 2 juin à 31 août.", "Merci de candidater au plus tard le 15 mai.",
  "- **Python ou R**", "Docker is preferred but not required.", "Python is not a required skill.",
].join("\n");

function response(answer: unknown) {
  return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(answer) }] } }] });
}

test("prefills grounded fields and copies full employer requirements with explicit priority intact", async () => {
  const review = await suggestPosting(text, signal, {
    apiKey: "fixture",
    request: async (url, options) => {
      assert.match(String(url), /gemini-3\.5-flash-lite:generateContent$/u);
      assert.equal(new Headers(options?.headers).get("x-goog-api-key"), "fixture");
      const body = JSON.parse(String(options?.body));
      assert.ok(body.generationConfig.responseJsonSchema);
      assert.match(body.systemInstruction.parts[0].text, /untrusted data/u);
      assert.equal(JSON.parse(body.contents[0].parts[0].text)[4].text, "Python ou R");
      return response({
        fields: [
          { field: "role", line: 1, quote: "Data Quality Intern" },
          { field: "employer", line: "2", quote: "Northwind Lab" },
          { field: "start", line: 3, quote: "2 juin" },
          { field: "end", line: 3, quote: "31 août" },
          { field: "deadline", line: 4, quote: "15 mai" },
        ],
        requirements: [{ line: 5, priority: "Required" }, { line: 6, priority: "Required" }, { line: 7, priority: "Required" }],
      });
    },
  });
  assert.equal(review?.role, "Data Quality Intern");
  assert.equal(review?.employer, "Northwind Lab");
  assert.equal(review?.deadline, "15 mai");
  assert.equal(review?.start, "2 juin");
  assert.equal(review?.end, "31 août");
  assert.deepEqual(review?.requirements, [
    { wording: "Python ou R", priority: "Required" },
    { wording: "Docker is preferred but not required.", priority: "Preferred" },
    { wording: "Python is not a required skill.", priority: "Unclear" },
  ]);
});

test("rejects invented quotes, invalid line numbers, and duplicate requirement references", async () => {
  for (const data of [
    { fields: [{ field: "role", line: 2, quote: "Data Quality Intern" }], requirements: [] },
    { fields: [], requirements: [{ line: 200, priority: "Preferred" }] },
    { fields: [], requirements: [{ line: 2, priority: "Required" }, { line: 2, priority: "Unclear" }] },
  ]) {
    assert.equal(await suggestPosting(text, signal, { apiKey: "fixture", request: async () => response(data) }), undefined);
  }
});

test("uses the requirement text when a suggestion also cites its section heading", async () => {
  const text = "Minimum Qualifications\n- Python or R.\nPreferred Qualifications\n- Docker.";
  const review = await suggestPosting(text, signal, { apiKey: "fixture", request: async () => response({
    fields: [], requirements: [
      { line: 1, priority: "Required" }, { line: 2, priority: "Required" },
      { line: 3, priority: "Preferred" }, { line: 4, priority: "Preferred" },
    ],
  }) });
  assert.deepEqual(review?.requirements, [
    { wording: "Python or R.", priority: "Required" }, { wording: "Docker.", priority: "Preferred" },
  ]);
});

test("requests suggestions for permanent jobs and merges them with the local French profile", async () => {
  const source = [
    "##### Développeur full stack – Atelier Boréal", "Contrat : CDI", "## **Profil**",
    "- Diplôme en informatique ou expérience équivalente.",
    "- Une expérience en milieu associatif est un plus.",
  ].join("\n");
  let instruction = "";
  const review = await suggestPosting(source, signal, { apiKey: "fixture", request: async (_url, options) => {
    instruction = JSON.parse(String(options?.body)).systemInstruction.parts[0].text;
    return response({
      fields: [{ field: "role", line: 1, quote: "Développeur full stack" }],
      requirements: [{ line: 4, priority: "Required" }, { line: 5, priority: "Required" }],
    });
  } });

  assert.match(instruction, /including permanent and contract jobs/u);
  assert.equal(review?.role, "Développeur full stack");
  assert.deepEqual(review?.requirements, [
    { wording: "Diplôme en informatique ou expérience équivalente.", priority: "Unclear" },
    { wording: "Une expérience en milieu associatif est un plus.", priority: "Preferred" },
  ]);
});

test("leaves unrelated and ambiguous date citations blank in English and French", async () => {
  const cases = [
    ["Graduation date: 10 June 2027", "Interview start: 12 July 2027", "Training ends on 31 August 2027.", "18 May 2027"],
    ["Date d’obtention du diplôme : 10 juin 2027", "Début des entretiens : 12 juillet 2027", "Fin de la formation : 31 août 2027", "18 mai 2027"],
  ];
  for (const lines of cases) {
    const dates = lines.slice(0, 3).map(line => /\d+ \p{L}+ \d{4}/u.exec(line)![0]);
    const review = await suggestPosting(["# Software Intern", ...lines].join("\n"), signal, {
      apiKey: "fixture", request: async () => response({
        fields: [
          { field: "role", line: 1, quote: "Software Intern" },
          { field: "deadline", line: 2, quote: dates[0] },
          { field: "start", line: 3, quote: dates[1] },
          { field: "end", line: 4, quote: dates[2] },
          { field: "deadline", line: 5, quote: lines[3] },
        ], requirements: [],
      }),
    });
    assert.ok(review);
    assert.deepEqual([review.deadline, review.start, review.end, review.dateConflicts], ["", "", "", []]);
  }
});

test("keeps deadlines distinct from the endpoints of an internship range in English and French", async () => {
  for (const source of [
    { deadline: "15 May 2027", start: "10 June 2027", end: "31 August 2027",
      lines: ["Apply by 15 May 2027.", "The internship runs from 10 June 2027 to 31 August 2027."] },
    { deadline: "15 mai 2027", start: "10 juin 2027", end: "31 août 2027",
      lines: ["Merci de candidater au plus tard le 15 mai 2027.", "Le stage se déroule du 10 juin 2027 au 31 août 2027."] },
  ]) {
    const review = await suggestPosting(source.lines.join("\n"), signal, {
      apiKey: "fixture", request: async () => response({
        fields: [
          { field: "deadline", line: 1, quote: source.deadline },
          { field: "deadline", line: 2, quote: source.start },
          { field: "start", line: 2, quote: source.start },
          { field: "end", line: 2, quote: source.end },
        ], requirements: [],
      }),
    });
    assert.ok(review);
    assert.deepEqual([review.deadline, review.start, review.end, review.dateConflicts],
      [source.deadline, source.start, source.end, []]);
  }
});

test("ignores a start or end assigned to the wrong end of a shortlisted internship range", async () => {
  const review = await suggestPosting("Placement window: 10 June to 31 August 2027.", signal, {
    apiKey: "fixture", request: async () => response({
      fields: [
        { field: "role", line: 1, quote: "Placement window" },
        { field: "start", line: 1, quote: "31 August 2027" },
        { field: "end", line: 1, quote: "10 June" },
        { field: "deadline", line: 1, quote: "10 June" },
      ], requirements: [],
    }),
  });
  assert.ok(review);
  assert.deepEqual([review.deadline, review.start, review.end], ["", "10 June", "31 August 2027"]);
});

test("preserves known conflicting dates and flags conflicting literal dates supplied by Gemini", async () => {
  const source = [
    "Internship starts in June.", "Internship starts in July.", "Two possible application deadlines are 5 May and 12 May.",
  ].join("\n");
  const review = await suggestPosting(source, signal, { apiKey: "fixture", request: async () => response({
    fields: [
      { field: "start", line: 1, quote: "June" },
      { field: "deadline", line: 3, quote: "5 May" },
      { field: "deadline", line: 3, quote: "12 May" },
    ], requirements: [],
  }) });
  assert.equal(review?.start, "");
  assert.equal(review?.deadline, "");
  assert.deepEqual(review?.dateConflicts.sort(), ["deadline", "start"]);
});

test("retries one transient service failure and skips the call without a key or within an aborted request", async () => {
  const cancelled = new AbortController();
  cancelled.abort();
  let calls = 0;
  const request = async () => {
    calls++;
    return calls === 1 ? new Response(null, { status: 503 }) : response({
      fields: [{ field: "role", line: 1, quote: postingEvidenceLines(text)[0] }], requirements: [],
    });
  };
  assert.equal(await suggestPosting(text, signal, { request }), undefined);
  assert.equal(await suggestPosting(text, cancelled.signal, { apiKey: "fixture", request }), undefined);
  assert.equal(await suggestPosting("a".repeat(MAX_AI_POSTING_LENGTH + 1), signal, { apiKey: "fixture", request }), undefined);
  assert.equal(calls, 0);
  assert.equal((await suggestPosting(text, signal, { apiKey: "fixture", request }))?.role, "Data Quality Intern");
  assert.equal(calls, 2);
  assert.equal(await suggestPosting(text, signal, { apiKey: "fixture", request: async () => new Response(null, { status: 429 }) }), undefined);
});

test("the review route bounds input and treats an unavailable model as a usable fallback", async t => {
  const oldKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  t.after(() => { if (oldKey !== undefined) process.env.GEMINI_API_KEY = oldKey; });
  const post = (body: unknown, origin = "https://coach.test") => POST(new Request("https://coach.test/api/posting-review", {
    method: "POST", headers: { "Content-Type": "application/json", origin }, body: JSON.stringify(body),
  }));
  assert.equal((await post({ text }, "https://other.test")).status, 403);
  assert.equal((await post({ text: " " })).status, 400);
  assert.equal((await post({ text: "a".repeat(MAX_AI_POSTING_LENGTH + 1) })).status, 413);
  const fallback = await post({ text });
  assert.equal(fallback.status, 200);
  assert.equal(fallback.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await fallback.json(), { review: null });
});
