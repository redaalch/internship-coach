export class SavedRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function savedRequest<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...options, cache: "no-store" });
  } catch {
    throw new SavedRequestError(0, "We couldn’t connect. Try again.");
  }
  const data = await response.json().catch(() => undefined);
  if (!response.ok || !data) {
    throw new SavedRequestError(response.status, data?.error ?? "We couldn’t complete the request. Try again.");
  }
  return data as T;
}

export function jsonRequest(method: "POST" | "PATCH", data: object): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}
