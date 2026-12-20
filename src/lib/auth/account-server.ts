import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { z } from "zod";

export function accountResponse(status: number, data: object = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function accountClient() {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key } = process.env;
  if (!url?.trim() || !key?.trim() || key.startsWith("sb_secret_")) return;
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: updates => {
        for (const { name, value, options } of updates) {
          cookieStore.set(name, value, { ...options, httpOnly: true, sameSite: "lax", path: "/" });
        }
      },
    },
    cookieOptions: { secure: !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::|\/|$)/u.test(url) },
  });
}

export async function currentAccount() {
  try {
    const client = await accountClient();
    if (!client) return accountResponse(503, { error: "Accounts are unavailable right now." });
    const { data, error } = await client.auth.getUser();
    if (data.user) return { client, user: data.user };
    if (error && (error.status === 0 || (error.status ?? 0) >= 500)) {
      return accountResponse(503, { error: "Accounts are unavailable right now." });
    }
    return accountResponse(401, { error: "Sign in to continue." });
  } catch {
    return accountResponse(503, { error: "Accounts are unavailable right now." });
  }
}

export function sameAccountOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  return request.headers.get("sec-fetch-site") !== "cross-site"
    && (!origin || origin === "http://" + host || origin === "https://" + host);
}

export async function accountInput<T>(request: Request, schema: z.ZodType<T>, limit: number) {
  if (!sameAccountOrigin(request)) return accountResponse(403, { error: "This request must come from Internship Coach." });
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json" || !request.body) {
    return accountResponse(415, { error: "Use a JSON request." });
  }
  if (Number(request.headers.get("content-length")) > limit) return accountResponse(413, { error: "This save is too large." });

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    let body = "";
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        return accountResponse(413, { error: "This save is too large." });
      }
      body += decoder.decode(value, { stream: true });
    }
    const parsed = schema.safeParse(JSON.parse(body + decoder.decode()));
    if (parsed.success) return parsed.data;
  } catch {
    // Malformed requests use the same response as invalid fields.
  } finally {
    reader.releaseLock();
  }
  return accountResponse(400, { error: "Check the information and try again." });
}
