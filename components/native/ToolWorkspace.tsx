"use client";

import { useRef, useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";
import {
  analyze,
  analyzeCounts,
  bandForGrade,
  buildCsv,
  buildTxtReport,
  formatFre,
  formatGrade,
  formatReadingTime,
  type Analysis,
  type Baseline,
} from "@/lib/readability";

export type ToolVariant = "workbench" | "grade" | "formula";

type Props = {
  t: UiStrings;
  variant: ToolVariant;
  specId: string;
};

const MAX_BYTES = 1024 * 1024;
const SAMPLE_TEXT =
  "The cat sat on the mat. Small birds sing in tall trees. A dog ran to the park and found a stick to carry home.";

type Phase = "idle" | "success" | "error";

function downloadBlob(name: string, type: string, content: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function signed(value: number, digits: number): string {
  const rounded = Number(value.toFixed(digits));
  return `${rounded > 0 ? "+" : ""}${rounded}`;
}

export default function ToolWorkspace({ t, variant, specId }: Props) {
  const [text, setText] = useState("");
  const [wInput, setWInput] = useState("");
  const [sInput, setSInput] = useState("");
  const [yInput, setYInput] = useState("");
  const [fileName, setFileName] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [selected, setSelected] = useState(0);
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [baselineNote, setBaselineNote] = useState("");
  const [exportNote, setExportNote] = useState("");
  const [sampleOpen, setSampleOpen] = useState(false);
  const [sampleBackup, setSampleBackup] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isFormula = variant === "formula";
  const isGrade = variant === "grade";

  function resetOutput() {
    setPhase("idle");
    setResult(null);
    setError("");
    setExportNote("");
  }

  function fail(message: string, code: string) {
    setPhase("error");
    setError(message);
    setResult(null);
    void code;
  }

  function runCheck(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setExportNote("");
    if (isFormula && (wInput.trim() || sInput.trim() || yInput.trim())) {
      const w = Number(wInput);
      const s = Number(sInput);
      const y = Number(yInput);
      const isInt = [w, s, y].every((n) => Number.isInteger(n) && n > 0);
      if (!isInt) return fail(t.errorCountsInt, "counts-invalid");
      if (y < w) return fail(t.errorCounts, "counts-syllables");
      try {
        setResult(analyzeCounts(w, s, y));
        setSelected(0);
        setError("");
        setPhase("success");
      } catch {
        fail(t.errorGeneric, "scoring-failed");
      }
      return;
    }
    if (new Blob([text]).size > MAX_BYTES) return fail(t.errorTooLarge, "file-too-large");
    try {
      const a = analyze(text);
      if (!a) return fail(t.errorNoWords, "no-words");
      setResult(a);
      setSelected(0);
      setError("");
      setPhase("success");
    } catch {
      fail(t.errorGeneric, "scoring-failed");
    }
  }

  function onTextChange(value: string) {
    setText(value);
    resetOutput();
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    const isTxt = /\.txt$/i.test(file.name) || file.type === "text/plain" || file.type === "";
    if (!isTxt) return fail(t.errorNotTxt, "file-type");
    if (file.size > MAX_BYTES) return fail(t.errorTooLarge, "file-too-large");
    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
      setWInput("");
      setSInput("");
      setYInput("");
      setExportNote("");
      const a = analyze(content);
      if (!a) return fail(t.errorNoWords, "no-words");
      setResult(a);
      setSelected(0);
      setError("");
      setPhase("success");
    } catch {
      fail(t.errorReadFile, "file-read");
    }
  }

  function clearFile() {
    setFileName("");
    if (fileRef.current) fileRef.current.value = "";
    setText("");
    setWInput("");
    setSInput("");
    setYInput("");
    resetOutput();
  }

  function trySample() {
    if (sampleBackup === null) setSampleBackup(text);
    setText(SAMPLE_TEXT);
    setSampleOpen(true);
    resetOutput();
    textRef.current?.focus();
    try {
      const a = analyze(SAMPLE_TEXT);
      if (a) {
        setResult(a);
        setSelected(0);
        setPhase("success");
      }
    } catch {
      fail(t.errorGeneric, "scoring-failed");
    }
  }

  function undoSample() {
    if (sampleBackup !== null) setText(sampleBackup);
    setSampleBackup(null);
    setSampleOpen(false);
    resetOutput();
  }

  function saveBaseline() {
    if (!result) return;
    setBaseline({
      words: result.words,
      sentences: result.sentences,
      syllables: result.syllables,
      fre: result.fre,
      fk: result.fk,
      band: result.band,
    });
    setBaselineNote(t.baselineSaved);
  }

  function exportTxt() {
    if (!result) return;
    try {
      const content = isGrade
        ? buildTxtReport(result, baseline).replace("Grade level: ", "Grade level: ")
        : buildTxtReport(result, variant === "workbench" ? baseline : null);
      downloadBlob("readability-report.txt", "text/plain;charset=utf-8", content);
      setExportNote("Downloaded readability-report.txt");
    } catch {
      setExportNote(t.errorGeneric);
    }
  }

  function exportCsv() {
    if (!result) return;
    try {
      if (!result.sentencesList.length) {
        setExportNote(t.csvEmpty);
        return;
      }
      downloadBlob("readability-sentences.csv", "text/csv;charset=utf-8", buildCsv(result));
      setExportNote("Downloaded readability-sentences.csv");
    } catch {
      setExportNote(t.errorGeneric);
    }
  }

  const ready = isFormula
    ? Boolean(text.trim() || wInput.trim() || sInput.trim() || yInput.trim())
    : Boolean(text.trim());
  const primaryLabel = isFormula ? t.fkCalc : isGrade ? t.checkRl : t.check;
  const notReadyLabel = isFormula ? t.fkCalc : isGrade ? t.checkRlNotReady : t.checkNotReady;
  const hardList = result?.hardSentences ?? [];
  const activeHard = hardList[Math.min(selected, Math.max(0, hardList.length - 1))];

  return (
    <form
      className={`rc-tool rc-tool-${variant}`}
      data-capability={specId}
      data-operation="tool-spec"
      data-state={phase}
      data-error={phase === "error" ? "scoring-error" : undefined}
      noValidate
      onSubmit={runCheck}
    >
      <div className="rc-inputs">
        <div className="rc-panel">
          <div className="rc-field-head">
            <label className="rc-label" htmlFor={`${specId}-text`}>
              {t.sourceLabel}
            </label>
            <span className="rc-tag">{t.fileLabel}</span>
          </div>
          <textarea
            ref={textRef}
            id={`${specId}-text`}
            className="rc-textarea"
            data-tool-input="text"
            rows={5}
            value={text}
            placeholder={t.sourcePlaceholder}
            onChange={(e) => onTextChange(e.target.value)}
            aria-describedby={`${specId}-hint`}
          />
          <p className="rc-hint" id={`${specId}-hint`}>
            {t.sourceHint}
          </p>

          <div className="rc-file-row">
            <input
              ref={fileRef}
              id={`${specId}-file`}
              className="rc-file-input"
              type="file"
              accept=".txt,text/plain"
              data-tool-input="file"
              aria-label={t.chooseFile}
              onChange={onFileChange}
            />
            <span className="rc-file-name">{fileName || t.fileHelp}</span>
            {fileName ? (
              <button type="button" className="rc-link" onClick={clearFile}>
                {t.removeFile}
              </button>
            ) : null}
          </div>

          <div className="rc-quiet-row">
            {!sampleOpen ? (
              <button type="button" className="rc-link" onClick={trySample} data-demo-sample>
                {t.trySample}
              </button>
            ) : (
              <>
                <button type="button" className="rc-link" onClick={undoSample}>
                  {t.undoSample}
                </button>
                <span className="rc-sample-note" data-shipsite-sample>
                  {t.sampleBadge} · {t.sampleCredit}
                </span>
              </>
            )}
            {text && !sampleOpen ? (
              <button type="button" className="rc-link" onClick={() => { clearFile(); }}>
                {t.clear}
              </button>
            ) : null}
          </div>
        </div>

        {isFormula ? (
          <fieldset className="rc-manual">
            <legend>{t.manualNote}</legend>
            <div className="rc-count-grid">
              <label className="rc-count-field">
                <span>{t.manualWords}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  data-tool-input="word-count"
                  value={wInput}
                  placeholder="100"
                  onChange={(e) => { setWInput(e.target.value); resetOutput(); }}
                />
              </label>
              <label className="rc-count-field">
                <span>{t.manualSentences}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  data-tool-input="sentence-count"
                  value={sInput}
                  placeholder="5"
                  onChange={(e) => { setSInput(e.target.value); resetOutput(); }}
                />
              </label>
              <label className="rc-count-field">
                <span>{t.manualSyllables}</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  data-tool-input="syllable-count"
                  value={yInput}
                  placeholder="150"
                  onChange={(e) => { setYInput(e.target.value); resetOutput(); }}
                />
              </label>
            </div>
          </fieldset>
        ) : null}
      </div>

      <div className="rc-action-row capability-actions">
        <button
          type="submit"
          className="rc-primary primary"
          data-primary-action
          aria-disabled={!ready}
          aria-label={ready ? primaryLabel : notReadyLabel}
        >
          {ready ? primaryLabel : notReadyLabel}
        </button>
        {result && variant === "workbench" ? (
          <button type="button" className="rc-secondary" onClick={saveBaseline}>
            {t.setBaseline}
          </button>
        ) : null}
      </div>

      {phase === "error" ? (
        <p className="rc-error" role="alert">
          {error}
        </p>
      ) : null}

      {phase === "success" && result ? (
        <div className="rc-output" data-tool-output>
          <div className="rc-headline">
            <div className="rc-headline-cell">
              <span className="rc-headline-label">
                {isGrade ? t.gradeLabel : t.fleschLabel}
              </span>
              <strong className="rc-headline-value" data-testid="primary-score">
                {isGrade ? formatGrade(result.fk) : formatFre(result.fre)}
              </strong>
              <span className="rc-headline-sub">
                {isGrade ? result.band : t.fkShortLabel + ": " + formatGrade(result.fk)}
              </span>
            </div>
            <div className="rc-headline-cell rc-headline-cell-alt">
              <span className="rc-headline-label">{t.gradeBandLabel}</span>
              <strong className="rc-headline-value rc-headline-value-small">{result.band}</strong>
              <span className="rc-headline-sub">{result.bandRange}</span>
            </div>
          </div>

          <div className="rc-report">
            <p>Flesch Reading Ease: {formatFre(result.fre)}</p>
            <p>Flesch-Kincaid Grade: {formatGrade(result.fk)}</p>
            <p>Grade level: {formatGrade(result.fk)}</p>
            <p>Band: {result.band}</p>
            <p>Words: {result.words} · Sentences: {result.sentences} · Syllables: {result.syllables}</p>
            <p>ASL = {Number(result.asl.toFixed(4))} · ASW = {Number(result.asw.toFixed(4))}</p>
            <p>{t.avgWords}: {Number(result.asl.toFixed(3))}</p>
            <p>{t.avgSyllables}: {Number(result.asw.toFixed(4))}</p>
            <p>
              {isGrade ? t.readingTimeRl : "Reading time (200 wpm)"}: {formatReadingTime(result.readingSeconds)}
            </p>
          </div>

          {result.words < 100 ? <p className="rc-note rc-note-warn">{t.shortWarning}</p> : null}

          {isFormula ? (
            <div className="rc-formula">
              <h3>{t.substitutionLabel}</h3>
              <p>
                ASL = {result.words} / {result.sentences} = {Number(result.asl.toFixed(3))}
              </p>
              <p>
                ASW = {result.syllables} / {result.words} = {Number(result.asw.toFixed(4))}
              </p>
              <p>
                1.015 × {Number(result.asl.toFixed(3))} = {Number((1.015 * result.asl).toFixed(3))} · 84.6 ×{" "}
                {Number(result.asw.toFixed(4))} = {Number((84.6 * result.asw).toFixed(3))}
              </p>
              <p>
                0.39 × {Number(result.asl.toFixed(3))} = {Number((0.39 * result.asl).toFixed(3))} · 11.8 ×{" "}
                {Number(result.asw.toFixed(4))} = {Number((11.8 * result.asw).toFixed(3))}
              </p>
              <p>
                FRE = 206.835 − {Number((1.015 * result.asl).toFixed(3))} − {Number((84.6 * result.asw).toFixed(3))} ={" "}
                {formatFre(result.fre)}
              </p>
              <p>
                FKGL = {Number((0.39 * result.asl).toFixed(3))} + {Number((11.8 * result.asw).toFixed(3))} − 15.59 ={" "}
                {formatGrade(result.fk)}
              </p>
            </div>
          ) : null}

          {baseline && variant === "workbench" ? (
            <div className="rc-baseline">
              <h3>{t.baselineLabel}</h3>
              <p>
                {t.baselineBefore} — Flesch Reading Ease: {formatFre(baseline.fre)} · Flesch-Kincaid Grade:{" "}
                {formatGrade(baseline.fk)}
              </p>
              <p>
                {t.baselineAfter} — Flesch Reading Ease: {formatFre(result.fre)} · Flesch-Kincaid Grade:{" "}
                {formatGrade(result.fk)}
              </p>
              <p>
                {t.baselineChange} — Flesch Reading Ease: {signed(result.fre - baseline.fre, 3)} · Flesch-Kincaid
                Grade: {signed(result.fk - baseline.fk, 2)}
              </p>
              {baselineNote ? <p className="rc-note">{baselineNote}</p> : null}
            </div>
          ) : null}

          {variant !== "formula" ? (
            <div className="rc-hard">
              <h3>{isGrade ? t.hardQueueLabel : t.hardLabel}</h3>
              {hardList.length ? (
                <>
                  <ul className="rc-hard-list" role="listbox" aria-label={isGrade ? t.hardQueueLabel : t.hardLabel}>
                    {hardList.map((s, idx) => (
                      <li
                        key={s.index}
                        role="option"
                        aria-selected={idx === selected}
                        tabIndex={0}
                        className={`rc-hard-item${idx === selected ? " is-selected" : ""}`}
                        data-hard-sentence
                        onClick={() => setSelected(idx)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelected(idx);
                          }
                        }}
                      >
                        <span className="rc-hard-meta">
                          {s.words}-word sentence · grade {formatGrade(s.grade)}
                        </span>
                        <span className="rc-hard-text">{s.text}</span>
                      </li>
                    ))}
                  </ul>
                  {selected !== null && selected >= 0 ? <p className="rc-hard-picked" role="status">{t.hardHintLead}: keep one main idea per sentence and move extra detail into a second, shorter sentence.</p> : null}
                  <p className="rc-note">
                    {activeHard ? `${t.hardHintLead}: ${activeHard.hint}` : t.hardSelectHint}
                  </p>
                </>
              ) : (
                <p className="rc-note">{t.hardEmpty}</p>
              )}
            </div>
          ) : null}

          <div className="rc-export-row">
            <button type="button" className="rc-secondary" onClick={exportTxt}>
              {t.exportTxt}
            </button>
            <button type="button" className="rc-secondary" onClick={exportCsv}>
              {t.exportCsv}
            </button>
            {exportNote ? <span className="rc-note">{exportNote}</span> : null}
          </div>
        </div>
      ) : null}

    </form>
  );
}
