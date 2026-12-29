"use client";

import { useState } from "react";
import { analyze, fmt2, fmt3, gradeBandFor, type Analysis } from "@/lib/readability";
import type { UiStrings } from "@/lib/ui-strings";

const MAX_CHARS = 200000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

type ErrorCode = "no-words" | "too-large" | "too-long" | "not-txt" | "counts" | "generic";

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const doc = await loadingTask.promise;
  const parts: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    parts.push(content.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  await loadingTask.destroy();
  return parts.join("\n\n");
}

const SAMPLE_SOURCE =
  "The council opened the new reading room on Monday morning. Local families can borrow books and study at the long oak tables. Staff expect most visitors to stay under an hour. The room also hosts evening classes for adults twice a week.";

export default function FleschKincaidCalculator({ t }: { t: UiStrings }) {
  const [source, setSource] = useState("");
  const [words, setWords] = useState("");
  const [sentences, setSentences] = useState("");
  const [syllables, setSyllables] = useState("");
  const [mode, setMode] = useState<"text" | "manual">("text");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [manualScore, setManualScore] = useState<{ w: number; s: number; y: number; fre: number; fk: number; band: string; bandLabel: string } | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [fileNote, setFileNote] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [prevSource, setPrevSource] = useState<string | null>(null);

  const computeManual = (wStr: string, sStr: string, yStr: string) => {
    if (wStr.trim() === "" && sStr.trim() === "" && yStr.trim() === "") return false;
    const w = Number(wStr);
    const s = Number(sStr);
    const y = Number(yStr);
    if (!Number.isInteger(w) || !Number.isInteger(s) || !Number.isInteger(y) || w <= 0 || s <= 0 || y <= 0) {
      setError("counts");
      return false;
    }
    const res = analyzeCounts(w, s, y);
    setError(null);
    setManualScore(res);
    setAnalysis(null);
    return true;
  };

  const analyzeCounts = (w: number, s: number, y: number) => {
    const fre = 206.835 - 1.015 * (w / s) - 84.6 * (y / w);
    const fk = 0.39 * (w / s) + 11.8 * (y / w) - 15.59;
    // Grade band from the same thresholds as analyze(): derive through a tiny synthetic call or match bands.
    const bandInfo = bandForGrade(fk);
    return { w, s, y, fre, fk, band: bandInfo.band, bandLabel: bandInfo.label };
  };

  const computeText = (value: string) => {
    if (!value.trim()) {
      setError("no-words");
      return false;
    }
    if (value.length > MAX_CHARS) {
      setError("too-long");
      return false;
    }
    const res = analyze(value);
    if ("error" in res) {
      setError("no-words");
      return false;
    }
    setError(null);
    setAnalysis(res);
    setManualScore(null);
    setWords(String(res.counts.words));
    setSentences(String(res.counts.sentences));
    setSyllables(String(res.counts.syllables));
    setMode("text");
    return true;
  };

  const runCalc = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (mode === "manual") {
      if (!computeManual(words, sentences, syllables)) {
        // fall back to text if manual fields were cleared by reset
        if (!words && !sentences && !syllables && source.trim()) computeText(source);
      }
      return;
    }
    if (source.trim()) {
      computeText(source);
    } else {
      computeManual(words, sentences, syllables);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const isTxt = /\.txt$/i.test(file.name) || file.type === "text/plain";
    const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
    if (!isTxt && !isPdf) {
      setError("not-txt");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("too-large");
      return;
    }
    setReadingFile(true);
    try {
      const content = isPdf ? await extractPdfText(file) : await file.text();
      setSource(content);
      setMode("text");
      setFileNote(`${t.fileLoaded}: ${file.name}`);
      computeText(content);
    } catch {
      setError("generic");
    }
    setReadingFile(false);
  };

  const trySample = () => {
    setPrevSource(source);
    setSource(SAMPLE_SOURCE);
    setIsSample(true);
    computeText(SAMPLE_SOURCE);
  };

  const clearAll = () => {
    setSource("");
    setWords("");
    setSentences("");
    setSyllables("");
    setAnalysis(null);
    setManualScore(null);
    setError(null);
    setIsSample(false);
    setMode("text");
  };

  const state = readingFile ? "working" : error ? "error" : analysis || manualScore ? "success" : "idle";
  const errorText =
    error === "no-words"
      ? t.errorNoWords
      : error === "too-large"
        ? t.errorTooLarge
        : error === "too-long"
          ? t.errorTooLong
          : error === "not-txt"
            ? t.errorNotTxt
            : error === "counts"
              ? t.errorCounts
              : t.errorGeneric;

  const freVal = analysis ? analysis.fleschReadingEase : manualScore ? manualScore.fre : 0;
  const fkVal = analysis ? analysis.fleschKincaidGrade : manualScore ? manualScore.fk : 0;
  const wCount = analysis ? analysis.counts.words : manualScore ? manualScore.w : 0;
  const sCount = analysis ? analysis.counts.sentences : manualScore ? manualScore.s : 0;
  const yCount = analysis ? analysis.counts.syllables : manualScore ? manualScore.y : 0;
  const band = analysis ? analysis.gradeBand : manualScore ? manualScore.band : "";
  const bandLabel = analysis ? analysis.bandLabel : manualScore ? manualScore.bandLabel : "";
  const hasResult = Boolean(analysis || manualScore);

  const txtUrl = hasResult
    ? URL.createObjectURL(new Blob([[
        "Flesch-Kincaid calculation — Readability Checker",
        "",
        `Words: ${wCount}`,
        `Sentences: ${sCount}`,
        `Syllables: ${yCount}`,
        `Flesch Reading Ease: ${fmt3(freVal)}`,
        `Flesch-Kincaid Grade Level: ${fmt2(fkVal)}`,
        `Grade band: ${band} (${bandLabel})`,
        "",
        `FRE = 206.835 - 1.015 × (${wCount}/${sCount}) - 84.6 × (${yCount}/${wCount}) = ${fmt3(freVal)}`,
        `FK = 0.39 × (${wCount}/${sCount}) + 11.8 × (${yCount}/${wCount}) - 15.59 = ${fmt2(fkVal)}`,
      ].join("\n")], { type: "text/plain;charset=utf-8" }))
    : "";

  return (
    <form
      noValidate
      className="rc-tool fk-tool ss-tool"
      aria-label={t.checkerLabel}
      data-capability="flesch-kincaid-calculator"
      data-operation="tool-spec"
      data-state={state}
      data-error={error ?? undefined}
      onSubmit={runCalc}
    >
      <div className="rc-workbench">
        <div className="rc-editor">
          <label className="rc-field-label" htmlFor="source">
            {t.fkSourceLabel}
          </label>
          <textarea
            id="source"
            data-tool-input="source"
            className="rc-textarea"
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setMode("text");
              setIsSample(false);
              if (error) setError(null);
            }}
            placeholder={t.sourcePlaceholder}
            rows={6}
            spellCheck={false}
          />
          {isSample ? (
            <p className="rc-hint" data-shipsite-example-credit>{t.sampleCredit}</p>
          ) : null}
          <div
            className={`rc-drop${dragOver ? " rc-drop-over" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void onFile(e.dataTransfer.files?.[0]);
            }}
          >
            <input
              id="file"
              data-tool-input="file"
              type="file"
              accept=".txt,.pdf,text/plain,application/pdf"
              className="rc-file-input"
              onChange={(e) => {
                void onFile(e.target.files?.[0] ?? undefined);
                e.currentTarget.value = "";
              }}
            />
            <label className="rc-choose ss-secondary" htmlFor="file">
              {t.chooseFile}
            </label>
            <span className="rc-drop-note">{readingFile ? t.working : t.fileLabel}</span>
            {fileNote ? <span className="rc-file-note">{fileNote}</span> : null}
          </div>

          <fieldset className="fk-manual">
            <legend className="rc-field-label">{t.fkNumbersLabel}</legend>
            <p className="rc-hint">{t.fkManualHint}</p>
            <div className="fk-count-grid">
              <div className="fk-count-field">
                <label htmlFor="words">{t.fkWordsField}</label>
                <input
                  id="words"
                  name="words"
                  data-tool-input="words"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={words}
                  onChange={(e) => {
                    setWords(e.target.value);
                    if (e.target.value !== "") setMode("manual");
                    if (error) setError(null);
                  }}
                />
              </div>
              <div className="fk-count-field">
                <label htmlFor="sentences">{t.fkSentencesField}</label>
                <input
                  id="sentences"
                  name="sentences"
                  data-tool-input="sentences"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={sentences}
                  onChange={(e) => {
                    setSentences(e.target.value);
                    if (e.target.value !== "") setMode("manual");
                    if (error) setError(null);
                  }}
                />
              </div>
              <div className="fk-count-field">
                <label htmlFor="syllables">{t.fkSyllablesField}</label>
                <input
                  id="syllables"
                  name="syllables"
                  data-tool-input="syllables"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={syllables}
                  onChange={(e) => {
                    setSyllables(e.target.value);
                    if (e.target.value !== "") setMode("manual");
                    if (error) setError(null);
                  }}
                />
              </div>
            </div>
          </fieldset>

          <div className="capability-actions">
            <button
              type="submit"
              className="rc-primary ss-button-primary primary"
              data-jtbd-action="calculate"
              aria-disabled={!(source.trim() || words.trim() || sentences.trim() || syllables.trim())}
            >
              {source.trim() || words.trim() || sentences.trim() || syllables.trim() ? t.fkCalc : t.fkCalcNotReady}
            </button>
          </div>
          <div className="rc-editor-actions">
            <button type="button" className="rc-quiet-link rc-sample" data-shipsite-example="true" onClick={trySample}>
              {t.trySample}
            </button>
            {prevSource !== null ? (
              <button
                type="button"
                className="rc-quiet-link"
                onClick={() => {
                  setSource(prevSource);
                  setPrevSource(null);
                  setIsSample(false);
                }}
              >
                {t.undoSample}
              </button>
            ) : null}
            <button type="button" className="rc-quiet-link" onClick={clearAll}>
              {t.clear}
            </button>
          </div>
        </div>

        <div className="rc-scoreboard" data-tool-output data-state={state}>
          {error ? (
            <div className="rc-error" role="alert" data-tool-error>
              <p>{errorText}</p>
            </div>
          ) : null}
          {!hasResult ? (
            !error ? (
              <div className="rc-empty" data-state="empty">
                <p className="rc-empty-title">{t.emptyResultTitle}</p>
                <p className="rc-empty-body">{t.emptyResultBody}</p>
              </div>
            ) : null
          ) : (
            <div className="rc-result rc-arrive" data-shipsite-sample={isSample ? "true" : undefined}>
              {isSample ? <span className="rc-sample-badge">{t.sampleBadge}</span> : null}
              <div className="rc-score-pair">
                <div className="rc-score">
                  <span className="rc-big-number">{fmt2(fkVal)}</span>
                  <span className="rc-score-name">{t.fkLabel}</span>
                </div>
                <div className="rc-score">
                  <span className="rc-big-number">{fmt3(freVal)}</span>
                  <span className="rc-score-name">{t.fleschLabel}</span>
                </div>
              </div>
              <p className="rc-band">
                <strong>{band}</strong> — {bandLabel}
              </p>
              <dl className="rc-counts">
                <div>
                  <dt>{t.words}</dt>
                  <dd>{wCount}</dd>
                </div>
                <div>
                  <dt>{t.sentences}</dt>
                  <dd>{sCount}</dd>
                </div>
                <div>
                  <dt>{t.syllables}</dt>
                  <dd>{yCount}</dd>
                </div>
                <div>
                  <dt>{t.avgWords}</dt>
                  <dd>{(wCount / Math.max(1, sCount)).toFixed(2)}</dd>
                </div>
              </dl>
              {wCount < 100 ? <p className="rc-short-warning">{t.shortWarning}</p> : null}
              <div className="rc-audit">
                <p className="rc-audittitle">{t.auditLabel}</p>
                <p className="rc-audit-line">{t.formulaLine}</p>
                <p className="rc-audit-sub">
                  206.835 - 1.015 × ({wCount}/{sCount}) - 84.6 × ({yCount}/{wCount}) = {fmt3(freVal)}
                </p>
                <p className="rc-audit-line">{t.formulaFkLine}</p>
                <p className="rc-audit-sub">
                  0.39 × ({wCount}/{sCount}) + 11.8 × ({yCount}/{wCount}) - 15.59 = {fmt2(fkVal)}
                </p>
              </div>
              <div className="rc-export-row">
                <a className="rc-secondary ss-secondary" href={txtUrl} download="flesch-kincaid-calculation.txt">
                  {t.exportTxt}
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}

function bandForGrade(grade: number): { band: string; label: string } {
  const b = gradeBandFor(grade);
  return { band: b.band, label: b.label };
}
