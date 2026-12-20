import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { browser, button, capture, click, errors, focused, openDemo } from "./demo-browser.mjs";
import { fixture } from "../../src/features/demo/cv/model.ts";

const folder = process.env.COACH_CAPTURE_DIR || mkdtempSync(join(tmpdir(), "cv-demo-"));
mkdirSync(folder, { recursive: true });
const doc = page => page.locator('article[aria-label="CV document"]');
const text = async page => (await doc(page).textContent()).replace(/\s+/g, " ");
const description = page => page.getByLabel("Description", { exact: true });
const dialog = page => page.getByRole("dialog");
const { project } = fixture;

async function start(width) {
  const page = await openDemo(width);
  await click(page, "Create a CV");
  await page.getByRole("heading", { name: "CV builder", exact: true }).waitFor();
  return page;
}

async function pdf(page, label, long = false) {
  const file = join(folder, label + ".pdf");
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
  const content = execFileSync("pdftotext", ["-layout", file, "-"], { encoding: "utf8" }).replace(/\s+/g, " ");
  assert.doesNotMatch(content, /CV builder|CV options|Print \/ Save|Ask AI|Edit project|Internship Coach|Demo · Sample|Your request|Undo|Original line/);
  const info = execFileSync("pdfinfo", [file], { encoding: "utf8" });
  assert.match(info, /Page size:.*A4/);
  const pages = Number(info.match(/Pages:\s+(\d+)/)[1]);
  if (!long) assert.equal(pages, 1, label + " sample page count");
  else assert.ok(pages > 1);
  return content;
}

async function walkthrough(width) {
  const page = await start(width);
  const mobile = width < 800;
  const preview = doc(page);
  assert.equal(await button(page, "Studio").getAttribute("aria-pressed"), "true");
  assert.ok((await text(page)).includes(fixture.school));
  assert.doesNotMatch(await text(page), /Figma|six posters/);
  await capture(page, "01-builder");
  if (width === 360) await click(page, "Use example");
  else await description(page).fill(project.original);
  assert.ok((await text(page)).includes(project.original));
  const original = await text(page);
  await click(page, "Ask AI");
  await focused(dialog(page).getByRole("heading", { name: /Ask AI about/ }));
  assert.equal(await dialog(page).getByText(project.original, { exact: true }).count(), 1);
  const request = page.getByLabel("What would you like to change?");
  await request.fill("Please write a stronger version.");
  await click(page, "Preview suggestions");
  await dialog(page).getByRole("alert").waitFor();
  assert.doesNotMatch(await dialog(page).innerText(), /six|Figma/);
  await click(page, "Use example");
  assert.equal(await request.inputValue(), project.studentRequest);
  await click(page, "Preview suggestions");
  await dialog(page).getByText(project.detailed, { exact: true }).waitFor();
  await dialog(page).getByText(project.shorter, { exact: true }).waitFor();
  await capture(page, "02-assistant");
  assert.equal(await text(page), original);
  await click(page, "Cancel");
  assert.equal(await text(page), original);
  assert.ok(await button(page, "Ask AI").evaluate(el => el === document.activeElement));
  await click(page, "Ask AI");
  await click(page, "Use example");
  await click(page, "Preview suggestions");
  await page.getByRole("radio", { name: /Detailed/ }).check();
  await click(page, "Apply change");
  assert.equal(await text(page), original.replace(project.original, project.detailed));
  await click(page, "Undo");
  assert.equal(await text(page), original);
  await click(page, "Ask AI");
  await page.getByRole("radio", { name: /Detailed/ }).press("ArrowDown");
  await page.keyboard.press("Tab");
  await focused(button(page, "Apply change"));
  await page.keyboard.press("Enter");
  assert.equal(await text(page), original.replace(project.original, project.shorter));
  if (mobile) await click(page, "Preview");
  for (const template of fixture.templates) {
    await click(page, template);
    assert.equal(await preview.getAttribute("data-template"), template);
    assert.ok(await preview.isVisible());
    assert.ok((await text(page)).includes(project.shorter));
    await capture(page, template);
    if (!mobile || width === 360) {
      const content = await pdf(page, width + "-" + template);
      assert.ok(content.includes(project.shorter), template + " PDF is missing the accepted project");
      assert.doesNotMatch(content, /to promote|Made posters/);
    }
  }
  if (mobile) {
    await click(page, "Zoom in");
    await capture(page, "zoom");
    await click(page, "Fit to screen");
    await click(page, "Edit");
  }
  assert.equal(await description(page).inputValue(), project.shorter);
  await description(page).fill("Edited the poster series for Friday screenings.");
  await click(page, "Education");
  await page.getByLabel("Degree or qualification").fill("Edited course");
  await click(page, "Experience");
  await description(page).fill("Helped with a local exhibition.");
  await click(page, "Skills");
  await page.getByLabel("Skills to include").fill("Editorial illustration");
  await click(page, "Profile");
  await page.getByLabel("Full name").fill("Casey Test");
  await click(page, "Studio");
  await click(page, "Projects");
  await click(page, "Add project");
  await page.getByLabel("Project title").fill("Another project");
  await description(page).fill("A different description.");
  await click(page, "Remove project");
  await click(page, "Undo");
  assert.equal(await description(page).inputValue(), "A different description.");
  await click(page, "Education");
  await click(page, "Projects");
  assert.equal(await description(page).inputValue(), "A different description.");
  const edited = await text(page);
  for (const value of ["Edited course", "Helped with a local exhibition.", "Editorial illustration", "Casey Test", "Edited the poster series", "Another project"]) {
    assert.ok(edited.includes(value), value);
  }
  await page.evaluate(() => { window.print = () => { window.printRequested = true; }; });
  await click(page, "Print / Save as PDF");
  assert.equal(await page.evaluate(() => window.printRequested), true);
  const output = await pdf(page, width + "-edited");
  assert.match(output, /Casey Test/);
  assert.match(output, /Friday screenings/);
  assert.doesNotMatch(output, /six film|Salma Idrissi/);
  await click(page, "Home");
  await focused(page.getByRole("heading", { name: "Where would you like to start?" }));
  await page.goForward();
  assert.equal(await text(page), edited);
  await page.goBack();
  await click(page, "Create a CV");
  assert.equal(await text(page), edited);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])), /Casey Test|Friday screenings/);
  await click(page, "Internship Coach");
  await click(page, "Reset");
  await click(page, "Reset demo");
  await page.goBack();
  await page.getByRole("heading", { name: "Where would you like to start?" }).waitFor();
  await click(page, "Create a CV");
  assert.ok((await text(page)).includes(fixture.name));
  await page.close();
  console.log("CV suggestions, layouts, editing and A4 output passed at " + width);
}

async function longText() {
  const page = await start(390);
  await click(page, "CV options");
  await click(page, "Start a blank CV");
  assert.equal(await text(page), "");
  await page.getByLabel("Full name").fill("Test Student");
  await click(page, "Education");
  await page.getByLabel("Degree or qualification").fill("BA in History");
  await click(page, "Projects");
  const lines = Array.from({ length: 105 }, (_, i) => "Line" + (1000 + i) + " about a project.");
  await description(page).fill(lines.join("\n"));
  await click(page, "Skills");
  await page.getByLabel("Skills to include").fill("Layout and publishing");
  await click(page, "Preview");
  for (const template of fixture.templates) {
    await click(page, template);
    const content = await pdf(page, "overflow-" + template, true);
    for (const line of lines) assert.ok(content.includes(line), template + " clipped " + line);
    assert.match(content, /Layout and publishing/);
  }
  await page.close();
  console.log("Blank CV and multi-page printing passed");
}

try {
  for (const width of [1440, 390, 360]) await walkthrough(width);
  await longText();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
