// The words the site's own code writes. Passed to client components as `t`.

const primary = {
  checkerLabel: "Readability checker",
  sourceLabel: "Paste English text",
  sourcePlaceholder: "Paste English text here",
  sourceHint: "Scored locally in your browser. Nothing is uploaded.",
  chooseFile: "Import TXT",
  fileLabel: "TXT up to 1 MB",
  fileHelp: "Reads a UTF-8 .txt file up to 1 MB into the editor locally.",
  removeFile: "Remove file",
  trySample: "Try a sample",
  undoSample: "Undo sample",
  sampleCredit: "Sample text scored locally by the same engine.",
  sampleBadge: "Sample",
  check: "Check readability",
  checkRl: "Check my reading level",
  checkNotReady: "Paste English text to check",
  checkRlNotReady: "Paste English text to check your reading level",
  working: "Checking readability…",
  clear: "Clear",
  moreOptions: "More options",
  words: "Words",
  sentences: "Sentences",
  syllables: "Syllables",
  avgWords: "ASL",
  avgSyllables: "ASW",
  readingTime: "Reading time (225 wpm)",
  readingTimeRl: "Reading time (200 wpm)",
  fleschLabel: "Flesch Reading Ease",
  fkShortLabel: "Flesch-Kincaid Grade",
  gradeLabel: "Grade level",
  gradeBandLabel: "Band",
  scaleLabel: "Scale",
  formulaLabel: "Formula check",
  hardLabel: "Hardest sentences",
  hardQueueLabel: "Priority sentence fixes",
  hardEmpty: "No sentence runs over 20 words or above Grade 10.",
  hardOver20: "Over 20 words — split the main clause from its side clauses.",
  hardHighGrade: "Above Grade 10 — replace long words and shorten the run.",
  hardSelectHint: "Select a flagged sentence to read its revision hint.",
  hardHintLead: "Split",
  setBaseline: "Set as baseline",
  baselineLabel: "Baseline comparison",
  baselineSaved: "Baseline saved. Edit your draft and check again to see the change.",
  baselineBefore: "Before",
  baselineAfter: "After",
  baselineChange: "Change",
  exportTxt: "Export TXT",
  exportCsv: "Export CSV",
  csvEmpty: "No sentence rows to export.",
  errorNoWords: "Enter English words to score.",
  errorTooLarge: "That file is over 1 MB. Trim the file or import a smaller .txt file.",
  errorNotTxt: "Choose a plain-text .txt file up to 1 MB.",
  errorReadFile: "This file could not be read as text. Choose another .txt file.",
  errorGeneric: "Scoring failed. Your text is still here — press the check button to retry.",
  errorCounts: "Syllable count must be at least the word count.",
  errorCountsInt: "Enter positive whole numbers for words and sentences.",
  shortWarning: "unreliable estimate under 100 words: one long or short sentence can swing the score.",
  emptyTitle: "Your scores appear here.",
  emptyResultBody: "Paste English text or import a .txt file, then press the button to see Flesch Reading Ease, grade level, and the sentences to fix.",
  manualWords: "Word count",
  manualSentences: "Sentence count",
  manualSyllables: "Syllable count",
  manualNote: "Fill all three for manual mode; manual counts override text.",
  fkCalc: "Calculate Flesch scores",
  fkLocLabel: "Step-by-step substitution",
  substitutionLabel: "Substituting your ratios",
  headerCta: "Check text",
  skipToMain: "Skip to content",
  menuLabel: "Menu",
  closeMenu: "Close menu",
  contactEmailLabel: "Email for our reply",
  contactMessageLabel: "Message",
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactSent: "Your message was stored. We reply by email.",
  contactFailed: "Your message could not be stored. Check your connection and press Send message again.",
  contactInvalid: "Enter a valid email address and a message before sending.",
  footerLocalNote: "Scores run in your browser.",
} as const;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

export function uiStringsFor(_language: string): UiStrings {
  return { ...primary };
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
