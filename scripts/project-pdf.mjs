import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PDFDocument } from "pdf-lib";
import { chromium } from "playwright";

const input = new URL("../docs/project.html", import.meta.url);
const output = fileURLToPath(new URL("Internship-Coach.pdf", input));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });

try {
  const page = await browser.newPage();
  await page.emulateMedia({ media: "print" });
  await page.goto(input.href);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, image => image.decode()));
    for (const sheet of document.querySelectorAll(".sheet")) {
      const content = sheet.querySelector("main").getBoundingClientRect();
      const footer = sheet.querySelector("footer").getBoundingClientRect();
      if (content.bottom > footer.top - 8) throw Error("Report text overlaps the footer");
    }
  });
  const bytes = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
  const report = await PDFDocument.load(bytes);
  if (report.getPageCount() !== 2) throw Error("The project description must be exactly two pages");
  await writeFile(output, bytes);
  console.log("Wrote two pages to " + output);
} finally {
  await browser.close();
}
