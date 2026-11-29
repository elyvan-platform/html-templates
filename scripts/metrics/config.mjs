import { publicOrigin } from "../site-config.mjs";

export const RETENTION_DAYS = 90;
export const MAX_BODY_BYTES = 512;
export const PAGE_KINDS = ["showcase", "viewer", "customizer", "guide", "portal"];
export const FEEDBACK_VALUES = ["useful", "not_useful", "using"];
export const METRIC_LANGS = ["pt-PT", "en"];

// Níveis: 0 visita, 1 exploração, 2 intenção, 3 adoção declarada. O nível 4 (adoção verificada) não é mensurável.
// `fields` lista as chaves de payload aceites além de `event`; `slug` obrigatório quando `slugRequired`.
export const EVENTS = {
  page_view: { level: 0, fields: ["kind", "slug", "lang"], kindRequired: true },
  demo_open: { level: 1, fields: ["slug", "lang"], slugRequired: true },
  guide_view: { level: 1, fields: ["kind", "slug", "lang"] },
  download_click: { level: 2, fields: ["slug", "lang"], slugRequired: true },
  download_served: { level: 2, fields: ["slug", "lang"], slugRequired: true },
  customizer_download: { level: 2, fields: ["slug", "lang"], slugRequired: true },
  feedback: { level: 3, fields: ["slug", "lang", "value"], slugRequired: true, valueRequired: true },
};

export const LEVEL_LABELS = {
  0: "N0 Visita",
  1: "N1 Exploração",
  2: "N2 Intenção (ficheiro obtido)",
  3: "N3 Adoção declarada",
  4: "N4 Adoção verificada",
};

const ENDPOINT_PATH = /^\/[a-z0-9/_-]*$/;
const CF_TOKEN = /^[a-f0-9]{32}$/;

function resolveEndpoint(value) {
  const input = value?.trim();
  if (!input) return null;
  if (ENDPOINT_PATH.test(input)) return input;
  const match = input.match(/^(https:\/\/[^/?#]+)(\/[a-z0-9/_-]*)$/i);
  const origin = match && publicOrigin(match[1]);
  if (!origin) {
    throw new Error("METRICS_ENDPOINT deve ser um caminho relativo (ex.: /metrics) ou um URL HTTPS público sem query nem fragmento.");
  }
  return origin + match[2];
}

// Desligado por omissão: sem variáveis de ambiente o HTML gerado não muda.
export function resolveMetricsConfig(env = {}) {
  const endpoint = resolveEndpoint(env.METRICS_ENDPOINT);
  const token = env.CF_WEB_ANALYTICS_TOKEN?.trim();
  if (token && !CF_TOKEN.test(token)) {
    throw new Error("CF_WEB_ANALYTICS_TOKEN inválido: esperado um token de 32 caracteres hexadecimais.");
  }
  const cfToken = token || null;
  // O token CF só mede visitas; o cliente próprio só é ativado com endpoint.
  const enabled = Boolean(endpoint || cfToken);
  return { enabled, endpoint, cfToken, feedback: Boolean(endpoint) && env.METRICS_FEEDBACK !== "0", feedbackUrl: null };
}
