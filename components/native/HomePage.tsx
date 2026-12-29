import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { HeroTool } from "@/components/Layout";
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
        <PageSections sections={content.sections} />
        <PageFaq faq={content.faq ?? []} title="Questions readers ask" />
        <PageClosing href="#tool" label={t.check} line={t.emptyResultBody} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
