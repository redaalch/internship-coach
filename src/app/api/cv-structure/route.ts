import { maxStructureRequestBytes, readStructureInput, type StructureMove } from "../../../lib/cv/cv-structure.ts";
import { suggestCvStructure } from "../../../lib/cv/cv-structure-ai.ts";

export const runtime = "nodejs";

function result(status: number, moves?: StructureMove[]) {
  return Response.json({ moves: moves ?? null }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (request.headers.get("sec-fetch-site") === "cross-site"
    || (origin && origin !== "https://" + host && origin !== "http://" + host)) return result(403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" || !request.body) return result(415);
  if (Number(request.headers.get("content-length")) > maxStructureRequestBytes) return result(413);

  let payload: { consent?: unknown; input?: unknown } | null;
  const reader = request.body.getReader();
  try {
    const decoder = new TextDecoder();
    let body = "";
    let bytes = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxStructureRequestBytes) {
        void reader.cancel().catch(() => {});
        return result(413);
      }
      body += decoder.decode(value, { stream: true });
    }
    payload = JSON.parse(body + decoder.decode());
  } catch {
    return result(400);
  } finally {
    reader.releaseLock();
  }
  if (payload?.consent !== true) return result(400);
  const input = readStructureInput(payload.input);
  if (!input) return result(400);
  const moves = await suggestCvStructure(input, request.signal, { apiKey: process.env.GEMINI_API_KEY });
  return moves ? result(200, moves) : result(503);
}
