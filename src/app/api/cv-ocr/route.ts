import { readCvPdf } from "../../../lib/cv/cv-ocr.ts";
import { cvOcrErrors, MAX_CV_PDF_BYTES } from "../../../lib/cv/experience.ts";

export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };

function failure(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (request.headers.get("sec-fetch-site") === "cross-site"
    || (origin && origin !== "https://" + host && origin !== "http://" + host)) {
    return failure("Open Internship Coach to upload a PDF.", 403);
  }

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/pdf" || !request.body) return failure(cvOcrErrors.choosePdf, 415);
  if (Number(request.headers.get("content-length")) > MAX_CV_PDF_BYTES) return failure(cvOcrErrors.tooLarge, 413);

  const chunks: Uint8Array[] = [];
  let bytes = 0;
  const reader = request.body.getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_CV_PDF_BYTES) {
        void reader.cancel().catch(() => {});
        return failure(cvOcrErrors.tooLarge, 413);
      }
      chunks.push(value);
    }
  } catch {
    return failure(cvOcrErrors.unreadable, 400);
  } finally {
    reader.releaseLock();
  }

  const result = await readCvPdf(Buffer.concat(chunks, bytes), request.signal);
  return "text" in result ? Response.json({ text: result.text }, { headers }) : failure(result.error, result.status);
}
