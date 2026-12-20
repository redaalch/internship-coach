import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const origin = new URL(process.env.COACH_TEST_URL || "http://127.0.0.1:3000");
const captures = process.env.COACH_CAPTURE_DIR;
if (captures) mkdirSync(captures, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const sample = readFileSync(new URL("../../docs/example-posting.md", import.meta.url), "utf8").trim();

try {
  for (const width of [1440, 390, 320, 800, 1920]) {
    const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 960 } });
    page.setDefaultTimeout(18_000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const button = name => page.getByRole("button", { name, exact: true });
    const link = name => page.getByRole("link", { name, exact: true });
    const field = name => page.getByLabel(name, { exact: true });
    async function check(screen, title) {
      await page.getByRole("heading", { name: title, exact: true }).first().waitFor();
      await page.evaluate(async () => { await document.fonts.ready; });
      const metrics = await page.evaluate(() => {
        const main = document.querySelector("main");
        const heading = main.querySelector("h1").getBoundingClientRect();
        const form = main.querySelector("form")?.getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          split: form && heading.right <= form.left,
        };
      });
      assert.ok(!metrics.overflow, screen + " overflow at " + width);
      if (["prepare", "posting"].includes(screen)) assert.equal(metrics.split, width > 760, screen + " form layout");
      if (captures) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: join(captures, screen + "-" + width + ".png"), fullPage: true, animations: "disabled" });
      }
    }

    await page.goto(origin.href);
    await check("home", "Where would you like to start?");
    await link("Prepare my CV for this internship").click();
    await check("prepare", "Prepare my CV for this internship");
    await button("Use a fictional example").click();
    assert.equal(await field("Posting text").inputValue(), sample);
    await button("Clear fictional example").click();
    assert.equal(await field("What did you do?").inputValue(), "");
    await button("Use a fictional example").click();
    await button("Prepare CV draft").click();
    await check("draft", "Your CV draft");
    assert.match(await page.getByRole("article", { name: "CV document" }).innerText(), /I tested six endpoints/);
    await link("Internship Coach").click();
    await link("Compare an internship").click();
    await check("posting", "Import from a link");
    await button("Paste text").click();
    await field("Use Gemini suggestions").uncheck();
    await field("Posting text").fill(sample);
    await button("Review posting").click();
    await check("review", "Review the posting");
    await button("Confirm posting").click();
    await check("confirmed", "Posting confirmed");
    await link("Add your experience").click();
    await check("experience", "Choose how to add experience");
    await button("Describe a project").click();
    await field("Project, activity, or job").fill("Campus access project");
    await field("What did you do yourself?").fill("I tested six endpoints and documented the failures.");
    await field("What did other people do? (optional)").fill("My teammate built the API.");
    await button("Review experience").click();
    await check("contributions", "Review your experience");
    await button("Confirm experience").click();
    await link("Compare requirements").click();
    await check("comparison", "Requirement by requirement");
    await page.getByRole("link", { name: /^Clarify or correct Test API/ }).click();
    await check("correction", "Clarify or correct evidence");
    await field("Your contribution").fill("I tested eight endpoints and documented the failures.");
    await button("Confirm and compare").click();
    await page.getByText("I tested eight endpoints and documented the failures.", { exact: true }).first().waitFor();
    await button("Continue to decision").click();
    await check("decision", "What will you do next?");
    await field("Ask the employer").check();
    await button("Save decision").click();
    await check("save", "Keep this decision");
    await button("Cancel").click();
    await link("Saved internships").click();
    await check("saved", "Sign in to see saved internships");
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width + " px passed CV preparation, guided comparison, decision and sign-in layouts.");
  }
} finally {
  await browser.close();
}
