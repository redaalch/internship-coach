import { readStructureInput, readStructureMoves, type StructureMove } from "./cv-structure.ts";
import { geminiEndpoint, readGeminiJson } from "../ai/gemini.ts";

const instructions = `Check CV structure using only the supplied generic cues and IDs. The items are records with their current section, optional current group or section ID (at), a nearby named group found in source order (near), cues from the item, and cues from nearby source lines (context).
Return a move only when the item's cues and local context make a better destination clear. A language-proficiency item belongs in languages. When an Unsorted item has "skills-list" and "technology", its near ID identifies a named experience or project group, and its context includes the corresponding "job-title" or "project" cue, use the near ID. That is a list attached to an entry. Use general skills for a standalone skills list. Keep technology lists already inside the matching group there. Prefer a suitable existing destination over a new section. A nearby group alone is weak evidence. Do not move an item just because it has cues from more than one category.
Use only provided item and destination IDs. Leave uncertain items where they are. Do not create wording, infer who did work, or suggest changes other than whole-item moves. Return {"moves":[]} if there are no clear improvements.`;

export async function suggestCvStructure(value: unknown, cancel: AbortSignal, {
  apiKey, request = fetch, timeout = 15_000,
}: { apiKey?: string; request?: typeof fetch; timeout?: number }): Promise<StructureMove[] | undefined> {
  const input = readStructureInput(value);
  if (!input || !apiKey?.trim() || cancel.aborted) return;
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(timeout)]);
  try {
    const response = await request(geminiEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey.trim() },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(input) }] }],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 1200,
          thinkingConfig: { thinkingLevel: "minimal" },
          responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object",
            properties: { moves: { type: "array", items: {
              type: "object",
              properties: { item: { type: "string" }, destination: { type: "string" } },
              required: ["item", "destination"],
            } } },
            required: ["moves"],
          },
        },
      }),
      signal,
      cache: "no-store",
      redirect: "error",
    });
    return readStructureMoves(await readGeminiJson(response, signal), input);
  } catch {
    return;
  }
}
