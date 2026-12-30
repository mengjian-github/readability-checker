import { Fragment } from "react";
import { Section, Points, Faq, inline } from "@/components/Layout";
import type { PageContent } from "@/lib/content";

type SectionShape = PageContent["sections"][number] & { lead?: string };
type StepShape = { title?: unknown; body?: unknown };

/** Prose: one paragraph per blank-line block, links live. */
function Paragraphs({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/).filter(Boolean);
  return (
    <>
      {blocks.map((block, index) => (
        <p key={index}>{inline(block)}</p>
      ))}
    </>
  );
}

export function renderBody(body: unknown): React.ReactNode {
  if (typeof body === "string") return <Paragraphs text={body} />;
  return (body as React.ReactNode) ?? null;
}

function toPoints(steps: readonly StepShape[]) {
  return steps.map((step, index) => ({
    key: String(index),
    title: typeof step.title === "string" ? inline(step.title) : undefined,
    text: renderBody(step.body),
  }));
}

export function PageSections({
  sections,
  faq,
}: {
  sections: readonly SectionShape[];
  faq?: { items: readonly { question: unknown; answer: unknown }[] };
}) {
  if (!sections.length) return null;
  return (
    <article className="ss-article">
      {sections.map((section, index) => {
        const steps = [
          ...((section.items ?? []) as readonly StepShape[]),
          ...((section.steps ?? []) as readonly StepShape[]),
        ];
        const hasPoints = steps.length > 0;
        const isFaq = section.id === "faq" && faq && faq.items.length > 0;
        const domId = section.id === "tool" ? "tool-notes" : section.id;
        return (
          <Section
            key={section.id}
            id={domId}
            title={typeof section.title === "string" ? section.title : undefined}
            lead={typeof section.lead === "string" && section.lead ? section.lead : undefined}
            band={index % 2 === 1}
          >
            {renderBody(section.body)}
            {hasPoints ? <Points items={toPoints(steps)} /> : null}
            {section.table ? (
              <div className="ss-scroll">
                <table>
                  {section.table.caption ? <caption>{inline(section.table.caption)}</caption> : null}
                  <thead>
                    <tr>
                      {section.table.columns.map((column, i) => (
                        <th key={i} scope="col">{inline(column)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {section.table.rows.map((row, r) => (
                      <tr key={r}>
                        {row.cells.map((cell, c) => (
                          <td key={c}>{inline(cell)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {isFaq ? (
              <Faq
                items={faq!.items.map((entry, i) => ({
                  key: String(i),
                  question: typeof entry.question === "string" ? entry.question : String(entry.question),
                  answer: typeof entry.answer === "string" ? inline(entry.answer) : (entry.answer as React.ReactNode),
                }))}
              />
            ) : null}
          </Section>
        );
      })}
    </article>
  );
}

export function PageFaq({ faq, title }: { faq: readonly { question: unknown; answer: unknown }[]; title: string }) {
  if (!faq?.length) return null;
  return (
    <Section id="faq" title={title}>
      <Faq
        items={faq.map((entry, index) => ({
          key: String(index),
          question: (typeof entry.question === "string" ? inline(entry.question) : (entry.question as React.ReactNode)),
          answer: (typeof entry.answer === "string" ? inline(entry.answer) : (entry.answer as React.ReactNode)),
        })) as never}
      />
    </Section>
  );
}

/** The page's last word, back at this page's tool. */
export function PageClosing({ href, label, line }: { href: string; label: string; line: string }) {
  return (
    <Section id="closing" title={label} lead={line} band>
      <div className="ss-closing-action">
        <a className="ss-button ss-button-primary" href={href}>
          {label}
        </a>
      </div>
    </Section>
  );
}
