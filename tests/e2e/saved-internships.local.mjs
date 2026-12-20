import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const config = { ...Object.assign({}, ...[".env", ".env.local"].filter(existsSync).map(path => parseEnv(readFileSync(path, "utf8")))),
  ...process.env };
const app = config.COACH_TEST_URL || "http://127.0.0.1:3000";
const supabase = config.SUPABASE_URL;
const key = config.SUPABASE_PUBLISHABLE_KEY;
const loopback = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/u;
assert.ok(key && loopback.test(app) && loopback.test(supabase ?? ""), "Use local app and Supabase URLs and a publishable key.");

const initial = "I tested six endpoints and documented the failures.";
const corrected = "I tested eight endpoints and documented the failures.";
const teammate = "My teammate built the API.";
const question = "Can I start in the second week of June?";
const accountPassword = "Fictional-student-24681!";
const path = "/api/saved-internships";
const roleA = "Application Testing Intern";
const roleB = "API Quality Intern";
const cv = ["Alex Fictional", "private-fixture@example.test", "", "Projects", "Campus access project", initial, teammate].join("\n");

function fictionalPosting(role, company, deadline) {
  return ["# " + role, "Employer: " + company, "Application deadline: " + deadline, "Internship period: June to August 2027",
    "", "## Required qualifications", "- Test API endpoints and document failures.", "- Build an API."].join("\n");
}

function dbClient() {
  return createClient(supabase, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

const browser = await chromium.launch(config.CHROME_PATH ? { executablePath: config.CHROME_PATH } : {});
try {
  for (const width of [1280, 320]) {
    const tag = width + "-" + crypto.randomUUID().slice(0, 8);
    const ownerEmail = "coach-owner-" + tag + "@example.com";
    const otherEmail = "coach-other-" + tag + "@example.com";
    const viewport = { width, height: width === 320 ? 760 : 900 };
    const errors = [];
    const external = [];

    async function context() {
      const ctx = await browser.newContext({ viewport });
      await ctx.route("**/*", route => {
        const origin = new URL(route.request().url()).origin;
        if (origin === new URL(app).origin) return route.continue();
        external.push(origin);
        return route.abort();
      });
      return ctx;
    }
    async function pageIn(ctx) {
      const page = await ctx.newPage();
      page.setDefaultTimeout(12_000);
      page.on("pageerror", error => errors.push(error.message));
      return page;
    }
    const visibleText = (page, text) => page.getByText(text, { exact: true }).filter({ visible: true }).first().waitFor();
    const heading = (page, name) => page.getByRole("heading", { name, exact: true }).waitFor();
    const button = (page, name) => page.getByRole("button", { name, exact: true });
    const link = (page, name) => page.getByRole("link", { name, exact: true });
    const openList = page => page.goto(new URL("/saved-internships", app).href);
    const api = (suffix = "") => new URL(path + suffix, app).href;

    async function fits(page) {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "Unexpected page overflow at " + width + "px");
    }
    async function signIn(page, email, create = false) {
      if (create) await button(page, "Create an account").click();
      const emailField = page.getByLabel("Email", { exact: true });
      const passwordField = page.getByLabel("Password", { exact: true });
      await emailField.fill(email);
      await emailField.press("Tab");
      assert.equal(await passwordField.evaluate(el => el === document.activeElement), true);
      await passwordField.fill(accountPassword);
      await button(page, create ? "Create account" : "Sign in").click();
    }
    async function post(page, role, company, deadline) {
      // Returning through Change source keeps the previously selected input method.
      const paste = button(page, "Paste text");
      await paste.or(page.getByLabel("Posting text", { exact: true })).waitFor();
      if (await paste.isVisible()) await paste.click();
      await page.getByLabel("Use Gemini suggestions").uncheck();
      await page.getByLabel("Posting text").fill(fictionalPosting(role, company, deadline));
      await button(page, "Review posting").click();
      await button(page, "Confirm posting").click();
      await heading(page, "Posting confirmed");
    }
    async function experienceField(page, wording) {
      await button(page, "Confirm experience").waitFor();
      const textarea = page.locator("textarea").filter({ hasText: wording }).first();
      await textarea.waitFor({ state: "attached" });
      const id = await textarea.getAttribute("id");
      await textarea.evaluate(el => {
        for (let parent = el.parentElement; parent; parent = parent.parentElement) if (parent.tagName === "DETAILS") parent.open = true;
      });
      return { textarea, owner: page.locator('[id="' + id.replace(/^wording-/, "attribution-") + '"]') };
    }
    async function saveDecision(page, action, reason, openQuestion, label) {
      if (label === "Save decision" && await button(page, "Continue to decision").isVisible()) {
        await button(page, "Continue to decision").click();
      } else if (await button(page, "Record a next step").isVisible()) {
        await button(page, "Record a next step").click();
      } else if (await button(page, "Edit decision").isVisible()) {
        await button(page, "Edit decision").click();
      }
      await page.getByRole("radio", { name: action }).check();
      await page.getByLabel("Reason or next step (optional)").fill(reason);
      await page.getByLabel("Open question for the employer (optional)").fill(openQuestion);
      await button(page, label).click();
    }
    async function list(ctx) {
      const response = await ctx.request.get(api());
      assert.equal(response.status(), 200);
      return (await response.json()).internships;
    }

    const guest = await context();
    const page = await pageIn(guest);
    await page.goto(app);
    await link(page, "Compare an internship").click();
    await post(page, roleA, "North Lab", "15 May 2027");
    await link(page, "Add your experience").click();
    await button(page, "Paste CV text").click();
    await page.getByLabel("CV text").fill(cv);
    await button(page, "Review experience").click();
    await (await experienceField(page, initial)).owner.selectOption("own");
    await (await experienceField(page, teammate)).owner.selectOption("others");
    await button(page, "Confirm experience").click();
    await link(page, "Compare requirements").click();
    await visibleText(page, initial);
    await saveDecision(page, "Ask the employer", "Confirm the start date.", question, "Save decision");
    await heading(page, "Keep this decision");
    await visibleText(page, question);
    await button(page, "Cancel").waitFor();
    await fits(page);
    await button(page, "Cancel").click();
    await heading(page, "What will you do next?");
    assert.equal(await page.getByLabel("Open question for the employer (optional)").inputValue(), question);
    await button(page, "Back to comparison").click();
    await visibleText(page, question);
    await visibleText(page, initial);
    await button(page, "Save internship").click();
    await signIn(page, ownerEmail, true);
    await visibleText(page, "Internship saved.");
    assert.equal((await list(guest)).length, 1);

    await link(page, "Correct your experience").click();
    const own = await experienceField(page, initial);
    await own.textarea.fill(corrected);
    await page.goto(new URL("/comparison", app).href);
    await button(page, "Refresh comparison").click();
    await visibleText(page, "The comparison couldn’t refresh.");
    await visibleText(page, initial);
    await link(page, "Review edits").click();
    assert.equal(await (await experienceField(page, corrected)).textarea.inputValue(), corrected);
    await button(page, "Confirm experience").click();
    await link(page, "Compare requirements").click();
    await visibleText(page, corrected);
    await link(page, "Review posting").click();
    await button(page, "Change source").click();
    await post(page, roleB, "Cedar Lab", "28 May 2027");
    await link(page, "Compare requirements").click();
    await visibleText(page, corrected);

    // Commit B with the real API, then lose its response. The retry must reuse the same record.
    let firstWrite = true;
    await page.route("**/api/saved-internships", async route => {
      if (!firstWrite || route.request().method() !== "POST") return route.continue();
      firstWrite = false;
      const committed = await route.fetch();
      assert.equal(committed.status(), 201);
      await route.fulfill({ status: 503, json: { error: "The save response was interrupted." } });
    });
    const retryReason = "Confirm the technical scope first.";
    await saveDecision(page, "Decide later", retryReason, "", "Save decision");
    await heading(page, "Save your decision");
    await button(page, "Retry save").waitFor();
    await visibleText(page, retryReason);
    const beforeRetry = await list(guest);
    assert.equal(beforeRetry.length, 2);
    const savedB = await guest.request.get(api("/" + beforeRetry.find(item => item.posting.role === roleB).id));
    assert.ok(JSON.stringify((await savedB.json()).internship.evidence).includes(corrected));
    await button(page, "Retry save").click();
    await visibleText(page, "Internship saved.");
    const afterRetry = await list(guest);
    assert.deepEqual(afterRetry, beforeRetry);
    const a = afterRetry.find(item => item.posting.role === roleA);
    const b = afterRetry.find(item => item.posting.role === roleB);
    assert.ok(a && b && a.id !== b.id);
    await openList(page);
    await button(page, "Sign out").click();
    await heading(page, "Sign in to see saved internships");
    assert.equal((await guest.request.get(api())).status(), 401);
    await guest.close();

    const fresh = await context();
    const reopened = await pageIn(fresh);
    await openList(reopened);
    await signIn(reopened, ownerEmail);
    await link(reopened, "Open " + roleA).click();
    await heading(reopened, roleA);
    await visibleText(reopened, initial);
    await visibleText(reopened, question);
    await visibleText(reopened, teammate);
    assert.equal(await reopened.getByText(corrected, { exact: true }).count(), 0);
    await fits(reopened);
    await link(reopened, "Back to saved internships").click();
    await link(reopened, "Open " + roleB).click();
    await heading(reopened, roleB);
    await visibleText(reopened, corrected);
    assert.equal(await reopened.getByText(initial, { exact: true }).count(), 0);
    let firstEdit = true;
    await reopened.route("**/api/saved-internships/" + b.id, async route => {
      if (!firstEdit || route.request().method() !== "PATCH") return route.continue();
      firstEdit = false;
      const committed = await route.fetch();
      assert.equal(committed.status(), 200);
      await route.fulfill({ status: 503, json: { error: "The edit response was interrupted." } });
    });
    await saveDecision(reopened, "Prepare application", "Draft the application.", "", "Save decision");
    await visibleText(reopened, "The edit response was interrupted.");
    await button(reopened, "Save decision").click();
    await visibleText(reopened, "Decision saved.");
    await reopened.reload();
    await visibleText(reopened, "Draft the application.");
    const savedEdit = await fresh.request.get(api("/" + b.id));
    assert.equal((await savedEdit.json()).internship.revision, 2);
    const staleEdit = await fresh.request.patch(api("/" + b.id), { data: {
      revision: 1, requestId: crypto.randomUUID(), decision: { action: "Set aside", reason: "", question: "" },
    } });
    assert.equal(staleEdit.status(), 409);
    await link(reopened, "Back to saved internships").click();
    await reopened.getByRole("checkbox", { name: "Select " + roleA + " to compare" }).check();
    await reopened.getByRole("checkbox", { name: "Select " + roleB + " to compare" }).check();
    await link(reopened, "Compare selected roles").click();
    await heading(reopened, "Compare saved roles");
    if (width === 1280) await reopened.getByRole("table", { name: "Comparison of two saved internships" }).waitFor();
    else await heading(reopened, "Open employer question");
    await visibleText(reopened, question);
    for (const toggle of await reopened.getByText("Show evidence", { exact: true }).filter({ visible: true }).all()) await toggle.click();
    await visibleText(reopened, initial);
    await visibleText(reopened, corrected);
    await fits(reopened);
    if (config.COACH_TEST_SCREENSHOTS) {
      await reopened.screenshot({ path: join(config.COACH_TEST_SCREENSHOTS, "saved-comparison-" + width + ".png"), fullPage: true });
    }
    await button(reopened, "Move up " + roleB).click();
    await button(reopened, "Save order").click();
    await visibleText(reopened, "Application order saved.");
    assert.deepEqual((await list(fresh)).map(role => role.id), [b.id, a.id]);
    await reopened.reload();
    await heading(reopened, "Your roles");
    assert.equal(await reopened.getByRole("heading", { level: 3 }).first().innerText(), roleB);

    const other = await context();
    const outsider = await pageIn(other);
    await openList(outsider);
    await signIn(outsider, otherEmail, true);
    await heading(outsider, "Your list is empty");
    assert.equal((await list(other)).length, 0);
    assert.equal((await other.request.get(api("/" + a.id))).status(), 404);
    const edit = { decision: { action: "Set aside", reason: "Wrong account", question: "" }, requestId: crypto.randomUUID(), revision: 1 };
    assert.equal((await other.request.patch(api("/" + a.id), { data: edit })).status(), 404);
    assert.equal((await other.request.get(api("?left=" + a.id + "&right=" + b.id))).status(), 404);
    assert.equal((await other.request.patch(api(), { data: { ids: [a.id, b.id] } })).status(), 404);

    const otherDb = dbClient();
    assert.equal((await otherDb.auth.signInWithPassword({ email: otherEmail, password: accountPassword })).error, null);
    const hidden = await otherDb.from("saved_internships").select("id").in("id", [a.id, b.id]);
    const denied = await otherDb.from("saved_internships").update({ decision: edit.decision }).eq("id", a.id).select("id");
    assert.equal(hidden.error, null);
    assert.equal(denied.error, null);
    assert.deepEqual(hidden.data, []);
    assert.deepEqual(denied.data, []);
    const hiddenOrder = await otherDb.from("saved_internship_order").select("owner_id");
    assert.equal(hiddenOrder.error, null);
    assert.deepEqual(hiddenOrder.data, []);
    const ownerDb = dbClient();
    const login = await ownerDb.auth.signInWithPassword({ email: ownerEmail, password: accountPassword });
    assert.equal(login.error, null);
    const { data: records, error } = await ownerDb.from("saved_internships").select("*").order("id");
    assert.equal(error, null);
    assert.equal(records.length, 2);
    const savedA = records.find(item => item.id === a.id);
    assert.equal(savedA.decision.question, question);
    assert.match(JSON.stringify(savedA.evidence), /Team or teammate contribution/);
    assert.doesNotMatch(JSON.stringify(records), /Alex Fictional|private-fixture@example|rawCv/);
    const raw = [...savedA.evidence];
    raw[0] = { ...raw[0], rawCv: cv };
    const rejected = await ownerDb.from("saved_internships").update({ evidence: raw }).eq("id", a.id);
    assert.equal(rejected.error?.code, "23514");
    const forged = await otherDb.from("saved_internships").insert({
      owner_id: savedA.owner_id, role_key: "1".repeat(64), posting: savedA.posting, evidence: savedA.evidence,
      decision: savedA.decision, last_request_id: crypto.randomUUID(),
    });
    assert.equal(forged.error?.code, "42501");
    await other.close();
    await fresh.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log(width + "px passed: focused save and cancel, stale refresh, lost-response retry, two role snapshots, fresh sign-in, decision editing, saved application order, and owner-only access.");
  }
} finally {
  await browser.close();
}
