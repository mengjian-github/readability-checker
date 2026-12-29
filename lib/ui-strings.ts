// The words the site's own code writes, in every language the site serves.
// Page copy lives in content/*.json; tool labels, states, errors and chrome
// words live here and are passed to client components as `t`.

const primary = {
  hardLong: "Over 20 words — split this sentence or trim side clauses.",
  markBaseline: "Mark current run as baseline",
  checkerLabel: "Readability checker",
  faqTitle: "Frequently asked questions",
  closingHeading: "Check your own draft",
  closingCta: "Check your text now",
  sendMessage: "Send a message",
  sourceLabel: "Your text",
  sourcePlaceholder: "Paste your English draft here, or choose a .txt file below…",
  sourceHint: "English prose only. Scored in your browser; nothing is uploaded.",
  chooseFile: "Choose a file",
  fileLabel: "Import a .txt or PDF file up to 5 MB",
  trySample: "Try a sample",
  undoSample: "Undo sample",
  sampleCredit: "Sample text scored by the same checker, in your browser.",
  sampleBadge: "Sample",
  sampleCaption: "Sample memo scored by the same checker.",
  check: "Run the check",
  checkNotReady: "Paste text to check",
  working: "Scoring your draft…",
  clear: "Clear",
  moreOptions: "More options",
  words: "Words",
  sentences: "Sentences",
  syllables: "Syllables per word",
  avgWords: "Words per sentence",
  readingTime: "Reading time",
  fleschLabel: "Flesch Reading Ease",
  fkLabel: "Flesch-Kincaid Grade Level",
  gradeBandLabel: "Grade band",
  scaleLabel: "Position of this score on the Flesch Reading Ease scale",
  scaleEasy: "Very easy",
  scalePlain: "Plain English",
  scaleFairly: "Fairly hard",
  scaleAcademic: "Academic",
  auditLabel: "Formula audit",
  hardLabel: "Hardest sentences to read",
  over20Words: "Over 20 words",
  noHard: "None. Every sentence is under 20 words and moderate in syllables.",
  baseline: "Mark current run as baseline",
  baselineSaved: "Baseline saved",
  baselineHint: "Edit your draft, run the check again, and the table shows what changed.",
  baselineCol: "Change",
  exportTxt: "Export TXT report",
  exportCsv: "Export per-sentence CSV",
  exportHint: "TXT holds the summary; CSV holds one row per sentence.",
  errorNoWords: "No English words to score yet. Paste a draft with sentences in it to run the check.",
  errorTooLong: "This draft is over 200,000 characters. Trim it or split it into parts.",
  errorTooLarge: "That file is over 5 MB. Trim it or pick a smaller one.",
  errorNotTxt: "Please choose a plain-text (.txt) or PDF file.",
  errorGeneric: "Something went wrong scoring this draft. Your text is still here — press Run the check again.",
  errorCounts: "Enter whole numbers of words, sentences and syllables above 0 for each.",
  emptyScore: "—",
  emptyResultTitle: "Your scores land here",
  emptyResultBody: "Your Flesch Reading Ease, grade band and hardest sentences appear here after you run the check.",
  shortWarning: "Fewer than 100 words — scores are computed, but treat them as rough.",
  fileLoaded: "Imported",
  formulaLine: "206.835 - 1.015 × (words/sentences) - 84.6 × (syllables/words)",
  formulaFkLine: "0.39 × (words/sentences) + 11.8 × (syllables/words) - 15.59",
  sentenceCol: "Sentence",
  wordsCol: "Words",
  denseCol: "Syll/word",
  gradeCol: "Grade",
  fkNumbersLabel: "Counts for the formula",
  fkWordsField: "Words",
  fkSentencesField: "Sentences",
  fkSyllablesField: "Syllables",
  fkFromText: "Count from text",
  fkManualHint: "Paste text above to fill the counts automatically, or type your own three counts.",
  fkCalc: "Calculate Flesch–Kincaid",
  fkCalcNotReady: "Enter counts or text first",
  fkSourceLabel: "Text to calculate from (optional)",
  fkCounted: "Counts filled from your text",
  manualWordsLabel: "Words",
  manualSentencesLabel: "Sentences",
  manualSyllablesLabel: "Syllables",
  headerCta: "Check text",
  skipToMain: "Skip to content",
  contactNameLabel: "Your name (optional)",
  contactEmailLabel: "Email for our reply",
  contactMessageLabel: "Message",
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactSent: "Your message was stored. Thank you — we reply by email.",
  contactFailed: "Your message could not be stored. Check your connection and press Send message again.",
  contactInvalid: "Enter a valid email address and a message before sending.",
  manualOverrideLabel: "Manual counts (optional)",
  useManualCounts: "Use these counts instead of the text above",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
