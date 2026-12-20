import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test, { type TestContext } from "node:test";
import { PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from "pdf-lib";
import { POST } from "../../src/app/api/cv-ocr/route.ts";
import { readCvPdf } from "../../src/lib/cv/cv-ocr.ts";
import { cvOcrErrors, MAX_CV_PDF_BYTES, MAX_EXPERIENCE_LENGTH, reviewExperience } from "../../src/lib/cv/experience.ts";

const url = "https://coach.test/api/cv-ocr";
const scanPixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR1sAAAAASUVORK5CYII=";

async function makePdf(pages: number, imageOnly = false) {
  const document = await PDFDocument.create();
  const image = imageOnly ? await document.embedPng(scanPixel) : undefined;
  for (let i = 0; i < pages; i++) {
    const page = document.addPage();
    if (image) page.drawImage(image, { x: 40, y: 700, width: 60, height: 60 });
    else page.drawText("Fictional CV fixture " + (i + 1), { x: 40, y: 700 });
  }
  return document;
}

async function makeSizedPdf(size: number) {
  const document = await makePdf(1);
  const padding = document.context.nextRef();
  document.catalog.set(PDFName.of("FixturePadding"), padding);
  function saveWithPadding(length: number) {
    document.context.assign(padding, document.context.stream(new Uint8Array(length)));
    return document.save({ useObjectStreams: false });
  }
  const approximatePadding = size - 2_000;
  const first = await saveWithPadding(approximatePadding);
  const result = await saveWithPadding(approximatePadding + size - first.byteLength);
  assert.equal(result.byteLength, size);
  return Buffer.from(result);
}

const pdf = Buffer.from(await (await makePdf(1)).save());
const cancel = new AbortController().signal;

function upload(body: Uint8Array, contentLength?: number) {
  const headers = new Headers({ "Content-Type": "application/pdf" });
  if (contentLength !== undefined) headers.set("Content-Length", String(contentLength));
  return POST(new Request(url, { method: "POST", headers, body: new Uint8Array(body) }));
}

async function scratchFor(t: TestContext) {
  const scratch = await mkdtemp(join(tmpdir(), "coach-ocr-test-"));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  return scratch;
}

test("selects the language from PDF metadata and cleans private work files", async t => {
  const scratchRoot = await scratchFor(t);
  for (const [tag, language] of [["en-GB", "eng"], ["fr", "fra+eng"], ["", "fra+eng"]]) {
    const document = await makePdf(2);
    if (tag) document.catalog.set(PDFName.of("Lang"), PDFString.of(tag));
    const source = Buffer.from(await document.save());
    const result = await readCvPdf(source, cancel, {
      scratchRoot,
      extract: async (path, pageCount, selectedLanguage) => {
        assert.equal(pageCount, 2);
        assert.equal(selectedLanguage, language);
        assert.deepEqual(await readFile(path), source);
        assert.equal((await stat(path)).mode & 0o777, 0o600);
        await writeFile(join(dirname(path), "page.png"), "fixture");
        return { pages: ["Mon équipe a écrit l’API.", "J’ai testé les points d’accès."] };
      },
    });
    assert.deepEqual(result, { status: 200, text: "Mon équipe a écrit l’API.\n\nJ’ai testé les points d’accès." });
    assert.deepEqual(await readdir(scratchRoot), []);
  }
});

test("distinguishes an unreadable PDF, an unavailable reader, and oversized output", async t => {
  const scratchRoot = await scratchFor(t);
  for (const [output, error, status] of [
    [{ pages: [""] }, "unreadable", 422],
    [{ error: "unreadable" }, "unreadable", 422],
    [{ error: "unavailable" }, "unavailable", 503],
    [{ pages: ["a".repeat(MAX_EXPERIENCE_LENGTH + 1)] }, "tooMuchText", 422],
  ] as const) {
    const result = await readCvPdf(pdf, cancel, {
      scratchRoot,
      extract: async path => {
        await writeFile(join(dirname(path), "page.png"), "fixture");
        return "pages" in output ? { pages: [...output.pages] } : output;
      },
    });
    assert.deepEqual(result, { status, error: cvOcrErrors[error] });
    assert.deepEqual(await readdir(scratchRoot), []);
  }
});

test("stops a running reader and removes files on timeout or cancellation", async t => {
  const root = await scratchFor(t);
  const scratchRoot = join(root, "work");
  await mkdir(scratchRoot);
  const oldPath = process.env.PATH;
  process.env.PATH = root + ":" + oldPath;
  t.after(() => {
    if (oldPath === undefined) delete process.env.PATH;
    else process.env.PATH = oldPath;
  });
  await writeFile(join(root, "python3"), "#!/bin/sh\nprintf fixture > page.png\nsleep 20 &\nwait\n", { mode: 0o700 });

  const deadline = await readCvPdf(pdf, cancel, { timeout: 150, scratchRoot });
  assert.deepEqual(deadline, { status: 504, error: cvOcrErrors.timeout });
  assert.deepEqual(await readdir(scratchRoot), []);

  const controller = new AbortController();
  const pending = readCvPdf(pdf, controller.signal, { scratchRoot });
  let started = false;
  for (let i = 0; i < 50; i++) {
    const [directory] = await readdir(scratchRoot);
    if (directory && (await readdir(join(scratchRoot, directory))).includes("page.png")) {
      started = true;
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  controller.abort();
  assert.deepEqual(await pending, { status: 503, error: cvOcrErrors.unavailable });
  assert.ok(started, "the worker created a temporary image before cancellation");
  assert.deepEqual(await readdir(scratchRoot), []);
});

test("upload route rejects cross-site requests and bounds the body without a content length", async () => {
  const crossSite = new Request(url, {
    method: "POST", headers: { "Content-Type": "application/pdf", Origin: "https://other.test" }, body: pdf,
  });
  assert.equal((await POST(crossSite)).status, 403);
  const response = await upload(new Uint8Array(MAX_CV_PDF_BYTES + 1));
  assert.equal(response.status, 413);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("enforces type, five pages and 5,000,000 bytes before extraction", async () => {
  let calls = 0;
  const extract = async () => {
    calls++;
    return { pages: ["Fictional CV fixture"] };
  };
  assert.equal((await readCvPdf(Buffer.from("plain text"), cancel, { extract })).status, 415);
  for (const imageOnly of [false, true]) {
    const sixPages = Buffer.from(await (await makePdf(6, imageOnly)).save());
    const fivePages = Buffer.from(await (await makePdf(5, imageOnly)).save());
    const before = calls;
    assert.deepEqual(await readCvPdf(sixPages, cancel, { extract }), {
      status: 422, error: cvOcrErrors.tooManyPages,
    });
    assert.equal(calls, before);
    assert.equal((await readCvPdf(fivePages, cancel, { extract })).status, 200);
    assert.equal(calls, before + 1);
  }
  const oversized = await makeSizedPdf(MAX_CV_PDF_BYTES + 1);
  const before = calls;
  assert.equal((await readCvPdf(oversized, cancel, { extract })).status, 413);
  assert.equal(calls, before);
  assert.equal((await upload(oversized, oversized.byteLength)).status, 413);
  const atLimit = await makeSizedPdf(MAX_CV_PDF_BYTES);
  assert.equal((await upload(atLimit, atLimit.byteLength)).status, 200);
});

test("real upload recovers the scanned experience below a selectable header exactly once", async () => {
  const mixed = await readFile(new URL("../fixtures/mixed-cv.pdf", import.meta.url));
  const result = await upload(mixed);
  assert.equal(result.status, 200);
  const { text } = await result.json();
  const { sections } = reviewExperience("pdf", text);
  const lines = sections.flatMap(section => section.items.flatMap(item => item.wording.split("\n")));
  assert.equal(lines.filter(line => line === "Alex Example").length, 1);
  const experience = [
    "My teammate assembled the sensor board.",
    "I calibrated the sensor and documented six measurements.",
  ];
  assert.deepEqual(lines.filter(line => experience.includes(line)), experience);
  assert.deepEqual(sections.find(section => section.kind === "projects")?.items.map(item => item.wording), experience);
});

test("real upload keeps selectable headings and recovers outlined contributions once in reading order", async () => {
  const outlined = await readFile(new URL("../fixtures/outlined-cv.pdf", import.meta.url));
  const result = await upload(outlined);
  assert.equal(result.status, 200);
  const { text } = await result.json();
  const contributions = [
    "My teammate assembled the sensor board.",
    "I calibrated the sensor and documented six measurements.",
  ];
  const lines = text.split(/\n+/u);
  assert.deepEqual(lines.filter((line: string) => contributions.includes(line)), contributions);
  assert.equal(lines.filter((line: string) => line === "Alex Example").length, 1);
  assert.ok(lines.indexOf("Projects") < lines.indexOf(contributions[0]));
  assert.ok(lines.indexOf(contributions[1]) < lines.indexOf("Education"));
  const { sections } = reviewExperience("pdf", text);
  assert.deepEqual(sections.find(section => section.kind === "projects")?.items.map(item => item.wording), contributions);
});

test("keeps a short left sidebar separate from the longer main column", async () => {
  const document = await PDFDocument.create();
  const page = document.addPage([600, 800]);
  const left = ["Contact", "Student Example", "Languages", "English and French", "Interests", "Astronomy and baking"];
  const right = [
    "Profile", "Interested in electronics and computer science", "Professional Experience",
    "Example Lab | Engineer Intern", "June 2025 to August 2025", "Tested six circuits on the test bench.",
    "Education", "Bachelor of Computer Science",
  ];
  for (const [i, line] of right.entries()) {
    if (left[i]) page.drawText(left[i], { x: 35, y: 710 - i * 68, size: 11 });
    page.drawText(line, { x: 285, y: 685 - i * 65, size: 11 });
  }
  const result = await upload(await document.save());
  assert.equal(result.status, 200);
  const { text } = await result.json();
  assert.deepEqual(text.split(/\n+/u), [...left, ...right]);
  const roles = reviewExperience("pdf", text).sections.find(section => section.kind === "experience");
  assert.deepEqual(roles?.items, [
    { wording: "Example Lab | Engineer Intern\nJune 2025 to August 2025", entry: "role" },
    { wording: "Tested six circuits on the test bench.", attribution: "unclear" },
  ]);
});

test("keeps a main-column introduction above a sidebar and checks the gutter only on shared rows", async () => {
  const document = await PDFDocument.create();
  const page = document.addPage([600, 800]);
  const introduction = ["Student Example", "Interested in software and electronics"];
  const left = ["Contact", "sample@example.com", "Languages", "English and French", "Interests", "Astronomy and board games"];
  const right = ["Professional Experience", "Example Lab | Engineer Intern", "June 2025 to August 2025",
    "Tested six circuits on a bench.", "Education", "Bachelor of Computer Science"];
  introduction.forEach((line, i) => page.drawText(line, { x: 200, y: 780 - i * 24, size: 11 }));
  left.forEach((line, i) => page.drawText(line, { x: 44, y: 680 - i * 70, size: 16 }));
  right.forEach((line, i) => page.drawText(line, { x: 300, y: 676 - i * 70, size: 11 }));
  const response = await upload(await document.save());
  assert.equal(response.status, 200);
  const { text } = await response.json();
  assert.deepEqual(text.split(/\n+/u), [...introduction, ...left, ...right]);
});

test("reads selectable text when a PDF font maps a glyph to an XML control character", async () => {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage();
  page.drawText("Fictional Example# Tested six circuits.", { x: 40, y: 700, font });
  await font.embed();
  const cmap = [
    "/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
    "/CMapName /Test-Controls def", "/CMapType 2 def", "1 begincodespacerange", "<00> <FF>", "endcodespacerange",
    "1 beginbfchar", "<23> <0007>", "endbfchar", "endcmap",
    "CMapName currentdict /CMap defineresource pop", "end", "end",
  ].join("\n");
  const fontDictionary = document.context.lookup(font.ref, PDFDict);
  fontDictionary.set(PDFName.of("ToUnicode"), document.context.register(document.context.flateStream(cmap)));
  const result = await upload(await document.save());
  assert.equal(result.status, 200);
  const { text } = await result.json();
  assert.deepEqual(text.split(/\s+/u), ["Fictional", "Example", "Tested", "six", "circuits."]);
});
