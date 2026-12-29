"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
type NavLink = { label: string; href: string };
type LinkGroup = { title: string; links: NavLink[] };
type SiteConfig = {
  brandName: string;
  brandLogo?: string | null | undefined;
  nav: NavLink[];
  navGroups?: { label: string; items: NavLink[] }[];
  footerGroups?: LinkGroup[];
  footerNote?: string | null | undefined;
};

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = usePathname() ?? currentPath ?? "/";
  const nav: NavLink[] = [...config.nav];
  for (const group of config.navGroups ?? []) {
    for (const item of group.items) {
      if (!nav.some((l) => l.href === item.href)) nav.push(item);
    }
  }
  const isCurrent = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
      <header className="ss-header">
        <div className="ss-shell ss-header-row">
          <Link href="/" className="ss-brand" aria-label={`${config.brandName} home`}>
            {config.brandLogo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={config.brandLogo} alt="" width={30} height={30} className="brand-logo" />
            ) : null}
            <span className="ss-brand-name">{config.brandName}</span>
          </Link>
          <nav className="ss-nav" aria-label="Main">
            {nav.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="ss-nav-link"
                aria-current={isCurrent(l.href) ? "page" : undefined}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <details className="ss-menu">
            <summary aria-label="Menu">Menu</summary>
            <div className="ss-menu-panel">
              {nav.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="ss-menu-link"
                  aria-current={isCurrent(l.href) ? "page" : undefined}
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </details>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <footer className="ss-footer">
      <div className="ss-shell ss-footer-grid">
        {(config.footerGroups ?? []).map((group) => (
          <div key={group.title} className="ss-footer-group">
            <h2 className="ss-footer-title">{group.title}</h2>
            <ul className="ss-footer-list">
              {group.links.map((l: NavLink) => (
                <li key={l.href}>
                  <Link href={l.href} className="ss-footer-link">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="ss-shell ss-footer-note-row">
        <p className="ss-footer-note">{config.footerNote}</p>
        <p className="ss-footer-credit">
          <a className="ss-footer-link" href="https://shipsite.dev">
            Built with ShipSite
          </a>
        </p>
      </div>
    </footer>
  );
}
