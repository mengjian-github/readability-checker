import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { inline } from "@/components/Layout";
import { PageSections, PageFaq } from "./PageSections";
import type { NativeRouteProps } from "./registry";

/**
 * A legal page: narrow prose column, the policy's own headings in order,
 * a fact line under the title, and one way back to the tool at the end.
 */
export default function LegalPage({
  content,
  config,
  closingLabel,
  closingLine,
}: NativeRouteProps & { closingLabel: string; closingLine: string }) {
  const sections = content.sections.filter((section) => section.id !== "faq");
  const faqSection = content.sections.find((section) => section.id === "faq");
  const updated = (content as { updatedAt?: string }).updatedAt;
  return (
    <>
      <a className="ss-skip" href="#main">
        Skip to content
      </a>
      <SiteHeader config={config} />
      <main id="main">
        <article className="ss-page-body">
          <header className="ss-legal-head">
            <h1>{content.h1 ?? content.title}</h1>
            {content.heroText ? <p className="ss-legal-lede">{inline(content.heroText)}</p> : null}
            {updated ? (
              <p className="ss-legal-updated">
                Last updated: <time dateTime={updated}>{updated}</time>
              </p>
            ) : null}
          </header>
          <div className="ss-legal-prose">
            <PageSections sections={sections} />
            <PageFaq
              faq={content.faq ?? []}
              title={typeof faqSection?.title === "string" ? faqSection.title : "Frequently asked questions"}
            />
          </div>
          <div className="ss-legal-closing">
            <a className="ss-button ss-button-primary" href="/">
              {closingLabel}
            </a>
            <p className="ss-legal-closing-line">{closingLine}</p>
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
