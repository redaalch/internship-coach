export const geminiEndpoint = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

export async function readGeminiJson(response: Response, signal: AbortSignal): Promise<unknown> {
  if (!response.ok || signal.aborted) return;
  const result = await response.json();
  const candidate = result?.candidates?.[0];
  if (candidate?.finishReason !== "STOP" || !Array.isArray(candidate.content?.parts)) return;
  const answer = candidate.content.parts
    .map((part: { text?: unknown; thought?: boolean }) => !part?.thought && typeof part?.text === "string" ? part.text : "")
    .join("");
  if (!answer || answer.length > 32_768 || signal.aborted) return;
  return JSON.parse(answer);
}
