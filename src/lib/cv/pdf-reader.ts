import { cvOcrErrors } from "./experience";

export const inBrowser = process.env.NEXT_PUBLIC_PDF_READER === "browser";

// Use one response shape for the native worker and the browser implementation.
export async function readPdf(file: File, signal: AbortSignal): Promise<Response> {
  if (!inBrowser) return fetch("/api/cv-ocr", {
    method: "POST", headers: { "Content-Type": "application/pdf" }, body: file, signal,
  });
  try {
    const { extract } = await import("./browser-ocr");
    const text = await extract(file, signal);
    return Response.json({ text });
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    const known = Object.values(cvOcrErrors).find(message => error instanceof Error && message === error.message);
    return Response.json({ error: known ?? cvOcrErrors.unreadable }, { status: 422 });
  }
}
