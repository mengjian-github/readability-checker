// The site's readability engine: one deterministic implementation shared by
// the homepage checker, the reading level checker and the Flesch Kincaid
// calculator. Pure functions only — no DOM, no imports — so scripts and
// checks can recompute answers independently of the page.

export type Counts = { words: number; sentences: number; syllables: number };

export type SentenceInfo = {
  text: string;
  words: number;
  syllables: number;
  hard: boolean;
  reason: string;
};

export type Analysis = {
  counts: Counts;
  fleschReadingEase: number; // 0–100 scale, higher is easier
  fleschKincaidGrade: number; // US school grade, can exceed 12
  gradeBand: string;
  bandLabel: string;
  readingTime: string; // plain, e.g. "About 2 minutes" / "About 40 seconds"
  hardSentences: SentenceInfo[];
  sentences: SentenceInfo[];
};

export type AnalysisError = { error: string };

/** Words: runs of letters (apostrophes kept, so "don't" is one word). */
export function splitWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-zà-öø-ÿ'’]+/g) ?? []).filter((w) => /[a-zà-öø-ÿ]/.test(w));
}

/** Sentences: split on the usual English end marks, keep those with words. */
export function splitSentences(text: string): string[] {
  return text
    .split(/[.!?;:]+/)
    .map((s) => s.trim())
    .filter((s) => /[a-zà-öø-ÿ]/i.test(s));
}

/** Syllables by the standard vowel-group heuristic (silent e, min 1). */
export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-zà-öø-ÿ'’]/g, "").replace(/['’]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  let groups = w.match(/[aeiouyà-öø-ÿ]+/g)?.length ?? 0;
  // Silent final e ("time", "make"), unless it is pronounced ("table").
  if (w.endsWith("e") && !w.endsWith("le") && groups > 1) groups -= 1;
  return Math.max(1, groups);
}

export function countSyllablesOfWords(words: string[]): number {
  return words.reduce((sum, w) => sum + countSyllables(w), 0);
}

export function countFromText(text: string): Counts {
  const words = splitWords(text);
  return {
    words: words.length,
    sentences: splitSentences(text).length,
    syllables: countSyllablesOfWords(words),
  };
}

export const FLESCH_CONSTANTS = {
  base: 206.835,
  aslWeight: 1.015,
  aswWeight: 84.6,
  fkAslWeight: 0.39,
  fkAswWeight: 11.8,
  fkOffset: 15.59,
};

/** Flesch Reading Ease for a full-precision reading of the formula. */
export function fleschReadingEase(words: number, sentences: number, syllables: number): number | null {
  if (words < 1 || sentences < 1) return null;
  const asl = words / sentences;
  const asw = syllables / words;
  return FLESCH_CONSTANTS.base - FLESCH_CONSTANTS.aslWeight * asl - FLESCH_CONSTANTS.aswWeight * asw;
}

/** Flesch-Kincaid Grade Level for the same reading. */
export function fleschKincaidGrade(words: number, sentences: number, syllables: number): number | null {
  if (words < 1 || sentences < 1) return null;
  const asl = words / sentences;
  const asw = syllables / words;
  return FLESCH_CONSTANTS.fkAslWeight * asl + FLESCH_CONSTANTS.fkAswWeight * asw - FLESCH_CONSTANTS.fkOffset;
}

export type GradeBand = { band: string; label: string; max: number };

/** Four bands the site copy interprets, keyed on the grade level. */
export const GRADE_BANDS: GradeBand[] = [
  { band: "Grades 6 and under", label: "Easy for most adults", max: 6 },
  { band: "Grades 7–8", label: "Plain English", max: 8 },
  { band: "Grades 9–12", label: "High-school reading", max: 12 },
  { band: "Grades 13+", label: "College reading", max: Infinity },
];

export function gradeBandFor(grade: number): GradeBand {
  return GRADE_BANDS.find((b) => grade <= b.max) ?? GRADE_BANDS[GRADE_BANDS.length - 1];
}

/** Reading time at 220 words a minute, in plain words. */
export function readingTimeFor(words: number): string {
  if (words < 1) return "";
  const seconds = Math.round((words / 220) * 60);
  if (seconds < 60) return `About ${seconds} seconds`;
  const minutes = Math.round(seconds / 60);
  return `About ${minutes} minute${minutes === 1 ? "" : "s"}`;
}

const HINT_LONG = "Split it, or cut the side clauses that sit between the subject and its verb.";
const HINT_DENSE = "Swap the long words for short ones — this sentence carries many syllables for its length.";

/** Sentence-by-sentence flags, hardest first. */
export function analyzeSentences(text: string): SentenceInfo[] {
  const raw = text
    .split(/(?<=[.!?;:])\s+/)
    .map((s) => s.trim())
    .filter((s) => /[a-zà-öø-ÿ]/i.test(s));
  const parts = raw.length ? raw : splitSentences(text);
  const infos: SentenceInfo[] = [];
  for (const s of parts) {
    const words = splitWords(s);
    const syllables = countSyllablesOfWords(words);
    const asw = words.length ? syllables / words.length : 0;
    let hard = false;
    let reason = "";
    if (words.length > 20) {
      hard = true;
      reason = HINT_LONG;
    } else if (words.length >= 12 && asw >= 1.75) {
      hard = true;
      reason = HINT_DENSE;
    }
    infos.push({ text: s, words: words.length, syllables, hard, reason });
  }
  return infos.sort((a, b) => b.words * (b.hard ? 2 : 1) - a.words * (a.hard ? 2 : 1));
}

/** Full local analysis. Returns { error } when there are no English words. */
export function analyze(text: string): Analysis | AnalysisError {
  const words = splitWords(text);
  if (words.length < 1) return { error: "no-words" };
  const sentences = splitSentences(text);
  const syllables = countSyllablesOfWords(words);
  const sentenceCount = Math.max(1, sentences.length);
  const fre = fleschReadingEase(words.length, sentenceCount, syllables)!;
  const fk = fleschKincaidGrade(words.length, sentenceCount, syllables)!;
  const band = gradeBandFor(fk);
  const sentences2 = analyzeSentences(text);
  return {
    counts: { words: words.length, sentences: sentenceCount, syllables },
    fleschReadingEase: fre,
    fleschKincaidGrade: fk,
    gradeBand: band.band,
    bandLabel: band.label,
    readingTime: readingTimeFor(words.length),
    hardSentences: sentences2.filter((s) => s.hard),
    sentences: sentences2,
  };
}

export function fmt1(n: number): string {
  return n.toFixed(1);
}
export function fmt2(n: number): string {
  return n.toFixed(2);
}
export function fmt3(n: number): string {
  return n.toFixed(3);
}
