import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { browser, button, capture, errors, focused, newPage, url } from "./demo-browser.mjs";
import { story } from "../../src/features/demo/explore/model.ts";
import { fixture } from "../../src/features/demo/cv/model.ts";

const workspace = page => page.getByRole("navigation", { name: "Workspace" });
const demoLink = page => page.getByRole("link", { name: "Try the demo with sample data" });
const home = page => page.getByRole("heading", { name: "Where would you like to start?" });

async function workspaceRoutes() {
  const page = await newPage(1440);
  await page.goto(url.origin);
  await workspace(page).waitFor();
  const links = await page.getByRole("link").evaluateAll(items => items.map(item => item.pathname));
  for (const path of ["/posting", "/experience", "/prepare", "/saved-internships", "/demo"]) {
    assert.ok(links.includes(path), "Missing homepage link " + path);
  }
  // The real saved list asks the server for the current account. Exercise its
  // signed-out screen with a local response, without requiring a database.
  await page.route(url.origin + "/api/saved-internships", route => route.fulfill({ status: 401, json: {} }));
  for (const path of ["/posting", "/experience", "/prepare", "/comparison", "/cv", "/saved-internships"]) {
    const response = await page.goto(url.origin + path);
    assert.equal(response.status(), 200, path);
    await workspace(page).waitFor();
    await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
    assert.equal(await page.getByRole("navigation", { name: "Demo" }).count(), 0);
  }
  await page.getByRole("heading", { name: "Sign in to see saved internships" }).waitFor();
  await page.close();
  console.log("Workspace routes and signed-out saved list passed");
}

async function presentation(width) {
  const page = await newPage(width, true);
  const tap = name => button(page, name).tap();
  await page.goto(url.origin);
  await demoLink(page).tap();
  await home(page).waitFor();
  await page.waitForFunction(() => history.state?.demo === "home");
  assert.equal(await workspace(page).count(), 0);
  await tap("I’m not sure where to start");
  await tap("Use example");
  await tap("Continue");
  await tap("Picking colors and fonts");
  await page.getByRole("heading", { name: "Graphic Design Intern" }).waitFor();
  await tap("Compare this example");
  await tap("Confirm and compare");
  await tap("Use this project in my CV");
  assert.equal(await page.getByLabel("What did you do yourself?").inputValue(), story.exampleAnswer);
  await tap("Add to CV");
  assert.equal(await button(page, "Studio").getAttribute("aria-pressed"), "true");
  await tap("Ask AI");
  await tap("Use example");
  await tap("Preview suggestions");
  await page.getByRole("radio", { name: /Shorter/ }).tap();
  await tap("Apply change");
  await tap("Preview");
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const text = execFileSync("pdftotext", ["-", "-"], { input: pdf, encoding: "utf8" }).replace(/\s+/g, " ");
  assert.ok(text.includes(fixture.project.shorter));
  assert.doesNotMatch(text, /Picking colors|Edit project|Use example|Compare requirements|Ask AI/);
  await tap("Comparison");
  await page.getByRole("heading", { name: "Compare requirements." }).waitFor();
  assert.ok((await page.getByRole("article").first().innerText()).includes(story.exampleAnswer));
  await tap("Reset");
  await tap("Reset demo");
  await focused(home(page));
  await page.getByRole("status").filter({ hasText: /storage was unavailable/ }).waitFor();
  await tap("Create a CV");
  assert.equal(await page.getByLabel("Description", { exact: true }).inputValue(), "");
  await page.close();
  console.log("Homepage, film club comparison, Studio PDF and reset with blocked storage passed at " + width);
}

async function keyboard() {
  const page = await newPage(844);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(url.href);
  await page.waitForFunction(() => history.state?.demo === "home");
  await page.keyboard.press("Tab");
  await focused(page.getByRole("link", { name: "Skip to content" }));
  await page.keyboard.press("Enter");
  await focused(page.getByRole("main"));
  await page.keyboard.press("Tab");
  await focused(button(page, "Compare an internship"));
  await button(page, "Samples").press("Enter");
  const dialog = page.getByRole("dialog");
  await focused(dialog.getByRole("heading", { name: "Choose a sample" }));
  assert.equal(await dialog.evaluate(el => el.scrollTop), 0);
  await capture(page, "samples-landscape");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)));
  }
  await focused(button(dialog, "Cancel"));
  assert.ok(await dialog.evaluate(el => el.scrollTop > 0));
  await page.keyboard.press("Escape");
  await focused(button(page, "Samples"));
  await page.close();
  console.log("Skip link, scrolling dialog and keyboard focus passed in landscape");
}

try {
  await workspaceRoutes();
  await keyboard();
  for (const width of [390, 360]) await presentation(width);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
