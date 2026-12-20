import { MAX_AI_POSTING_LENGTH } from "../../../lib/postings/posting.ts";
import { suggestPosting } from "../../../lib/postings/posting-ai.ts";

export const runtime = "nodejs";

// A JSON escape can use six bytes per code unit.
const maxRequestBytes = MAX_AI_POSTING_LENGTH * 6 + 64;
const headers = { "Cache-Control": "no-store" };

function result(status: number, review: Awaited<ReturnType<typeof suggestPosting>> = undefined) {
  return Response.json({ review: review ?? null }, { status, headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (request.headers.get("sec-fetch-site") === "cross-site"
    || (origin && origin !== "https://" + host && origin !== "http://" + host)) return result(403);

  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json" || !request.body) return result(415);
  if (Number(request.headers.get("content-length")) > maxRequestBytes) return result(413);

  let text: unknown;
  const reader = request.body.getReader();
  try {
    const decoder = new TextDecoder();
    let body = "";
    let bytes = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxRequestBytes) {
        void reader.cancel().catch(() => {});
        return result(413);
      }
      body += decoder.decode(value, { stream: true });
    }
    text = JSON.parse(body + decoder.decode())?.text;
  } catch {
    return result(400);
  } finally {
    reader.releaseLock();
  }

  if (typeof text !== "string" || !text.trim()) return result(400);
  if (text.length > MAX_AI_POSTING_LENGTH) return result(413);
  const review = await suggestPosting(text, request.signal, { apiKey: process.env.GEMINI_API_KEY });
  return result(200, review);
}
