import { isIP } from "node:net";

export const DEFAULT_SITE_URL = "http://localhost:4321";

export function publicOrigin(value) {
  const input = value?.trim();
  // Validate the input before URL can normalize away paths and delimiters.
  if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(input || "")) return;
  let url;
  try { url = new URL(input); } catch { return; }
  const host = url.hostname;
  const labels = host.split(".");
  if (labels.length < 2 || isIP(host)
      || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
      || /(?:^|\.)(?:localhost|local|internal|invalid|test|example)$/.test(host)
      || /(?:^|\.)(?:example\.(?:com|net|org)|example|exemplo|placeholder|subdominio)(?:\.|$)/.test(host)) return;
  return url.origin;
}

export function resolveSiteConfig({ publicBuild = false, origin = process.env.SITE_URL } = {}) {
  const siteUrl = publicOrigin(origin);
  const allowIndexing = publicBuild === true;
  if (allowIndexing && !siteUrl) {
    throw new Error("O build público exige SITE_URL com uma origem HTTPS pública válida, sem porta, caminho, query ou fragmento.");
  }
  return { siteUrl: siteUrl ?? DEFAULT_SITE_URL, allowIndexing };
}

export function siteUrl() {
  return resolveSiteConfig().siteUrl;
}
