"use client";

import { useMemo, useRef, useState } from "react";
import { analyze, fmt2, fmt3, type Analysis } from "@/lib/readability";
import type { UiStrings } from "@/lib/ui-strings";

const MAX_CHARS = 200000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const DEFAULT_SAMPLE = `Thank you for the draft you sent on Tuesday. Our review found the pricing table clear and the onboarding steps easy to follow. One section needs a simpler opening. The paragraph on data retention uses long words and carries three clauses in one sentence. Readers skimming on a phone may stop there. We suggest two short sentences instead. The call to action works well because it names one action. Please send the revised pages by Friday so we can keep the launch date. If the edits take longer, we can move the review to the following week without touching the schedule.`;

type ErrorCode = "no-words" | "too-large" | "too-long" | "not-txt" | "generic";

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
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

export default function ReadabilityChecker({
  t,
  sampleText,
  capability = "readability-check",
}: {
  t: UiStrings;
  sampleText?: string;
  capability?: string;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [fileNote, setFileNote] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [baseline, setBaseline] = useState<{ fre: number; fk: number } | null>(null);
  const prevRef = useRef<{ text: string; result: Analysis | null } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const resultAnchorRef = useRef<HTMLDivElement>(null);

  const ready = text.trim().length > 0 && text.length <= MAX_CHARS;

  const scoreText = (candidate: string, sampleFlag = false) => {
    if (!candidate.trim()) {
      setError("no-words");
      setIsSample(false);
      return false;
    }
    if (candidate.length > MAX_CHARS) {
      setError("too-long");
      return false;
    }
    const analysis = analyze(candidate);
    if ("error" in analysis) {
      setError("no-words");
      return false;
    }
    setError(null);
    setResult(analysis);
    setIsSample(sampleFlag);
    return true;
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = scoreText(text, isSample);
    if (ok && typeof window !== "undefined" && window.innerWidth < 900) {
      resultAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
      prevRef.current = { text, result };
      setText(content);
      setFileNote(`${t.fileLoaded}: ${file.name}`);
      scoreText(content, false);
    } catch {
      setError("generic");
    } finally {
      setReadingFile(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const trySample = () => {
    prevRef.current = { text, result };
    const sample = sampleText ?? DEFAULT_SAMPLE;
    setText(sample);
    setFileNote("");
    setError(null);
    scoreText(sample, true);
  };

  const undoSample = () => {
    const prev = prevRef.current;
    setText(prev ? prev.text : "");
    setResult(prev ? prev.result : null);
    prevRef.current = null;
    setIsSample(false);
    setError(null);
  };

  const clearAll = () => {
    prevRef.current = { text, result };
    setText("");
    setResult(null);
    setError(null);
    setFileNote("");
    setIsSample(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const state = readingFile ? "working" : error ? "error" : result ? "success" : "idle";
  const errorText =
    error === "no-words"
      ? t.errorNoWords
      : error === "too-large"
        ? t.errorTooLarge
        : error === "too-long"
          ? t.errorTooLong
          : error === "not-txt"
            ? t.errorNotTxt
            : t.errorGeneric;

  const freVal = result ? result.fleschReadingEase : 0;
  const fkVal = result ? result.fleschKincaidGrade : 0;
  const hardSentences = result ? result.hardSentences : [];
  const over20 = hardSentences.filter((s) => s.words > 20);
  const markerLeft = `${Math.max(0, Math.min(100, freVal))}%`;
  const uid = capability.replace(/[^a-z0-9-]/gi, "");

  const exportFiles = useMemo(() => {
    if (!result) return null;
    const report = [
      "Flesch Reading Ease and Flesch-Kincaid Grade report — Readability Checker",
      "",
      `Flesch Reading Ease: ${fmt3(result.fleschReadingEase)}`,
      `Flesch-Kincaid Grade Level: ${fmt2(result.fleschKincaidGrade)}`,
      `Grade band: ${result.gradeBand} (${result.bandLabel})`,
      `Words: ${result.counts.words}`,
      `Sentences: ${result.counts.sentences}`,
      `Syllables: ${result.counts.syllables}`,
      result.counts.words < 100 ? t.shortWarning : "",
      "",
      text,
    ].filter(Boolean).join("\n");
    const header = "index,words,syllables,flag,note\n";
    const rows = result.sentences.map((sent, index) => {
      const flag = sent.words > 20 ? "over-20-words" : sent.hard ? "hard" : "ok";
      const note = sent.words > 20 ? t.hardLong : sent.hard ? sent.reason : "";
      return [String(index + 1), String(sent.words), String(sent.syllables), flag, `"${(`${sent.text} ${note}`).replace(/"/g, '""')}"`].join(",");
    });
    const csv = header + rows.join("\n") + "\n";
    return {
      txt: URL.createObjectURL(new Blob([report], { type: "text/plain;charset=utf-8" })),
      csv: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })),
    };
  }, [result, t.shortWarning, t.hardLong]);

  return (
    <form
      noValidate
      className="rc-tool ss-tool"
      aria-label={t.checkerLabel}
      data-capability={capability}
      data-operation="tool-spec"
      data-state={state}
      data-error={error ?? undefined}
      onSubmit={onSubmit}
    >
      <div className="rc-workbench">
        <div className="rc-editor">
          <label className="rc-field-label" htmlFor={`rc-source-${uid}`}>
            {t.sourceLabel}
          </label>
          <textarea
            id={`rc-source-${uid}`}
            data-tool-input="source"
            className="rc-textarea"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setIsSample(false);
              if (error) setError(null);
            }}
            placeholder={t.sourcePlaceholder}
            rows={10}
            spellCheck={false}
          />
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
              ref={fileRef}
              id={`rc-file-${uid}`}
              data-tool-input="file"
              type="file"
              accept=".txt,.pdf,text/plain,application/pdf"
              className="rc-file-input"
              onChange={(e) => void onFile(e.target.files?.[0] ?? undefined)}
            />
            <label className="rc-choose ss-secondary" htmlFor={`rc-file-${uid}`}>
              {t.chooseFile}
            </label>
            <span className="rc-drop-note">{readingFile ? t.working : t.fileLabel}</span>
            {fileNote ? <span className="rc-file-note">{fileNote}</span> : null}
          </div>

          <div className="capability-actions">
            <button
              type="submit"
              className="rc-primary ss-button-primary primary"
              data-jtbd-action="check"
              aria-disabled={!ready}
            >
              {ready ? t.check : t.checkNotReady}
            </button>
          </div>

          <div className="rc-editor-actions">
            <button type="button" className="rc-quiet-link rc-sample" data-shipsite-example="true" onClick={trySample}>
              {t.trySample}
            </button>
            {isSample || prevRef.current ? (
              <button type="button" className="rc-quiet-link rc-undo" onClick={undoSample}>
                {t.undoSample}
              </button>
            ) : null}
            <button type="button" className="rc-quiet-link" onClick={clearAll}>
              {t.clear}
            </button>
          </div>
          <p className="rc-hint">{t.sourceHint}</p>
          {isSample ? (
            <p className="rc-hint" data-shipsite-example-credit>{t.sampleCredit}</p>
          ) : null}
        </div>

        <div className="rc-scoreboard" data-tool-output data-state={state} ref={resultAnchorRef}>
          {error ? (
            <div className="rc-error" role="alert" data-tool-error>
              <p>{errorText}</p>
            </div>
          ) : null}
          {!result ? (
            !error ? (
              <div className="rc-empty" data-state="empty">
                <p className="rc-empty-title">{t.emptyResultTitle}</p>
                <p className="rc-empty-body">{t.emptyResultBody}</p>
              </div>
            ) : null
          ) : (
            <div className="rc-result rc-arrive" data-shipsite-sample={isSample ? "true" : undefined}>
              <div className="rc-result-top">
                {isSample ? <span className="rc-sample-badge">{t.sampleBadge}</span> : null}
              </div>
              <div className="rc-score-pair">
                <div className="rc-score">
                  <span className="rc-big-number">{fmt3(freVal)}</span>
                  <span className="rc-score-name">{t.fleschLabel}</span>
                </div>
                <div className="rc-score">
                  <span className="rc-big-number">{fmt2(fkVal)}</span>
                  <span className="rc-score-name">{t.fkLabel}</span>
                </div>
              </div>
              <p className="rc-band">
                <strong>{result.gradeBand}</strong> — {result.bandLabel}
              </p>
              <div className="rc-scale" role="img" aria-label={t.scaleLabel}>
                <div className="rc-scale-track">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="rc-scale-marker" style={{ left: markerLeft }}>
                  {Math.round(freVal)}
                </div>
                <div className="rc-scale-labels">
                  <span>{t.scaleEasy}</span>
                  <span>{t.scalePlain}</span>
                  <span>{t.scaleFairly}</span>
                  <span>{t.scaleAcademic}</span>
                </div>
              </div>
              <div className="rc-audit">
                <p className="rc-audittitle">{t.auditLabel}</p>
                <p className="rc-audit-sub">
                  206.835 - 1.015 × ({result.counts.words}/{result.counts.sentences}) - 84.6 × (
                  {result.counts.syllables}/{result.counts.words}) = {fmt3(freVal)}
                </p>
                <p className="rc-audit-sub">
                  0.39 × ({result.counts.words}/{result.counts.sentences}) + 11.8 × (
                  {result.counts.syllables}/{result.counts.words}) - 15.59 = {fmt2(fkVal)}
                </p>
              </div>
              <dl className="rc-counts">
                <div>
                  <dt>{t.words}</dt>
                  <dd>{result.counts.words}</dd>
                </div>
                <div>
                  <dt>{t.sentences}</dt>
                  <dd>{result.counts.sentences}</dd>
                </div>
                <div>
                  <dt>{t.syllables}</dt>
                  <dd>{result.counts.syllables}</dd>
                </div>
                <div>
                  <dt>{t.avgWords}</dt>
                  <dd>{(result.counts.words / Math.max(1, result.counts.sentences)).toFixed(2)}</dd>
                </div>
              </dl>
              {result.counts.words < 100 ? <p className="rc-short-warning">{t.shortWarning}</p> : null}
              <div className="rc-hard">
                <div className="rc-hard-head">
                  <h3 className="rc-hard-heading">{t.hardLabel}</h3>
                  <span className="rc-over20">
                    {t.over20Words}: {over20.length}
                  </span>
                </div>
                {hardSentences.length ? (
                  <ul className="rc-hard-list">
                    {hardSentences.slice(0, 10).map((s, i) => (
                      <li key={i} className="rc-hard-sentence">
                        <span className="rc-hard-tag">
                          {s.words} {t.words.toLowerCase()}
                        </span>
                        <span className="rc-hard-text">{s.text}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rc-hard-none">{t.noHard}</p>
                )}
              </div>
              {baseline ? (
                <p className="rc-baseline-note">
                  {t.baselineSaved}: FRE {fmt3(baseline.fre)} · FK {fmt2(baseline.fk)}
                  {result ? ` (${result.fleschReadingEase - baseline.fre >= 0 ? "+" : ""}{fmt3(result.fleschReadingEase - baseline.fre)} / ${result.fleschKincaidGrade - baseline.fk >= 0 ? "+" : ""}${fmt2(result.fleschKincaidGrade - baseline.fk)})` : ""}
                </p>
              ) : null}
              <div className="rc-export-row">
                <button
                  type="button"
                  className="rc-secondary ss-secondary"
                  onClick={() => setBaseline({ fre: result.fleschReadingEase, fk: result.fleschKincaidGrade })}
                >
                  {t.markBaseline}
                </button>
                {exportFiles ? (
                  <>
                    <a className="rc-secondary ss-secondary" href={exportFiles.txt} download="readability-report.txt">
                      {t.exportTxt}
                    </a>
                    <a className="rc-secondary ss-secondary" href={exportFiles.csv} download="readability-sentences.csv">
                      {t.exportCsv}
                    </a>
                  </>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
