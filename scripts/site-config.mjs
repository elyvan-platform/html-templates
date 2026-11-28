// Public origin used for canonical, hreflang, Open Graph, sitemap and robots.txt.
// Read at call time so tests and builds can set SITE_URL after import.
export const DEFAULT_SITE_URL = "http://localhost:4321";

export function isSiteUrlConfigured() {
  return Boolean(process.env.SITE_URL && process.env.SITE_URL.trim());
}

export function siteUrl() {
  const value = (process.env.SITE_URL || "").trim().replace(/\/+$/, "");
  return value || DEFAULT_SITE_URL;
}

export function absoluteUrl(pathname, base = siteUrl()) {
  return `${base}${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
}
