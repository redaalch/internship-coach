import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import test from "node:test";
import { importPosting } from "../../src/lib/postings/posting-import.ts";
import { MAX_POSTING_LENGTH, reviewPosting, SAMPLE_POSTING } from "../../src/lib/postings/posting.ts";

const publicLink = "https://jobs.acme.com/internship";
const linkedIn = "https://fr.linkedin.com/jobs/view/qa-intern-at-acme-1234567890?trk=public_jobs";
const guest = "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/1234567890";
const keys = { apiKey: "firecrawl-fixture", zenRowsKey: "zenrows-fixture" };
const signal = new AbortController().signal;

function firecrawl(text: string, url = publicLink, title = "") {
  return Response.json({ success: true, data: { markdown: text, metadata: { url, title } } });
}

test("does not spend a fallback request when Firecrawl returns the posting", async () => {
  const calls: string[] = [];
  const result = await importPosting(publicLink, signal, { ...keys, request: async url => {
    calls.push(new URL(String(url)).hostname);
    return firecrawl(SAMPLE_POSTING);
  } });
  assert.deepEqual(calls, ["api.firecrawl.dev"]);
  assert.deepEqual(result, { status: 200, data: { url: publicLink, text: SAMPLE_POSTING } });
});

test("falls back from a LinkedIn sign-in redirect to the public guest posting and preserves the submitted link", async () => {
  const calls: string[] = [];
  const result = await importPosting(linkedIn, signal, { ...keys, request: async (url, options) => {
    const endpoint = new URL(String(url));
    calls.push(endpoint.hostname);
    if (endpoint.hostname === "api.firecrawl.dev") return firecrawl("# LinkedIn\nJoin now", "https://www.linkedin.com/authwall");
    assert.equal(endpoint.pathname, "/v1/");
    assert.equal(endpoint.searchParams.get("url"), guest);
    assert.equal(endpoint.searchParams.get("response_type"), "markdown");
    assert.equal(endpoint.searchParams.get("apikey"), keys.zenRowsKey);
    assert.equal(options?.redirect, "error");
    return new Response(SAMPLE_POSTING);
  } });
  assert.deepEqual(calls, ["api.firecrawl.dev", "api.zenrows.com"]);
  assert.deepEqual(result, { status: 200, data: { url: linkedIn, text: SAMPLE_POSTING } });
  assert.ok("data" in result);
  assert.equal(reviewPosting(result.data.text).deadline, "15 May");
});

test("supports direct ZenRows imports for ordinary pages and for a selected LinkedIn job", async () => {
  for (const [url, target] of [
    [publicLink, publicLink],
    ["https://www.linkedin.com/jobs/search/?currentJobId=1234567890", guest],
    ["https://sample.linkedin.com.jobs.acme.com/jobs/view/1234567890", "https://sample.linkedin.com.jobs.acme.com/jobs/view/1234567890"],
  ]) {
    const result = await importPosting(url, signal, { zenRowsKey: keys.zenRowsKey, request: async input => {
      const endpoint = new URL(String(input));
      assert.equal(endpoint.hostname, "api.zenrows.com");
      assert.equal(endpoint.searchParams.get("url"), target);
      return new Response(SAMPLE_POSTING);
    } });
    assert.equal(result.status, 200);
  }
});

test("uses the fallback when a LinkedIn sign-in screen returns 200 at the requested link", async () => {
  const result = await importPosting(linkedIn, signal, { ...keys, request: async input => {
    const host = new URL(String(input)).hostname;
    return host === "api.firecrawl.dev"
      ? firecrawl("[](https://www.linkedin.com/)\n\n## Join or sign in to find your next job", linkedIn)
      : new Response(SAMPLE_POSTING);
  } });
  assert.deepEqual(result, { status: 200, data: { url: linkedIn, text: SAMPLE_POSTING } });
});

test("offers paste after blocked or unreadable provider responses and bounds streamed text", async () => {
  for (const [body, status] of [
    ["# Sign in to view this posting", 502], ["# Expired job", 502],
    ["<!DOCTYPE html><html>Challenge</html>", 502], ["a".repeat(MAX_POSTING_LENGTH + 1), 422],
  ] as const) {
    const result = await importPosting(publicLink, signal, { ...keys, request: async input => {
      const host = new URL(String(input)).hostname;
      return host === "api.firecrawl.dev" ? new Response(null, { status: 403 }) : new Response(body);
    } });
    assert.equal(result.status, status);
    assert.ok("error" in result && /paste/i.test(result.error));
  }
});

test("reserves time for the fallback after the primary provider times out", async () => {
  const calls: string[] = [];
  const result = await importPosting(publicLink, signal, { ...keys, timeout: 150, request: async (input, options) => {
    const host = new URL(String(input)).hostname;
    calls.push(host);
    if (host === "api.firecrawl.dev") await wait(1_000, undefined, { signal: options?.signal ?? undefined });
    return new Response(SAMPLE_POSTING);
  } });
  assert.deepEqual(calls, ["api.firecrawl.dev", "api.zenrows.com"]);
  assert.equal(result.status, 200);
});

test("never starts the fallback after cancellation or for a non-public address", async () => {
  const cancelled = new AbortController();
  const calls: string[] = [];
  const request: typeof fetch = async input => {
    calls.push(new URL(String(input)).hostname);
    cancelled.abort();
    return new Response(null, { status: 502 });
  };
  assert.equal((await importPosting("http://127.0.0.1/job", signal, { ...keys, request })).status, 400);
  await importPosting(linkedIn, cancelled.signal, { ...keys, request });
  assert.deepEqual(calls, ["api.firecrawl.dev"]);
});
