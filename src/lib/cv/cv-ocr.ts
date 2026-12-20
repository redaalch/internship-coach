import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib";
import { cvOcrErrors, MAX_CV_PDF_BYTES, MAX_CV_PDF_PAGES, MAX_EXPERIENCE_LENGTH } from "./experience.ts";

type OcrResult = { status: 200; text: string } | { status: number; error: string };
type Extraction = { pages: string[] } | { error: "unreadable" | "unavailable" | "tooMuchText" };
type ExtractPdf = (
  path: string, pages: number, language: "eng" | "fra+eng", signal: AbortSignal,
) => Promise<Extraction>;

const workerPath = join(process.cwd(), "workers", "ocr", "cv_ocr.py");
const maxOutputBytes = 1_048_576;

const extractPdf: ExtractPdf = (path, pageCount, language, signal) => new Promise(resolve => {
  const group = process.platform !== "win32";
  const child = spawn("python3", ["-B", workerPath, path, String(pageCount), language], {
    cwd: dirname(path),
    detached: group,
    stdio: ["ignore", "pipe", "ignore"],
  });
  const chunks: Buffer[] = [];
  let size = 0;
  let tooMuchText = false;

  function stop() {
    if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
    try {
      if (group) process.kill(-child.pid, "SIGKILL");
      else child.kill("SIGKILL");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") child.kill("SIGKILL");
    }
  }

  // close waits for stdout to drain and for the worker to exit before cleanup.
  child.on("error", () => {});
  child.stdout.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > maxOutputBytes) {
      tooMuchText = true;
      stop();
    } else {
      chunks.push(chunk);
    }
  });
  child.once("close", code => {
    signal.removeEventListener("abort", stop);
    if (tooMuchText) return resolve({ error: "tooMuchText" });
    if (code !== 0) return resolve({ error: code === 2 ? "unreadable" : "unavailable" });
    try {
      const pages: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (Array.isArray(pages) && pages.length === pageCount && pages.every(page => typeof page === "string")) {
        return resolve({ pages });
      }
    } catch {
      // An incomplete result cannot safely go into review.
    }
    resolve({ error: "unavailable" });
  });
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
});

export async function readCvPdf(
  pdf: Buffer,
  cancel: AbortSignal,
  { extract = extractPdf, timeout = 45_000, scratchRoot = tmpdir() }: {
    extract?: ExtractPdf;
    timeout?: number;
    scratchRoot?: string;
  } = {},
): Promise<OcrResult> {
  if (pdf.length > MAX_CV_PDF_BYTES) return { status: 413, error: cvOcrErrors.tooLarge };
  if (pdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return { status: 415, error: cvOcrErrors.choosePdf };
  }

  let pageCount: number;
  let language: "eng" | "fra+eng" = "fra+eng";
  try {
    const document = await PDFDocument.load(pdf, { throwOnInvalidObject: true, updateMetadata: false });
    pageCount = document.getPageCount();
    const tag = document.catalog.lookup(PDFName.of("Lang"));
    if ((tag instanceof PDFString || tag instanceof PDFHexString) && /^en(?:-|$)/iu.test(tag.decodeText().trim())) {
      language = "eng";
    }
  } catch {
    return { status: 422, error: cvOcrErrors.unreadable };
  }
  if (pageCount === 0) return { status: 422, error: cvOcrErrors.unreadable };
  if (pageCount > MAX_CV_PDF_PAGES) return { status: 422, error: cvOcrErrors.tooManyPages };

  const deadline = AbortSignal.timeout(timeout);
  const signal = AbortSignal.any([cancel, deadline]);
  let scratch: string | undefined;
  try {
    signal.throwIfAborted();
    scratch = await mkdtemp(join(scratchRoot, "internship-coach-ocr-"));
    const path = join(scratch, "cv.pdf");
    await writeFile(path, pdf, { mode: 0o600, signal });
    const result = await extract(path, pageCount, language, signal);
    signal.throwIfAborted();
    if ("error" in result) {
      return { status: result.error === "unavailable" ? 503 : 422, error: cvOcrErrors[result.error] };
    }
    const text = result.pages.map(page => page.trim()).filter(Boolean).join("\n\n");
    if (!text) return { status: 422, error: cvOcrErrors.unreadable };
    if (text.length > MAX_EXPERIENCE_LENGTH) return { status: 422, error: cvOcrErrors.tooMuchText };
    return { status: 200, text };
  } catch {
    return deadline.aborted
      ? { status: 504, error: cvOcrErrors.timeout }
      : { status: 503, error: cvOcrErrors.unavailable };
  } finally {
    if (scratch) await rm(scratch, { recursive: true, force: true });
  }
}
