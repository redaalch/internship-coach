import { isIP } from "node:net";
import { MAX_POSTING_LENGTH, MAX_POSTING_URL_LENGTH, type PostingSource } from "./posting.ts";

const firecrawlEndpoint = "https://api.firecrawl.dev/v2/scrape";
const zenRowsEndpoint = "https://api.zenrows.com/v1/";
const reservedHost = /(?:^|\.)(?:localhost|local|internal|test|invalid|lan|home|arpa|onion|example)$/iu;
const blockedHeadline = /^(?:access denied|forbidden|unauthorized|just a moment|attention required|verify (?:you are|you're) human|(?:join or )?sign in to (?:view|continue|find|apply)|login required|page not found|job not found|expired job|(?:this )?(?:job|posting|role) is no longer available|no longer accepting applications|connexion requise|offre introuvable)\b/iu;
const unreadable = "We couldn’t read that posting. Try again or paste the posting text.";
const timedOut = "Import took too long. Try again or paste the posting text.";
const tooLong = "The imported page is too long. Paste the relevant posting text to continue.";

export function publicPostingUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const input = value.trim();
  if (input.length > MAX_POSTING_URL_LENGTH || !/^https?:\/\//iu.test(input)) return null;

  try {
    const url = new URL(input);
    const hostname = url.hostname.replace(/\.$/u, "");
    if (url.username || url.password || url.port || !hostname.includes(".")
      || isIP(hostname) || reservedHost.test(hostname)) return null;
    return url.href.length <= MAX_POSTING_URL_LENGTH ? url.href : null;
  } catch {
    return null;
  }
}

type ScrapeResult = {
  success?: boolean;
  data?: {
    markdown?: string;
    metadata?: { url?: string; sourceURL?: string; title?: string; statusCode?: number; error?: string };
  };
};

type ImportFailure = { status: 400 | 422 | 502 | 503 | 504; error: string };
type ImportResult = { status: 200; data: PostingSource } | ImportFailure;

const unreadablePage: ImportFailure = { status: 502, error: unreadable };
const timeoutResult: ImportFailure = { status: 504, error: timedOut };
const oversizedPage: ImportFailure = { status: 422, error: tooLong };

function linkedInJobId(url: string) {
  const { hostname, pathname, searchParams } = new URL(url);
  if (!/(?:^|\.)linkedin\.com\.?$/iu.test(hostname)) return;
  const view = /^\/jobs\/view\/(?:[\w%.-]+-)?(\d+)\/?$/iu.exec(pathname);
  const fragment = /^\/jobs-guest\/jobs\/api\/jobPosting\/(\d+)\/?$/iu.exec(pathname);
  const selected = /^\/jobs(?:\/|$)/u.test(pathname) ? searchParams.get("currentJobId") : null;
  return view?.[1] ?? fragment?.[1] ?? (/^\d+$/u.test(selected ?? "") ? selected : undefined);
}

function scrapedPosting(text: unknown, url: string, title = ""): ImportResult {
  if (typeof text !== "string" || !text.trim()) return unreadablePage;
  if (text.length > MAX_POSTING_LENGTH) return oversizedPage;

  const headline = text.split(/\r?\n/u)
    .map(line => line.replace(/^[#*_>\s]+/u, ""))
    .filter(line => !line.startsWith("![") && !line.startsWith("[!["))
    .map(line => line.replace(/\[([^\]]*)\]\([^)]+\)/gu, "$1").trim())
    .find(line => /[\p{L}\p{N}]/u.test(line));
  if (!headline || blockedHeadline.test(title.trim()) || blockedHeadline.test(headline)
    || /^\s*(?:<!doctype|<(?:html|head|body|section|div)\b|\{)/iu.test(text)) return unreadablePage;
  return { status: 200, data: { url, text } };
}

async function attempt(
  fetchPosting: (signal: AbortSignal) => Promise<ImportResult>, timeout: number, cancel: AbortSignal,
): Promise<ImportResult> {
  if (cancel.aborted) return unreadablePage;
  if (timeout < 1) return timeoutResult;
  const deadline = AbortSignal.timeout(timeout);
  try {
    const result = await fetchPosting(AbortSignal.any([cancel, deadline]));
    return cancel.aborted ? unreadablePage : deadline.aborted ? timeoutResult : result;
  } catch {
    return deadline.aborted && !cancel.aborted ? timeoutResult : unreadablePage;
  }
}

function providerFailure(response: Response): ImportFailure | undefined {
  if (response.ok) return;
  void response.body?.cancel().catch(() => {});
  return response.status === 408 || response.status === 504 ? timeoutResult : unreadablePage;
}

async function fetchWithFirecrawl(url: string, apiKey: string, timeout: number, signal: AbortSignal, request: typeof fetch) {
  const response = await request(firecrawlEndpoint, {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      url, formats: ["markdown"], onlyMainContent: true, removeBase64Images: true,
      maxAge: 0, storeInCache: false, proxy: "basic", timeout,
    }),
    signal, redirect: "error", cache: "no-store",
  });
  const failure = providerFailure(response);
  if (failure) return failure;

  const result: ScrapeResult = await response.json();
  const metadata = result?.data?.metadata;
  const finalUrl = publicPostingUrl(metadata?.url ?? metadata?.sourceURL ?? url);
  if (!result?.success || !finalUrl || (metadata?.statusCode ?? 200) >= 400 || metadata?.error) return unreadablePage;
  const linkedInId = linkedInJobId(url);
  if (linkedInId && linkedInJobId(finalUrl) !== linkedInId) return unreadablePage;
  return scrapedPosting(result.data?.markdown, finalUrl, metadata?.title);
}

async function fetchWithZenRows(url: string, apiKey: string, signal: AbortSignal, request: typeof fetch) {
  const linkedInId = linkedInJobId(url);
  const target = linkedInId ? "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/" + linkedInId : url;
  const endpoint = new URL(zenRowsEndpoint);
  endpoint.search = new URLSearchParams({ apikey: apiKey, url: target, response_type: "markdown" }).toString();
  const response = await request(endpoint, { signal, redirect: "error", cache: "no-store" });
  const failure = providerFailure(response);
  if (failure) return failure;
  if (!response.body) return unreadablePage;
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type && type !== "text/plain" && type !== "text/markdown") {
    void response.body.cancel().catch(() => {});
    return unreadablePage;
  }

  const reader = response.body.getReader();
  try {
    const decoder = new TextDecoder();
    let text = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      text += decoder.decode(value, { stream: true });
      if (text.length > MAX_POSTING_LENGTH) {
        void reader.cancel().catch(() => {});
        return oversizedPage;
      }
    }
    return scrapedPosting(text + decoder.decode(), url);
  } finally {
    reader.releaseLock();
  }
}

export async function importPosting(
  value: unknown,
  cancel: AbortSignal,
  { apiKey, zenRowsKey, request = fetch, timeout = 30_000 }: {
    apiKey?: string;
    zenRowsKey?: string;
    request?: typeof fetch;
    timeout?: number;
  },
): Promise<ImportResult> {
  const url = publicPostingUrl(value);
  if (!url) {
    return { status: 400, error: "Enter a public posting link starting with https:// or http://." };
  }
  const firecrawl = apiKey?.trim();
  const zenRows = zenRowsKey?.trim();
  if (!firecrawl && !zenRows) {
    return { status: 503, error: "Link import is unavailable. Paste the posting text to continue." };
  }

  const end = performance.now() + timeout;
  // Reserve part of the existing import window for ZenRows when both keys are set.
  const primaryBudget = zenRows ? Math.ceil(timeout * 0.6) : timeout;
  const primary = firecrawl
    ? await attempt(signal => fetchWithFirecrawl(url, firecrawl, primaryBudget, signal, request), primaryBudget, cancel)
    : unreadablePage;
  if (primary.status === 200 || !zenRows || cancel.aborted) return primary;

  const fallback = await attempt(signal => fetchWithZenRows(url, zenRows, signal, request), Math.floor(end - performance.now()), cancel);
  return fallback.status === 502 && primary.status !== 502 ? primary : fallback;
}
