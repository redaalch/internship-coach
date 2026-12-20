import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL("/prepare", process.env.COACH_TEST_URL || "http://127.0.0.1:3000");
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  for (const [sample, expected] of [
    ["01", /tested six endpoints/i], ["06", /eight login requests/i],
    ["07", /réponses par quartier/i], ["10", /12 températures/i],
  ]) {
    const page = await browser.newPage();
    const uploads = [];
    await page.context().route("**/*", route => {
      const request = route.request();
      if (new URL(request.url()).origin !== url.origin || request.method() !== "GET") {
        uploads.push(request.url());
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(url.href);
    await page.getByLabel("Posting text", { exact: true }).fill(
      "# API Quality Intern\nEmployer: Atlas Studio\n\n## Required qualifications\n- Test API endpoints and document failures.");
    await page.getByRole("button", { name: "Upload a PDF" }).click();
    await page.getByText(/Your browser reads the PDF/).waitFor();
    await page.getByLabel("CV file", { exact: true }).setInputFiles("tests/fixtures/ocr/" + sample + ".pdf");
    await page.getByRole("button", { name: "Prepare CV draft" }).click();
    await page.getByRole("heading", { name: "Your CV draft" }).waitFor({ timeout: 52000 });
    assert.match(await page.getByRole("article", { name: "CV document" }).innerText(), expected);
    assert.deepEqual(uploads, []);
    await page.close();
    console.log("Browser extracted fixture " + sample + " without uploading it");
  }
} finally {
  await browser.close();
}
