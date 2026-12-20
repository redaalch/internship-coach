import { importPosting } from "../../../lib/postings/posting-import.ts";

export const runtime = "nodejs";

const maxRequestBytes = 16_384;
const responseHeaders = { "Cache-Control": "no-store" };

function failure(error: string, status: number) {
  return Response.json({ error }, { status, headers: responseHeaders });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (request.headers.get("sec-fetch-site") === "cross-site"
    || (origin && origin !== "https://" + host && origin !== "http://" + host)) {
    return failure("Open Internship Coach to import a posting.", 403);
  }
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json" || !request.body) {
    return failure("Enter a public posting link to import.", 415);
  }
  if (Number(request.headers.get("content-length")) > maxRequestBytes) {
    return failure("The posting link is too long.", 413);
  }

  let url: unknown;
  const reader = request.body.getReader();
  try {
    const decoder = new TextDecoder();
    let bytes = 0;
    let body = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxRequestBytes) {
        void reader.cancel().catch(() => {});
        return failure("The posting link is too long.", 413);
      }
      body += decoder.decode(value, { stream: true });
    }
    url = JSON.parse(body + decoder.decode())?.url;
  } catch {
    return failure("Enter a public posting link to import.", 400);
  } finally {
    reader.releaseLock();
  }

  const result = await importPosting(url, request.signal, {
    apiKey: process.env.FIRECRAWL_API_KEY, zenRowsKey: process.env.ZENROWS_API_KEY,
  });
  return "data" in result
    ? Response.json(result.data, { headers: responseHeaders })
    : failure(result.error, result.status);
}
