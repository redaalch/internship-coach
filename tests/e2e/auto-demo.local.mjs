import assert from "node:assert/strict";
import { browser, button, capture, click, errors, openDemo as start } from "./demo-browser.mjs";
import { story, submissionKey } from "../../src/features/demo/auto/application.ts";

const heading = (page, name) => page.getByRole("heading", { name, exact: true }).waitFor();
const node = page => page.getByRole("article", { name: "Node.js API development" });
const gap = page => page.getByRole("article", { name: "API testing" });

async function download(page, label) {
  const [result] = await Promise.all([page.waitForEvent("download"), click(page, label)]);
  const chunks = [];
  for await (const chunk of await result.createReadStream()) chunks.push(chunk);
  const content = Buffer.concat(chunks).toString();
  assert.doesNotMatch(content, /haven.t|private|No experience|coaching|No example in CV/i);
  return content;
}

async function readDocuments(page, verify = false) {
  await button(page, /^CV /).click();
  const cv = page.getByRole("article", { name: "CV document" });
  const cvText = await cv.evaluate(el => [...el.querySelectorAll("h2,p,h3,li")].map(e => e.textContent).join("\n"));
  if (verify) assert.equal((await download(page, "Download text")).replace("\n\n", "\n"), cvText);
  await click(page, "Close");
  await button(page, /^Cover letter /).click();
  const letterText = await page.getByRole("article", { name: "Letter document" }).textContent();
  if (verify) assert.equal(await download(page, "Download text"), letterText);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  return { cv: cvText, letter: letterText };
}

async function mark(page) {
  await click(page, "Mark as submitted elsewhere");
  await click(page, "Cancel");
  await click(page, "Mark as submitted elsewhere");
  await click(page, "Confirm submission elsewhere");
  await heading(page, "Your submitted application.");
}

async function testWalkthrough(width) {
  const page = await start(width);
  await click(page, "Samples");
  await click(page, "Atlas Studio");
  await capture(page, "01-modes");
  await click(page, "View posting");
  await page.getByText(story.posting).waitFor();
  await click(page, "Close");
  await page.waitForFunction(() => document.activeElement.textContent.trim() === "View posting");
  await click(page, "Auto Mode");
  await heading(page, "Review your application.");
  await capture(page, "02-review");
  assert.match(await gap(page).innerText(), /Preferred/);
  assert.doesNotMatch(await page.getByRole("main").innerText(), /AI integration/);
  const original = await readDocuments(page);
  assert.ok(original.letter.includes(story.initial_letter_excerpt));
  const evidence = await page.getByRole("article").allTextContents();

  async function correction(action, captureScreens = false) {
    await click(node(page), "Make changes");
    await heading(page, "What did you build?");
    await click(page, "Use example");
    assert.equal(await page.getByLabel("What did you do yourself?").inputValue(), story.correction);
    if (captureScreens) await capture(page, "03-editor");
    await click(page, "Preview changes");
    await heading(page, "Preview changes.");
    await page.getByText(story.proposed_letter_excerpt).waitFor();
    await page.getByText(/API testing · No experience yet/).waitFor();
    if (captureScreens) await capture(page, "04-preview");
    await click(page, action);
    await heading(page, "Review your application.");
  }
  await correction("Cancel", true);
  assert.deepEqual(await readDocuments(page), original);
  assert.deepEqual(await page.getByRole("article").allTextContents(), evidence);
  await correction("Apply changes");
  const accepted = await readDocuments(page);
  assert.ok(accepted.cv.includes(story.proposed_cv[1]));
  assert.ok(accepted.letter.includes(story.proposed_letter_excerpt));
  assert.match(await node(page).innerText(), /Example found/);
  assert.match(await gap(page).innerText(), /No experience yet/);
  await click(page, "Undo");
  assert.deepEqual(await readDocuments(page), original);
  assert.deepEqual(await page.getByRole("article").allTextContents(), evidence);
  await correction("Apply changes");
  await click(page, "Switch mode");
  await click(page, "Guided Mode");
  assert.equal(await page.getByLabel("Company").inputValue(), "Atlas Studio");
  assert.equal(await page.getByLabel("Original wording 3").inputValue(), "API testing");
  await click(page, "Switch mode");
  await click(page, "Auto Mode");
  assert.deepEqual(await readDocuments(page), accepted);
  await click(page, "Explore coaching");
  await page.getByText(/said you haven’t written API tests/).waitFor();
  await click(page, "Back to application");
  await click(page, "Finish application");
  await capture(page, "05-finish");
  assert.deepEqual(await readDocuments(page, true), accepted);
  const both = await download(page, "Download both");
  assert.equal(both.replace("\n\n", "\n"), `CV\n${accepted.cv}\n\n\nCover letter\n${accepted.letter}`);
  await mark(page);
  await capture(page, "06-locked");
  assert.equal(await button(page, "Make changes").count(), 0);
  assert.equal(await button(page, "Undo").count(), 0);
  assert.equal(await download(page, "Download both"), both);
  await page.goBack();
  await heading(page, "Your submitted application.");
  assert.equal(await button(page, "Make changes").count(), 0);
  await page.reload();
  await click(page, "Samples");
  await click(page, "Open submitted copy · Atlas Studio");
  assert.equal(await download(page, "Download both"), both);
  await click(page, "Reset");
  await click(page, "Reset demo");
  assert.equal(await page.evaluate(key => localStorage.getItem(key), submissionKey), null);
  await page.close();
  console.log(`Auto Mode, downloads, lock and reopen passed at ${width}px`);
}

async function custom() {
  const page = await start(375);
  await click(page, "Compare an internship");
  await click(page, "Try Auto Mode with Atlas Studio");
  await click(page, "Auto Mode");
  await click(page, "Make changes");
  await click(page, "Preview changes");
  await page.getByText("Describe your contribution before previewing the change.").waitFor();
  const comment = "Private note about my project. Never include this.";
  const sentence = "I built a Node.js API route to export notes.";
  await page.getByLabel("What did you do yourself?").fill(comment);
  await click(page, "Preview changes");
  assert.equal(await page.getByLabel("What did you do yourself?").inputValue(), comment);
  await page.getByLabel("Which sentence").fill("I wrote a poem.");
  await click(page, "Preview changes");
  await page.getByText(/How did you use/).waitFor();
  await page.getByLabel("Which sentence").fill(sentence);
  await click(page, "Preview changes");
  await click(page, "Apply changes");
  await click(page, "Finish application");
  const both = await download(page, "Download both");
  assert.equal(both.split(sentence).length, 3);
  assert.doesNotMatch(both, /sharing links/);
  await mark(page);
  await page.getByText(/stays in this tab only/).waitFor();
  assert.equal(await page.evaluate(key => localStorage.getItem(key), submissionKey), null);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])), /export notes|Private note/);
  await click(page, "Samples");
  await click(page, "Sample posting");
  await click(page, "Auto Mode");
  await page.getByRole("article", { name: /AI integration/ }).waitFor();
  assert.doesNotMatch(await page.getByRole("main").innerText(), /API testing|Atlas Studio|export notes/);
  await click(page, "Samples");
  await click(page, "Open submitted copy · Atlas Studio");
  assert.equal(await download(page, "Download both"), both);
  await page.close();
  console.log("Custom correction, private request and separate examples passed");
}

async function blocked() {
  const page = await start(390, true);
  await click(page, "Samples");
  await click(page, "Atlas Studio");
  await click(page, "Auto Mode");
  await click(page, "Finish application");
  await mark(page);
  await page.getByText(/stays in this tab only/).waitFor();
  assert.match(await download(page, "Download both"), /Our team used Node.js/);
  await page.close();
  console.log("Blocked storage passed");
}

async function switchWithEdit() {
  const page = await start(360);
  await click(page, "Samples");
  await click(page, "Atlas Studio");
  await click(page, "Auto Mode");
  await click(page, "Make changes");
  const request = page.getByLabel("What did you do yourself?");
  await request.fill("My unfinished request");
  await click(page, "Application");
  await click(page, "Switch mode");
  await click(page, "Guided Mode");
  await click(page, "Remove requirement 1");
  await click(page, "Switch mode");
  await click(page, "Auto Mode");
  await click(page, "Resume edit");
  assert.equal(await request.inputValue(), "My unfinished request");
  await page.getByRole("heading", { name: "Node.js API development" }).waitFor();
  await click(page, "Application");
  await click(page, "Switch mode");
  await click(page, "Guided Mode");
  await click(page, "Remove requirement 1");
  await click(page, "Switch mode");
  await click(page, "Auto Mode");
  await page.getByRole("dialog").waitFor();
  await click(page, "Resume edit");
  assert.equal(await request.inputValue(), "My unfinished request");
  await click(page, "Cancel");
  await click(page, "Switch mode");
  await click(page, "Auto Mode");
  await gap(page).waitFor();
  assert.equal(await node(page).count(), 0);
  await page.close();
  console.log("Unfinished edits survived mode and requirement changes");
}

async function missingDetails() {
  const page = await start(360);
  await click(page, "Compare an internship");
  await click(page, "Paste posting text");
  await page.getByLabel("Internship posting text").fill("A short summer internship.");
  await click(page, "Review posting");
  await click(page, "Auto Mode");
  await page.getByText(/Add the missing details/).waitFor();
  await page.getByLabel("Role title for Auto Mode").fill("Data intern");
  await page.getByLabel("Requirement from the posting").fill("SQL");
  await button(page, "Auto Mode").press("Enter");
  await page.getByRole("article", { name: "SQL" }).waitFor();
  await click(page, "Switch mode");
  await click(page, "Guided Mode");
  assert.equal(await page.getByLabel("Role title").inputValue(), "Data intern");
  assert.equal(await page.getByLabel("Original wording 1").inputValue(), "SQL");
  await click(page, "Switch mode");
  await click(page, "Auto Mode");
  await click(page, "Finish application");
  assert.match(await download(page, "Download both"), /Data intern/);
  await mark(page);
  assert.equal(await page.evaluate(key => localStorage.getItem(key), submissionKey), null);
  await page.close();
  console.log("Missing details, keyboard selection and custom posting passed");
}

try {
  for (const width of [1440, 390, 360]) await testWalkthrough(width);
  await custom();
  await blocked();
  await switchWithEdit();
  await missingDetails();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
