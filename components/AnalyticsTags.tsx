"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

const isProductionBuild = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

/**
 * Loads the owner's analytics tags (lib/site-config.json analyticsTags) on the
 * production build only. Renders nothing: the loaders are appended to
 * document.head from one effect, once per page load. Vendor bootstraps are
 * ordinary code in the effect, never script text.
 */
export default function AnalyticsTags() {
  useEffect(() => {
    if (!isProductionBuild) return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;

    const head = document.head;
    // Mount once per page load: never add a tag twice.
    if (head.querySelector("script[data-shipsite-analytics]")) return;

    const loadScript = (url: string, attrs: Record<string, string> = {}): boolean => {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return false;
      }
      if (parsed.protocol !== "https:") return false;
      const script = document.createElement("script");
      script.src = parsed.toString();
      script.async = true;
      script.dataset.shipsiteAnalytics = "1";
      for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
      head.appendChild(script);
      return true;
    };

    // GA4
    if (typeof tags.ga4 === "string" && tags.ga4) {
      const layer: unknown[] = [];
      window.dataLayer = layer;
      window.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        layer.push(arguments);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Google Tag Manager
    if (typeof tags.gtm === "string" && tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      loadScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Microsoft Clarity
    if (typeof tags.clarity === "string" && tags.clarity) {
      const q: unknown[] = [];
      const clarity = function clarity(...args: unknown[]) {
        q.push(args);
      };
      (clarity as ((...args: unknown[]) => void) & { q?: unknown[] }).q = q;
      window.clarity = clarity;
      loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Cloudflare Web Analytics
    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      loadScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible — the src comes from the config, never written here.
    if (typeof tags.plausible?.src === "string" && tags.plausible.src) {
      const attrs: Record<string, string> = {};
      if (typeof tags.plausible.domain === "string" && tags.plausible.domain) {
        attrs["data-domain"] = tags.plausible.domain;
      }
      loadScript(tags.plausible.src, attrs);
    }
  }, []);

  return null;
}
