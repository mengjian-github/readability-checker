export type Counts = { words: number; sentences: number; syllables: number };

export type SentenceInfo = {
  index: number;
  text: string;
  words: number;
  syllables: number;
  grade: number;
  hard: boolean;
  reason: string;
  hint: string;
};

export type Analysis = Counts & {
  asl: number;
  asw: number;
  fre: number;
  fk: number;
  band: string;
  bandRange: string;
  readingSeconds: number;
  hardSentences: SentenceInfo[];
  sentencesList: SentenceInfo[];
  totalWordsForTime: number;
};

export type Baseline = Counts & { fre: number; fk: number; band: string };

const ABBREVIATIONS = [
  "Dr.", "Mr.", "Mrs.", "Ms.", "Prof.", "St.", "Sr.", "Jr.", "vs.", "etc.",
  "e.g.", "i.e.", "U.S.", "U.K.", "No.", "Fig.", "Inc.", "Ltd.", "Co.", "approx.",
];

export function countSyllables(raw: string): number {
  const w = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  let s = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
  s = s.replace(/^y/, "");
  const groups = s.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function tokenizeWords(text: string): string[] {
  // Keep decimals (3.14) and contractions (don't, it's) as one token; ignore bullet glyphs.
  const cleaned = text.replace(/[•●▪◦·]/g, " ").replace(/^\s*[-*]\s+/gm, " ");
  const tokens = cleaned.match(/[A-Za-z]+(?:['’][A-Za-z]+)*|\d+(?:\.\d+)?/g) || [];
  return tokens.filter((tok) => /[A-Za-z0-9]/.test(tok));
}

function maskProtected(text: string): string {
  let out = text;
  // Protect decimals
  out = out.replace(/\d\.\d/g, (m) => m.replace(".", "\uE000"));
  // Protect known abbreviations (longest first)
  for (const ab of ABBREVIATIONS) {
    const escaped = ab.replace(/\./g, "\\.").replace(/\\\.\\\./g, "\\.\\.");
    const re = new RegExp(escaped, "gi");
    out = out.replace(re, (m) => m.replace(/\./g, "\uE000"));
  }
  // Protect initials like J. R.
  out = out.replace(/\b[A-Z]\.(?=\s+[A-Z]\.)/g, (m) => m.replace(".", "\uE000"));
  return out;
}

export function splitSentences(text: string): string[] {
  const result: string[] = [];
  const lines = text.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.replace(/^\s*(?:[•●▪◦·*-]|\d+[.)])\s+/, "").trim();
    if (!line) continue;
    const masked = maskProtected(line);
    // Split after terminal . ! ? (and closing quotes/brackets)
    const parts: string[] = [];
    let start = 0;
    const re = /[.!?]+["')\]]*(?=\s|$)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(masked)) !== null) {
      parts.push(masked.slice(start, m.index + m[0].length));
      start = m.index + m[0].length;
    }
    if (start < masked.length) parts.push(masked.slice(start));
    for (const part of parts) {
      const restored = part.replace(/\uE000/g, ".").trim();
      if (restored && tokenizeWords(restored).length > 0) result.push(restored);
    }
  }
  return result;
}

export function countText(text: string): Counts {
  const sentences = splitSentences(text);
  let words = 0;
  let syllables = 0;
  for (const s of sentences) {
    const toks = tokenizeWords(s);
    words += toks.length;
    for (const t of toks) syllables += /\d/.test(t) && !/[A-Za-z]/.test(t) ? 1 : countSyllables(t);
  }
  return { words, sentences: sentences.length, syllables };
}

export function bandForGrade(fk: number): { label: string; range: string } {
  if (fk < 5) return { label: "Everyday reading", range: "Below grade 5" };
  if (fk < 9) return { label: "Middle school", range: "Grades 5-8" };
  if (fk < 13) return { label: "High school", range: "Grades 9-12" };
  return { label: "College and above", range: "Grade 13+" };
}

export function formatFre(v: number): string {
  return String(Number(v.toFixed(3)));
}

export function formatGrade(v: number): string {
  return String(Number(v.toFixed(2)));
}

export function analyzeCounts(words: number, sentences: number, syllables: number, sentencesList: SentenceInfo[] = []): Analysis {
  const asl = words / sentences;
  const asw = syllables / words;
  const fre = 206.835 - 1.015 * asl - 84.6 * asw;
  const fk = 0.39 * asl + 11.8 * asw - 15.59;
  const b = bandForGrade(fk);
  const readingSeconds = Math.max(1, Math.ceil((words / 200) * 60));
  return {
    words,
    sentences,
    syllables,
    asl,
    asw,
    fre,
    fk,
    band: b.label,
    bandRange: b.range,
    readingSeconds,
    hardSentences: sentencesList.filter((s) => s.hard),
    sentencesList,
    totalWordsForTime: words,
  };
}

export function analyze(text: string): Analysis | null {
  const counts = countText(text);
  if (counts.words === 0 || counts.sentences === 0) return null;
  const rawSentences = splitSentences(text);
  const list: SentenceInfo[] = rawSentences.map((s, i) => {
    const toks = tokenizeWords(s);
    const w = toks.length;
    const y = toks.reduce((acc, t) => acc + (/\d/.test(t) && !/[A-Za-z]/.test(t) ? 1 : countSyllables(t)), 0);
    const sFk = 0.39 * w + 11.8 * (y / Math.max(1, w)) - 15.59;
    const hard = w > 20 || sFk > 10;
    const reason = w > 20 && sFk > 10 ? "Long and complex" : w > 20 ? "Over 20 words" : sFk > 10 ? "Grade above 10" : "";
    const hint = !hard
      ? "Clear length"
      : w > 20
        ? "Split into two shorter sentences."
        : "Swap a long word for a plain one.";
    return { index: i + 1, text: s, words: w, syllables: y, grade: sFk, hard, reason, hint };
  });
  const result = analyzeCounts(counts.words, counts.sentences, counts.syllables, list);
  result.hardSentences.sort((a, b) => b.grade - a.grade || b.words - a.words);
  return result;
}

export function formatReadingTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s} sec`;
  return s ? `${m} min ${s} sec` : `${m} min`;
}

function csvCell(value: string | number): string {
  let s = String(value);
  if (/^[\s]*[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildTxtReport(r: Analysis, baseline: Baseline | null): string {
  const lines = [
    "Readability Checker report",
    "-------------------------",
    `Words: ${r.words}`,
    `Sentences: ${r.sentences}`,
    `Syllables: ${r.syllables}`,
    `Average sentence length (ASL): ${Number(r.asl.toFixed(3))}`,
    `Average syllables per word (ASW): ${Number(r.asw.toFixed(4))}`,
    `Flesch Reading Ease: ${formatFre(r.fre)}`,
    `Flesch-Kincaid Grade Level: ${formatGrade(r.fk)}`,
    `Grade level: ${formatGrade(r.fk)}`,
    `Band: ${r.band}`,
    `Reading time (200 wpm): ${formatReadingTime(r.readingSeconds)}`,
    "",
  ];
  if (baseline) {
    const fkDelta = r.fk - baseline.fk;
    const freDelta = r.fre - baseline.fre;
    lines.push(
      "Baseline comparison",
      `Baseline FKGL: ${formatGrade(baseline.fk)} (${baseline.words} words, ${baseline.sentences} sentences)`,
      `FKGL change: ${fkDelta > 0 ? "+" : ""}${formatGrade(fkDelta)}`,
      `Baseline FRE: ${formatFre(baseline.fre)}`,
      `FRE change: ${freDelta > 0 ? "+" : ""}${formatFre(freDelta)}`,
      "",
    );
  }
  lines.push(`Hard sentences (${r.hardSentences.length})`);
  for (const s of r.sentencesList) {
    lines.push(`${s.index}. [${s.hard ? "Hard" : "Clear"}] (${s.words} words) ${s.text}${s.hard ? ` — ${s.hint}` : ""}`);
  }
  return lines.join("\n");
}

export function buildCsv(r: Analysis): string {
  const header = ["index", "sentence", "words", "syllables", "sentence_grade", "flag", "hint"].map(csvCell).join(",");
  const rows = r.sentencesList.map((s) =>
    [s.index, s.text, s.words, s.syllables, Number(s.grade.toFixed(2)), s.hard ? "hard" : "clear", s.hard ? s.hint : ""]
      .map(csvCell)
      .join(","),
  );
  return [header, ...rows].join("\r\n");
}
