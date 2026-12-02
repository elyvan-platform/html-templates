import { publicOrigin } from "../site-config.mjs";

export const RETENTION_DAYS = 90;
export const MAX_BODY_BYTES = 512;
export const PAGE_KINDS = ["showcase", "viewer", "customizer", "guide", "portal"];
export const FEEDBACK_VALUES = ["useful", "not_useful", "using_now"];
export const METRIC_LANGS = ["pt-PT", "en"];

export const EVENTS = {
  page_view: { fields: ["kind", "slug", "lang"], kindRequired: true },
  demo_open: { fields: ["slug", "lang"], slugRequired: true },
  guide_view: { fields: ["kind", "slug", "lang"], kindRequired: true },
  download_click: { fields: ["slug", "lang"], slugRequired: true },
  customizer_download: { fields: ["slug", "lang"], slugRequired: true },
  feedback: { fields: ["slug", "lang", "value"], slugRequired: true, valueRequired: true },
};

const ENDPOINT_PATH = /^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\/?$/;

export function resolveMetricsConfig(env = {}, { localCollector = false, siteUrl } = {}) {
  let endpoint = localCollector ? "/metrics" : null;
  const input = env.METRICS_ENDPOINT?.trim();
  if (input && !localCollector) {
    const origin = publicOrigin(siteUrl);
    const route = origin && input.startsWith(origin + "/") ? input.slice(origin.length) : input;
    if (!origin || !ENDPOINT_PATH.test(route) || origin + route !== env.METRICS_APPROVED_ENDPOINT?.trim()) {
      throw new Error("METRICS_ENDPOINT exige um coletor na origem pública SITE_URL e confirmação do URL exato em METRICS_APPROVED_ENDPOINT.");
    }
    endpoint = route;
  }
  // O beacon do fornecedor ainda não satisfaz os requisitos de privacidade do piloto.
  return { enabled: Boolean(endpoint), endpoint, feedback: Boolean(endpoint) && env.METRICS_FEEDBACK !== "0" };
}
