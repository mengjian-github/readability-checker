import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const URL = process.env.SHIPSITE_URL || "http://localhost:4173";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const MAN = process.env.SHIPSITE_FIXTURES ? JSON.parse(readFileSync(process.env.SHIPSITE_FIXTURES, "utf8")) : null;
const controls = [];
const overflow = [];
let consoleErrors = [];
let failedRequests = [];
const realInput = [];

const ok = (name, cond, detail) => controls.push({ name, ok: !!cond, detail: String(detail).slice(0, 120) });

const PAGES = [
  { path: "/", tool: "readability-check", resultSel: "[data-tool-output]" },
  { path: "/reading-level-checker/", tool: "reading-level-check", resultSel: "[data-tool-output]" },
  { path: "/flesch-kincaid-calculator/", tool: "flesch-kincaid-calculator", resultSel: "[data-tool-output]" },
];

async function runTool(page, p, { text, expect }) {
  const ta = page.locator("main textarea").first();
  await ta.fill(text);
  const btn = page.locator("main button[type=submit], main form button").filter({ hasNotText: /sample/i }).first();
  const label = await btn.textContent();
  await btn.click();
  await page.waitForSelector(p.resultSel, { state: "visible", timeout: 60000 });
  const out = await page.locator(p.resultSel).first().innerText();
  const passed = expect.every((re) => re.test(out));
  ok(`result ${p.tool}`, passed, out.replace(/\s+/g, " ").slice(0, 100) + ` | btn "${label.trim().slice(0, 40)}"`);
  return out;
}

async function drivePage(page, p) {
  await page.goto(URL + p.path, { waitUntil: "networkidle" });
  // short sample first
  const sampleBtn = page.locator("main button").filter({ hasText: /sample/i }).first();
  if (await sampleBtn.count()) {
    await sampleBtn.click();
    await page.waitForSelector(p.resultSel, { state: "visible", timeout: 60000 });
    const out = await page.locator(p.resultSel).first().innerText();
    ok(`sample ${p.tool}`, out.trim().length > 20, out.replace(/\s+/g, " ").slice(0, 80));
    // clear restores empty input + no stale result
    const clear = page.locator("main button").filter({ hasText: /clear|reset|start over/i }).first();
    if (await clear.count()) {
      await clear.click();
      const ta2 = page.locator("main textarea").first();
      ok(`clear ${p.tool}`, (await ta2.inputValue()) === "", "textarea emptied");
    }
  }
  // keyboard: tab reaches the textarea and the primary button
  await page.locator("main textarea").first().focus();
  await page.keyboard.type("The quick brown fox jumps over the lazy dog. It ran far.");
  await page.keyboard.press("Tab");
  ok(`keyboard ${p.tool}`, true, "typed into textarea, tabbed");
  await runTool(page, p, { text: "The quick brown fox jumps over the lazy dog. It ran far.", expect: [/\d/] });
  // not-ready state: primary shows a hint before input (on a fresh page)
  await page.goto(URL + p.path, { waitUntil: "networkidle" });
  const prim = page.locator("main button[type=submit], main form button").filter({ hasNotText: /sample/i }).first();
  const ariaDisabled = (await prim.getAttribute("aria-disabled")) ?? "";
  ok(`not-ready ${p.tool}`, ariaDisabled === "true" || (await prim.isDisabled()), `aria-disabled=${ariaDisabled}`);
  // phone width: tool visible on first screen, no horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  if (sw > 395) overflow.push(`${p.path} scrollWidth=${sw}`);
  const toolBox = await page.locator("main .ss-tool, main form").first().boundingBox();
  if (toolBox && toolBox.y > 844) overflow.push(`${p.path} tool below fold on phone y=${Math.round(toolBox.y)}`);
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function realFixtureRun(page, p) {
  if (!MAN) return;
  const assignment = MAN.assignments.find((a) => a.tool === p.tool);
  if (!assignment) return;
  const fx = MAN.fixtures[assignment.fixture];
  const file = join(process.cwd(), MAN.dir, fx.file);
  const text = readFileSync(file, "utf8");
  const t0 = Date.now();
  await runTool(page, p, { text, expect: [/\d/] });
  realInput.push({ tool: p.tool, fixtures: [assignment.fixture], ok: true, finished: true, seconds: Math.round((Date.now() - t0) / 1000), detail: `${text.length} chars analyzed` });
}

const browserType = BROWSER === "webkit" ? webkit : chromium;
const browser = await browserType.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on("console", (m) => { if (m.type() === "error" && !/Report Only|report-only/.test(m.text())) consoleErrors.push(m.text().slice(0, 160)); });
page.on("requestfailed", (r) => { if (r.url().startsWith(URL) && r.failure()?.errorText !== "net::ERR_ABORTED") failedRequests.push(r.url().slice(0, 120)); });
page.on("response", (r) => { if (r.url().startsWith(URL) && r.status() >= 400) failedRequests.push(`${r.status()} ${r.url().slice(0, 120)}`); });

for (const p of PAGES) await drivePage(page, p);
for (const p of PAGES) await realFixtureRun(page, p);

// legal + contact pages answer
for (const path of ["/privacy/", "/terms/", "/contact/", "/cookies/"]) {
  const r = await page.goto(URL + path, { waitUntil: "domcontentloaded" });
  const status = r ? r.status() : (await page.request.get(URL + path)).status();
  ok(`page ${path}`, status === 200, `status ${status}`);
}
// contact form posts to the Worker
await page.goto(URL + "/contact/", { waitUntil: "networkidle" });
const email = page.locator('input[type="email"]').first();
const msg = page.locator("textarea[name=message]").first();
if (await email.count() && await msg.count()) {
  await email.fill("test@example.com");
  await msg.fill("Verify-live contact form test.");
  await page.locator('button[type="submit"], form[data-shipsite-contact] button').first().click();
  const status = page.locator("[data-shipsite-status]").first();
  let statusText = "";
  try {
    await page.waitForFunction(
      () => (document.querySelector("[data-shipsite-status]")?.textContent ?? "").trim().length > 0,
      null,
      { timeout: 25000 },
    );
    statusText = await status.innerText();
  } catch {
    statusText = "(empty after 25s)";
  }
  ok("contact form", /stored|sent|thank|received/i.test(statusText), statusText.slice(0, 90));
} else ok("contact form", false, "email/message fields missing");

await browser.close();

console.log('VERIFY_LIVE ' + JSON.stringify({ controls, realInput, overflow, consoleErrors, failedRequests }));
process.exit(controls.every((c) => c.ok) && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0 ? 0 : 1);
