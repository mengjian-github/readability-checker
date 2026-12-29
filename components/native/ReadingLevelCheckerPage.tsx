import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { HeroTool } from "@/components/Layout";
import { uiStringsFor } from "@/lib/ui-strings";
import { PageSections, PageClosing } from "./PageSections";
import type { NativeRouteProps } from "./registry";

export default function ReadingLevelCheckerPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <a className="ss-skip" href="#main">
        {t.skipToMain}
      </a>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id="tool" title={content.h1 ?? content.title} intro={content.heroText}>
          <div className="ss-closing-action">
            <a className="ss-button ss-button-primary" href="/#tool">
              Open the readability checker
            </a>
          </div>
        </HeroTool>
        <PageSections sections={content.sections} faq={{ items: content.faq ?? [] }} />
        <PageClosing href="/#tool" label={t.check} line={t.emptyResultBody} />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
