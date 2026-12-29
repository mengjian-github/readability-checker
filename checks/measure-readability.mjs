// MEASURE: recompute Flesch Reading Ease / FK grade independently and compare
// with the deployed tool's numbers for the fixture text and short probes.
import { chromium } from "playwright";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const URL = process.env.SHIPSITE_URL || "http://localhost:4173";
const MAN = process.env.SHIPSITE_FIXTURES ? JSON.parse(readFileSync(process.env.SHIPSITE_FIXTURES, "utf8")) : null;

function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  const groups = w.match(/[aeiouy]+/g) || [];
  let n = groups.length;
  if (w.endsWith("e") && !w.endsWith("le") && n > 1) n -= 1;
  return Math.max(1, n);
}
function metrics(text) {
  const words = text.match(/[A-Za-z'’]+/g) || [];
  const sentences = (text.match(/[.!?;:]+/g) || []).length || 1;
  const syl = words.reduce((a, w) => a + syllables(w), 0);
  const fre = 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syl / words.length);
  const fk = 0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59;
  return { words: words.length, sentences, fre: +fre.toFixed(2), fk: +fk.toFixed(2) };
}

const probes = [
  "The sky is blue. The sun is warm. Birds sing in the morning light.",
  "Notwithstanding the aforementioned deliberations, the committee's recommendations remain unratified pending further corroboration of the quantifiable stipulations.",
];

const browser = await chromium.launch();
const page = await browser.newPage();
let allOk = true;
async function toolText(path, text) {
  await page.goto(URL + path, { waitUntil: "networkidle" });
  await page.locator("main textarea").first().fill(text);
  await page.locator("main button[type=submit], main form button").filter({ hasNotText: /sample/i }).first().click();
  await page.waitForSelector("[data-tool-output]", { state: "visible", timeout: 60000 });
  return page.locator("[data-tool-output]").first().innerText();
}
for (const [i, t] of probes.entries()) {
  const m = metrics(t);
  const out = await toolText("/", t);
  const nums = out.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  const close = (a, b, tol) => Math.abs(a - b) <= tol;
  const okFre = nums.some((n) => close(n, m.fre, 1.5));
  const okFk = nums.some((n) => close(n, m.fk, 1.0));
  const ok = okFre && okFk;
  allOk = allOk && ok;
  console.log(`MEASURE {"name":"probe ${i} FRE/FK","ok":${ok},"value":${m.fre},"unit":"Flesch","detail":"expected FRE ${m.fre} FK ${m.fk}; page showed ${nums.join(",")} words=${m.words} sents=${m.sentences}"}`);
}
if (MAN) {
  const a = MAN.assignments.find((x) => x.tool === "readability-check");
  if (a) {
    const fx = MAN.fixtures[a.fixture];
    const text = readFileSync(join(process.cwd(), MAN.dir, fx.file), "utf8");
    const m = metrics(text);
    const out = await toolText("/", text);
    const nums = out.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    const ok = nums.some((n) => Math.abs(n - m.fre) <= 1.5);
    allOk = allOk && ok;
    console.log(`MEASURE {"name":"fixture FRE","ok":${ok},"value":${m.fre},"unit":"Flesch","detail":"fixture ${fx.file} words=${m.words} sents=${m.sentences} expected FRE ${m.fre}; page ${nums.join(",")}"}`);
  }
}
await browser.close();
process.exit(allOk ? 0 : 1);
