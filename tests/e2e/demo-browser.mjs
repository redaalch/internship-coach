import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

export const url = new URL("/demo", process.env.COACH_TEST_URL || "http://127.0.0.1:3000");
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));
const captures = process.env.COACH_CAPTURE_DIR;
if (captures) mkdirSync(captures, { recursive: true });

export const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
export const errors = [];
export const button = (scope, name) => scope.getByRole("button", { name, exact: true });
export const click = (scope, name) => button(scope, name).click();

export async function focused(locator) {
  await locator.and(locator.page().locator(":focus")).waitFor();
  assert.ok(await locator.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.bottom > 0 && box.top < innerHeight;
  }), "Keyboard focus should be in the viewport");
}

export async function newPage(width, blocked = false) {
  const page = await browser.newPage({
    viewport: { width, height: width > 800 ? 900 : 844 },
    permissions: ["clipboard-write", "clipboard-read"],
    reducedMotion: width === 360 ? "reduce" : "no-preference",
    hasTouch: width < 500, isMobile: width < 500, serviceWorkers: "block",
  });
  page.setDefaultTimeout(6500);
  page.on("pageerror", error => errors.push(error.message));
  // Cover secondary tabs too. Never actually call an API or a third-party site.
  await page.context().route("**/*", route => {
    const request = route.request();
    const dest = new URL(request.url());
    if (dest.origin === url.origin && !dest.pathname.startsWith("/api/") &&
      (!request.isNavigationRequest() || request.frame().page() === page)) return route.continue();
    errors.push("Unexpected request " + request.method() + " " + dest.href);
    return route.abort();
  });
  if (blocked) await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage unavailable"); } });
  });
  return page;
}

export async function openDemo(width, blocked = false) {
  const page = await newPage(width, blocked);
  await page.goto(url.href);
  await page.waitForFunction(() => history.state?.demo === "home");
  return page;
}

export async function capture(page, step) {
  const width = page.viewportSize().width;
  await page.evaluate(() => document.fonts.ready);
  const issues = await page.evaluate(() => {
    const problems = new Set();
    const root = document.querySelector("dialog[open]") || document.querySelector("[data-screen]");
    if (document.documentElement.scrollWidth > innerWidth || root.scrollWidth > root.clientWidth + 1) {
      problems.add("horizontal overflow");
    }
    for (const el of root.querySelectorAll("button, a[href], input, textarea, select, summary")) {
      if (!el.checkVisibility()) continue;
      const label = el.labels?.[0];
      const name = (el.getAttribute("aria-label") || label?.textContent || el.textContent).trim();
      if (!name && !el.getAttribute("aria-labelledby")) problems.add("Unlabelled " + el.tagName);
      const target = el.matches("input[type=checkbox],input[type=radio]") && label ? label : el;
      if (target.offsetWidth < 44 || target.offsetHeight < 44) {
        problems.add(name.slice(0, 32) + " measures " + target.offsetWidth + "×" + target.offsetHeight);
      }
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const el of root.querySelectorAll("*")) {
        const style = getComputedStyle(el);
        if (style.animationName !== "none" || style.transitionDuration !== "0s") problems.add("motion under reduced motion");
      }
    }
    return [...problems];
  });
  for (const issue of issues) errors.push(width + " " + step + " " + issue);
  if (captures) await page.screenshot({ fullPage: true, animations: "disabled", path: join(captures, width + "-" + step + ".png") });
}
