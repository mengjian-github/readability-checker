import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { inline } from "@/components/Layout";
import { PageSections } from "./PageSections";
import ContactForm from "./ContactForm";
import type { NativeRouteProps } from "./registry";

export default function ContactPage({ content, config }: NativeRouteProps) {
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
          </header>
          <div className="ss-contact-grid">
            <div className="ss-legal-prose ss-contact-form-col">
              <h2>Send a message</h2>
              <ContactForm />
            </div>
            <div className="ss-legal-prose ss-contact-side">
              <PageSections sections={content.sections} />
            </div>
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
