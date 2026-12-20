import assert from "node:assert/strict";
import { browser, button, capture, click, errors, openDemo } from "./demo-browser.mjs";
import { story } from "../../src/features/demo/explore/model.ts";

const heading = (page, name) => page.getByRole("heading", { name, exact: true }).waitFor();
const main = page => page.getByRole("main");
const poster = page => page.getByRole("img", { name: /Film Club/ });
const homeChoice = "I’m not sure where to start";
const cvAction = "Use this project in my CV";
const [design, writing, planning] = story.choices;

async function start(width) {
  const page = await openDemo(width);
  await button(page, homeChoice).press("Enter");
  await heading(page, story.prompt);
  return page;
}
async function checkPoster(page, color) {
  await poster(page).waitFor();
  assert.equal(await poster(page).evaluate(el => getComputedStyle(el).backgroundColor), color ? "rgb(255, 206, 75)" : "rgb(229, 230, 232)");
}

async function storyTest(width) {
  const page = await start(width);
  await capture(page, "1-activity");
  await click(page, "Continue");
  await main(page).getByRole("alert").waitFor();
  await click(page, "Use example");
  assert.equal(await page.getByLabel("Your activity").inputValue(), story.exampleAnswer);
  await click(page, "Continue");
  await heading(page, story.followUp);
  await checkPoster(page, false);
  await capture(page, "2-interests");
  for (const choice of [writing, planning]) {
    await click(page, choice.answer);
    await heading(page, choice.title);
    await checkPoster(page, false);
    assert.equal(await button(page, "Compare this example").count(), 0);
    await click(page, cvAction);
    assert.equal(await page.getByLabel("What did you do yourself?").inputValue(), story.exampleAnswer);
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.ok(await button(page, cvAction).evaluate(el => el === document.activeElement));
    await click(page, "Change answer");
  }
  await click(page, design.answer);
  await heading(page, design.title);
  await checkPoster(page, true);
  await main(page).getByText(design.examplePosting.requestedMaterial, { exact: true }).waitFor();
  await capture(page, "3-design");
  await click(page, "Copy job title");
  await page.getByText("Job title copied.").waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), design.title);
  await click(page, "Compare this example");
  await capture(page, "4-confirm");
  await click(page, "Confirm and compare");
  await heading(page, "Compare requirements.");
  const rows = page.getByRole("article");
  assert.equal(await rows.count(), 2);
  for (const text of await rows.allInnerTexts()) {
    assert.ok(text.includes(story.exampleAnswer));
    assert.match(text, /Supporting example available/i);
    assert.doesNotMatch(text, /Node.js|React|API testing|AI integration|Picking colors/);
  }
  await capture(page, "5-comparison");
  await click(rows.first(), "Clarify or correct");
  const correction = "I designed posters for three screenings.";
  await main(page).getByRole("textbox").first().fill(correction);
  await click(page, "Preview change");
  await click(page, "Confirm change");
  await page.waitForFunction(() => document.activeElement.id === "result-0");
  assert.ok((await rows.first().innerText()).includes(correction));
  await click(page, cvAction);
  assert.equal(await page.getByLabel("What did you do yourself?").inputValue(), correction);
  await click(page, "Cancel");
  await click(page, "Undo");
  assert.ok((await rows.first().innerText()).includes(story.exampleAnswer));
  await click(page, cvAction);
  await click(page, "Cancel");
  await click(page, "Role to explore");
  await click(page, cvAction);
  await click(page, "Add to CV");
  await heading(page, "CV builder");
  const description = page.getByLabel("Description", { exact: true });
  assert.equal(await description.inputValue(), story.exampleAnswer);
  if (width < 800) await click(page, "Preview");
  const cv = page.getByRole("article", { name: "CV document" });
  assert.ok((await cv.innerText()).includes(story.exampleAnswer));
  assert.doesNotMatch(await cv.innerText(), /Picking colors|Figma|six|invitation|planning|Graphic Design Intern/);
  await capture(page, "6-cv");
  if (width < 800) await click(page, "Edit");
  await click(page, "Ask AI");
  await click(page, "Use example");
  await click(page, "Preview suggestions");
  await page.getByRole("radio", { name: /Shorter/ }).check();
  await click(page, "Apply change");
  assert.equal(await description.inputValue(), "Designed six film club posters in Figma.");
  await click(page, "Undo");
  assert.equal(await description.inputValue(), story.exampleAnswer);
  const custom = "I illustrated our poster for opening night.";
  await description.fill(custom);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download project" }).click()]);
  const data = [];
  for await (const part of await download.createReadStream()) data.push(part);
  assert.equal(Buffer.concat(data).toString(), "Projects\nFilm club posters\n" + custom);
  await click(page, "Undo");
  if (width < 800) await click(page, "Preview");
  assert.ok((await cv.innerText()).includes(story.exampleAnswer));
  await click(page, "Internship Coach");
  await click(page, "Create a CV");
  if (width < 800) await click(page, "Preview");
  assert.ok((await cv.innerText()).includes(story.exampleAnswer));
  await click(page, "Reset");
  await click(page, "Reset demo");
  await click(page, homeChoice);
  assert.equal(await page.getByLabel("Your activity").inputValue(), "");
  await page.close();
  console.log("Three suggestions, poster, clipboard, comparison and CV passed at " + width);
}

async function manual() {
  const page = await start(360);
  const input = page.getByLabel("Your activity");
  const activity = "I helped my neighbour learn to read.";
  await input.fill(activity);
  await click(page, "Continue");
  assert.equal(await poster(page).count(), 0);
  assert.doesNotMatch(await main(page).innerText(), /film club|movie night/i);
  await click(page, "Helping someone learn");
  await heading(page, "Education Intern");
  await page.goBack();
  await page.getByText("Choose a different role").click();
  await page.getByLabel("Role to explore").fill("Literacy Tutor");
  await click(page, "Explore this role");
  await heading(page, "Literacy Tutor");
  await capture(page, "7-manual");
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
  await click(page, "Copy job title");
  assert.equal(await page.getByLabel("Copy this job title").inputValue(), "Literacy Tutor");
  await click(page, cvAction);
  const contribution = page.getByLabel("What did you do yourself?");
  assert.equal(await contribution.inputValue(), activity);
  await contribution.fill("I enjoyed reading.");
  await click(page, "Add to CV");
  await page.getByRole("dialog").getByRole("alert").waitFor();
  await contribution.fill(activity);
  await click(page, "Add to CV");
  await click(page, "Preview");
  const doc = page.getByRole("article", { name: "CV document" });
  assert.ok((await doc.innerText()).includes(activity));
  assert.doesNotMatch(await doc.innerText(), /film|movie|Literacy Tutor|poster/i);
  assert.doesNotMatch(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state])), /neighbour|Literacy/);
  await page.goBack();
  await page.goBack();
  assert.equal(await page.getByLabel("Role to explore").inputValue(), "Literacy Tutor");
  await click(page, "Your activity");
  assert.equal(await input.inputValue(), activity);
  await page.reload();
  await click(page, homeChoice);
  assert.equal(await input.inputValue(), "");
  await page.close();
  console.log("Manual role, private input, fallback copy and history passed");
}

async function isolation() {
  const page = await start(390);
  await click(page, "Samples");
  await click(page, "Atlas Studio");
  await click(page, "Auto Mode");
  await click(page, "Make changes");
  await click(page, "Use example");
  await click(page, "Preview changes");
  await click(page, "Apply changes");
  const before = await page.getByRole("article").allTextContents();
  await click(page, "Internship Coach");
  await click(page, homeChoice);
  await click(page, "Use example");
  await click(page, "Continue");
  await click(page, design.answer);
  await click(page, "Compare this example");
  const custom = "I designed a film club poster for one screening.";
  await page.getByLabel("What did you do yourself?").fill(custom);
  await click(page, "Confirm and compare");
  assert.equal(await page.getByRole("article").count(), 2);
  assert.doesNotMatch(await main(page).innerText(), /Node.js|React|API testing/);
  await click(page, cvAction);
  assert.equal(await page.getByLabel("What did you do yourself?").inputValue(), custom);
  await click(page, "Add to CV");
  await click(page, "Preview");
  assert.ok((await page.getByRole("article").innerText()).includes(custom));
  await page.goBack();
  await heading(page, "Compare requirements.");
  for (let count = 0; count < 5; count++) await page.goBack();
  await heading(page, "Review your application.");
  assert.deepEqual(await page.getByRole("article").allTextContents(), before);
  await page.close();
  console.log("Separate design posting, custom wording and untouched Auto Mode passed");
}
try {
  for (const width of [1440, 390, 360]) await storyTest(width);
  await manual();
  await isolation();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
