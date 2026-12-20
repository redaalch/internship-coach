import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { reviewPosting } from "../../src/lib/postings/posting.ts";

const app = new URL(process.env.COACH_TEST_URL || "http://127.0.0.1:3000");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(app.hostname));
const captures = process.env.COACH_CAPTURE_DIR;
if (captures) mkdirSync(captures, { recursive: true });
const posting = ["# API Quality Intern", "Employer: Atlas Studio", "", "## Required qualifications",
  "- Test API endpoints and document failures.", "- Deploy a service to AWS.", "", "## Preferred qualifications",
  "- Docker experience."].join("\n");
const teammate = "My teammate built the API.";
const personal = "I tested six endpoints and documented the failures.";
const updated = "I tested eight endpoints and documented the failures.";
const activity = `${teammate} ${personal} I plan to deploy it to AWS.`;
const url = "https://example.com/atlas-studio/internship";
const pdf = "tests/fixtures/ocr/01.pdf";
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const scratch = mkdtempSync(join(tmpdir(), "coach-prepared-cv-"));
const browserErrors = [];

const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const label = (page, name) => page.getByLabel(name, { exact: true });
const draft = page => page.getByRole("article", { name: "CV document" });
const gaps = page => page.getByRole("region", { name: "What’s missing" });
const heading = (page, name) => page.getByRole("heading", { name, exact: true }).waitFor();
const visible = (page, text) => page.getByText(text, { exact: true }).waitFor();
const go = (page, path) => page.goto(new URL(path, app).href);
const supporting = page => gaps(page).getByText(/^Supporting examples \(/u);

async function pdfText(page, name, withoutBrowserMargins = false) {
  const output = join(scratch, name + ".pdf");
  const marginOverride = withoutBrowserMargins && await page.addStyleTag({ content: "@page coachCv { margin: 0 !important; }" });
  try {
    await page.pdf({ path: output, preferCSSPageSize: true, displayHeaderFooter: false });
  } finally {
    if (marginOverride) await marginOverride.evaluate(style => style.remove());
  }
  if (withoutBrowserMargins) {
    const boxes = execFileSync("pdftotext", ["-bbox", output, "-"], { encoding: "utf8" });
    assert.equal((boxes.match(/<page /gu) ?? []).length, 1, "The short CV must print on one page");
    const firstWord = boxes.match(/<word xMin="([^"]+)" yMin="([^"]+)"/u);
    assert.ok(firstWord && Number(firstWord[1]) >= 40 && Number(firstWord[2]) >= 40,
      "The CV needs a readable top and left gutter with browser margins disabled");
  }
  return execFileSync("pdftotext", ["-layout", output, "-"], { encoding: "utf8" });
}

async function newPage(width) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 1000 } });
  await context.route("**/*", route => new URL(route.request().url()).origin === app.origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", error => browserErrors.push(error.message));
  return page;
}

async function screenshot(page, name, width) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " overflows at " + width + " px");
  if (captures) {
    await page.evaluate(async () => { await document.fonts.ready; scrollTo(0, 0); });
    const prefix = process.env.COACH_CAPTURE_PREFIX || "";
    await page.screenshot({ path: join(captures, `${prefix}${name}-${width}.png`), fullPage: true, animations: "disabled" });
  }
}

async function prepare(page) {
  await button(page, "Prepare CV draft").click();
  await heading(page, "Your CV draft");
}

try {
  for (const width of [1440, 390, 320]) {
    const page = await newPage(width);
    await go(page, "/");
    await screenshot(page, "home", width);
    await link(page, "Prepare my CV for this internship").click();
    await label(page, "Posting text").fill(posting);
    await label(page, "What did you do?").fill(activity);
    await page.evaluate(() => {
      for (const field of document.querySelectorAll("textarea")) field.scrollTop = 0;
    });
    await screenshot(page, "intake", width);
    await prepare(page);
    await visible(gaps(page), "1 required item to review");
    await visible(gaps(page), "Your experience describes a plan to do this work.");
    if (width < 791) {
      await link(page, "Review gaps").press("Enter");
      assert.equal(await page.locator(":focus").getAttribute("id"), "gaps-title");
      await link(page, "Go to my CV").press("Enter");
      assert.equal(await page.locator(":focus").getAttribute("id"), "draft-title");
    } else {
      assert.equal(await link(page, "Review gaps").count(), 0);
      assert.equal(await link(page, "Go to my CV").count(), 0);
    }
    const summary = await gaps(page).innerText();
    assert.match(summary, /Required\s+Deploy a service to AWS\.\s+No evidence provided/u);
    assert.match(summary, /Preferred\s+Docker experience\.\s+No evidence provided[\s\S]*Supporting examples \(1\)/u);
    assert.doesNotMatch(summary, /Test API endpoints and document failures\./u);
    assert.match(summary, /Your experience doesn’t mention Docker\./u);
    assert.match(await draft(page).innerText(), /I tested six endpoints/u);
    assert.doesNotMatch(await draft(page).innerText(), /teammate|deploy|Docker/u);
    assert.equal(await label(page, "Email").count(), 0);
    await screenshot(page, "results", width);
    await supporting(page).click();
    await visible(gaps(page), personal);

    await button(page, "Edit draft").click();
    await label(page, "Experience contribution 1").fill(updated);
    await button(page, "Update draft").click();
    assert.ok((await gaps(page).innerText()).includes(updated));
    assert.ok((await draft(page).innerText()).includes(updated));
    await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printRequested = "yes"; }; });
    await button(page, "Print or save PDF").click();
    assert.equal(await page.locator("html").getAttribute("data-print-requested"), "yes");
    const printed = await pdfText(page, `printed-${width}`, true);
    assert.ok(printed.includes(updated));
    assert.doesNotMatch(printed, /six endpoints|teammate|deploy|Docker|What.s missing|Internship Coach|Sign in/u);

    await page.reload();
    await heading(page, "Your CV draft");
    assert.ok((await draft(page).innerText()).includes(updated));
    await page.getByText("See source wording", { exact: true }).click();
    await visible(page, activity);
    if (width === 320) {
      await button(page, "Save internship").click();
      await label(page, "Email").waitFor();
      await button(page, "Cancel").click();
      assert.ok((await draft(page).innerText()).includes(updated));
      await button(page, "Change inputs").click();
      await prepare(page);
      assert.ok((await draft(page).innerText()).includes(updated));
    }
    await page.context().close();
    console.log(`${width} px: paste and manual intake, required and preferred gaps, edit, reload, printed PDF`);
  }

  const recover = await newPage(320);
  let linkCalls = 0;
  let pdfCalls = 0;
  await recover.route("**/api/posting-import", route => {
    assert.equal(route.request().postDataJSON().url, url);
    return ++linkCalls === 1
      ? route.fulfill({ status: 502, json: { error: "We couldn’t open that posting. Retry or paste the text." } })
      : route.fulfill({ json: { text: posting, url } });
  });
  recover.on("response", response => { if (response.url().endsWith("/api/cv-ocr")) pdfCalls++; });
  await go(recover, "/prepare");
  await button(recover, "Public link").click();
  await label(recover, "Posting link").fill(url);
  await button(recover, "Upload a PDF").click();
  const [chooser] = await Promise.all([
    recover.waitForEvent("filechooser"),
    button(recover, "Choose PDF").press("Enter"),
  ]);
  await chooser.setFiles(pdf);
  await button(recover, "Paste CV text").click();
  await button(recover, "Upload a PDF").click();
  await visible(recover, "01.pdf");
  await button(recover, "Change PDF").waitFor();
  assert.equal(await recover.getByText("No PDF selected", { exact: true }).count(), 0);
  await button(recover, "Prepare CV draft").click();
  await visible(recover, "Check the posting and try again.");
  assert.equal(await label(recover, "Posting link").inputValue(), url);
  await visible(recover, "01.pdf");
  await prepare(recover);
  assert.equal(pdfCalls, 1);
  assert.equal(linkCalls, 2);
  assert.ok((await draft(recover).innerText()).includes(personal));
  assert.match(await draft(recover).innerText(), /Brookvale College/u);
  await button(recover, "Change inputs").click();
  await button(recover, "Paste text").click();
  await label(recover, "Posting text").fill(posting);
  await label(recover, "CV file").setInputFiles({ name: "unreadable.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7 broken") });
  const rejection = recover.waitForResponse(response => response.url().endsWith("/api/cv-ocr"));
  await button(recover, "Prepare CV draft").click();
  assert.ok((await rejection).status() >= 400);
  await visible(recover, "Check your experience and try again.");
  assert.equal(await label(recover, "Posting text").inputValue(), posting);
  await button(recover, "Open previous draft").click();
  await heading(recover, "Your CV draft");
  assert.ok((await draft(recover).innerText()).includes(personal));
  await button(recover, "Change inputs").click();
  await button(recover, "Paste CV text").click();
  await label(recover, "CV text").fill("Projects\nWe tested six endpoints and documented the failures.\nI calibrated a sensor.");
  await prepare(recover);
  await visible(recover, "Unclear ownership");
  await visible(recover, "Which endpoints did you personally test?");
  assert.match(await draft(recover).innerText(), /I calibrated a sensor\./u);
  assert.doesNotMatch(await draft(recover).innerText(), /We tested/u);

  await link(recover, "Add or edit experience").click();
  await heading(recover, "Review your experience");
  const wording = recover.locator("textarea").filter({ hasText: "We tested six endpoints" });
  await wording.waitFor({ state: "attached" });
  const ownerId = (await wording.getAttribute("id")).replace(/^wording-/u, "attribution-");
  await wording.evaluate(element => { for (let parent = element.parentElement; parent; parent = parent.parentElement) if (parent.tagName === "DETAILS") parent.open = true; });
  await wording.fill(updated);
  await recover.locator(`[id="${ownerId}"]`).selectOption("own");
  await button(recover, "Confirm experience").click();
  await heading(recover, "Your CV draft");
  assert.ok((await draft(recover).innerText()).includes(updated));

  await link(recover, "Review posting details").click();
  const requirements = recover.getByRole("group", { name: "Requirements", exact: true });
  await requirements.waitFor();
  await button(requirements, "Remove requirement 3").click();
  await button(requirements, "Remove requirement 2").click();
  await button(recover, "Confirm posting").click();
  await heading(recover, "Your CV draft");
  await heading(recover, "All requirements supported");
  await recover.context().close();
  console.log("320 px: posting link fixture, real OCR upload and rejection, independent recovery, paste CV, ownership and corrections through detailed reviews");

  const existing = await newPage(390);
  await go(existing, "/experience");
  await label(existing, "Project, activity, or job").fill("Campus access project");
  await label(existing, "What did you do yourself?").fill(personal);
  await label(existing, "What did other people do? (optional)").fill(teammate);
  await button(existing, "Review experience").click();
  assert.equal(await label(existing, "Your contribution").inputValue(), personal);
  assert.equal(await label(existing, "Other people’s work (optional)").inputValue(), teammate);
  await button(existing, "Confirm experience").click();
  await heading(existing, "Experience confirmed");
  await go(existing, "/prepare");
  await label(existing, "Posting text").fill(posting);
  const reuse = button(existing, "Use confirmed experience");
  await reuse.click();
  assert.equal(await reuse.getAttribute("aria-pressed"), "true");
  await prepare(existing);
  assert.ok((await draft(existing).innerText()).includes(personal));
  assert.doesNotMatch(await draft(existing).innerText(), /teammate/u);
  await existing.context().close();
  console.log("390 px: separate guided activity fields and reuse of confirmed experience");

  for (const [width, cv, wording] of [
    [1440, "Profile\nComputer science student. My teammate deployed the service to AWS. I plan to deploy it to AWS. " + personal + "\n\nEducation\nBrookvale College\n\nSkills\nPython, Git", ["Computer science student.", personal]],
    [390, "Profil\nÉtudiante en informatique. Mon coéquipier a déployé le service sur AWS. Je vais déployer le service sur AWS. J’ai testé six endpoints.\n\nFormation\nBrookvale College\n\nCompétences\nPython, Git", ["Étudiante en informatique.", "J’ai testé six endpoints."]],
  ]) {
    const profile = await newPage(width);
    await go(profile, "/prepare");
    await label(profile, "Posting text").fill(posting);
    await button(profile, "Paste CV text").click();
    await label(profile, "CV text").fill(cv);
    await prepare(profile);
    const output = [await draft(profile).innerText(), await pdfText(profile, "profile-" + width)];
    for (const text of output) {
      for (const phrase of [...wording, "Brookvale College", "Python, Git"]) assert.ok(text.includes(phrase), phrase);
      assert.doesNotMatch(text, /AWS|teammate|coéquipier/u);
    }
    await profile.context().close();
  }
  console.log("1440 and 390 px: Profile and Profil preview and PDF preserve facts and exclude teammate and planned claims");

  const ownership = await newPage(320);
  await go(ownership, "/prepare");
  const required = "You must test API endpoints and document failures.";
  const eligible = "Applicants must be eligible to work for U.S. partners.";
  await label(ownership, "Posting text").fill(`${eligible} ${required}`);
  await label(ownership, "What did you do?").fill("Tested six endpoints and documented the failures.");
  await prepare(ownership);
  await visible(gaps(ownership), required);
  await visible(gaps(ownership), eligible);
  await visible(gaps(ownership), "Unclear ownership");
  assert.doesNotMatch(await draft(ownership).innerText(), /six endpoints/u);
  assert.equal(await button(ownership, "Print or save PDF").count(), 0);
  await button(ownership, "Add CV details").waitFor();
  await ownership.getByText("Confirm who did this work", { exact: true }).click();
  await label(ownership, "Wording").fill(updated);
  await label(ownership, "Who did this work?").selectOption("own");
  await button(ownership, "Update ownership").click();
  await visible(draft(ownership), updated);
  assert.ok(await button(ownership, "Print or save PDF").isEnabled());
  assert.equal(await gaps(ownership).getByText("Unclear ownership", { exact: true }).count(), 0);
  await supporting(ownership).click();
  await visible(gaps(ownership), updated);
  assert.ok((await pdfText(ownership, "verified-owner")).includes(updated));
  await ownership.reload();
  await visible(draft(ownership), updated);
  await ownership.context().close();
  console.log("320 px: headingless prose with U.S., direct ownership correction, persistent draft and final PDF text");

  if (process.env.COACH_LIVE_POSTING_URL) {
    const live = await newPage(1440);
    await go(live, "/prepare");
    await button(live, "Public link").click();
    await label(live, "Posting link").fill(process.env.COACH_LIVE_POSTING_URL);
    await label(live, "What did you do?").fill(activity);
    const response = live.waitForResponse(result => result.url().endsWith("/api/posting-import"), { timeout: 40_000 });
    await button(live, "Prepare CV draft").click();
    const result = await response;
    console.log("Live posting import through app route: HTTP " + result.status());
    assert.equal(result.status(), 200);
    await heading(live, "Your CV draft");
    const imported = reviewPosting((await result.json()).text).requirements;
    assert.ok(imported.length >= Number(process.env.COACH_LIVE_MIN_REQUIREMENTS || 1), "Live import needs a posting with requirements");
    const disclosure = supporting(live);
    if (await disclosure.count()) await disclosure.click();
    const text = await gaps(live).innerText();
    assert.ok(imported.every(({ wording }) => text.includes(wording)));
    console.log("Live importer returned " + imported.length + " parsed requirements");
    await live.context().close();
  }
  assert.deepEqual(browserErrors, []);
} finally {
  await browser.close();
  rmSync(scratch, { recursive: true, force: true });
}
