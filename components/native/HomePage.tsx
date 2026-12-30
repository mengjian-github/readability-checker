import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { HeroTool, Section } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import ReadabilityChecker from "./ReadabilityChecker";
import { PageSections, PageFaq, PageClosing } from "./PageSections";
import type { NativeRouteProps } from "./registry";

export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToMain}
      </a>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id="tool" title={content.h1 ?? content.title} intro={content.heroText}>
          <ReadabilityChecker t={t} capability="readability-check" />
        </HeroTool>
        <PageSections
          sections={content.sections.filter(
            (section) => !["how-it-works", "worked-example", "editing-habits", "limitations", "interpreting-scores"].includes(section.id),
          )}
        />
        <Section id="go-deeper" title="Go deeper on the guide pages">
          <p>
            The full walkthroughs live where you need them: how the math works, a worked example
            before and after editing, the limits worth knowing, and what each grade band means are
            on the <a href="/reading-level-checker/">reading level checker guide</a>, and the
            step-by-step count method is on the{" "}
            <a href="/flesch-kincaid-calculator/">Flesch–Kincaid calculator</a> page.
          </p>
        </Section>
        <PageFaq faq={content.faq ?? []} title="Questions readers ask" />
        <PageClosing href="#tool" label={t.check} line={t.emptyResultBody} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
