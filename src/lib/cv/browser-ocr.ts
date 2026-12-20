import { getDocument, GlobalWorkerOptions, OPS, type PDFPageProxy } from "pdfjs-dist";
import type { Worker } from "tesseract.js";
import { cvOcrErrors, MAX_CV_PDF_BYTES, MAX_CV_PDF_PAGES, MAX_EXPERIENCE_LENGTH } from "./experience";

const assets = new URL("/pdf-assets/", location.origin).href;
GlobalWorkerOptions.workerSrc = assets + "pdf.worker.min.mjs";

async function recognize(page: PDFPageProxy, worker: Worker, signal: AbortSignal) {
  const size = page.getViewport({ scale: 1 });
  const scale = Math.min(2.5, 2600 / Math.max(size.width, size.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const render = page.render({ canvas, viewport });
  const cancel = () => render.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await render.promise;
    signal.throwIfAborted();
    return (await worker.recognize(canvas)).data.text.trim();
  } finally {
    signal.removeEventListener("abort", cancel);
    canvas.width = canvas.height = 0;
  }
}

export async function extract(file: File, signal: AbortSignal) {
  if (file.size > MAX_CV_PDF_BYTES) throw new Error(cvOcrErrors.tooLarge);
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-") throw new Error(cvOcrErrors.choosePdf);
  const task = getDocument({
    data, standardFontDataUrl: assets + "standard_fonts/", wasmUrl: assets + "wasm/",
    cMapUrl: assets + "cmaps/", cMapPacked: true, maxImageSize: 24_000_000,
  });
  let worker: Worker | undefined;
  const stop = () => { void task.destroy(); void worker?.terminate(); };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_CV_PDF_PAGES) throw new Error(cvOcrErrors.tooManyPages);
    const pages: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      const text = items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "").join("").trim();
      // A selectable header alone can conceal a scanned body. Recognize the
      // whole rendered page once in that case to avoid repeating the header.
      const hasImage = text.length < 300 && (await page.getOperatorList()).fnArray.some(
        op => op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject,
      );
      if (!text || hasImage) {
        if (!worker) {
          const { createWorker } = await import("tesseract.js");
          worker = await createWorker(["eng", "fra"], 1, {
            workerPath: assets + "worker.min.js", corePath: assets, langPath: assets,
            workerBlobURL: false, cacheMethod: "none",
          });
        }
        signal.throwIfAborted();
        pages.push(await recognize(page, worker, signal) || text);
      } else pages.push(text);
      page.cleanup();
    }
    const result = pages.filter(Boolean).join("\n\n");
    if (!result) throw new Error(cvOcrErrors.unreadable);
    if (result.length > MAX_EXPERIENCE_LENGTH) throw new Error(cvOcrErrors.tooMuchText);
    return result;
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
