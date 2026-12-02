import { promises as fs, readFileSync } from "node:fs";
import path from "node:path";
import { EVENTS, FEEDBACK_VALUES, METRIC_LANGS, PAGE_KINDS, RETENTION_DAYS } from "./config.mjs";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const emptyStore = () => ({ version: 1, days: {} });
export const dayOf = (date = new Date()) => date.toISOString().slice(0, 10);

// Aceita apenas chaves e valores da allowlist; qualquer outra coisa devolve null.
export function normalizeEvent(raw, { slugs = [] } = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (typeof raw.event !== "string") return null;
  const spec = Object.hasOwn(EVENTS, raw.event) ? EVENTS[raw.event] : null;
  if (!spec) return null;
  const allowed = new Set(["event", ...spec.fields]);
  if (Object.keys(raw).some(key => !allowed.has(key) || raw[key] === null)) return null;
  const known = new Set(slugs);
  const slug = raw.slug ?? null;
  if (slug !== null && (typeof slug !== "string" || !known.has(slug))) return null;
  if (spec.slugRequired && slug === null) return null;
  const lang = raw.lang ?? null;
  if (lang !== null && !METRIC_LANGS.includes(lang)) return null;
  const kind = raw.kind ?? null;
  if (kind !== null && !PAGE_KINDS.includes(kind)) return null;
  if (spec.kindRequired && kind === null) return null;
  const value = raw.value ?? null;
  if (value !== null && !FEEDBACK_VALUES.includes(value)) return null;
  if (spec.valueRequired && value === null) return null;
  return { event: raw.event, kind, slug, lang, value };
}

export const eventKey = ev => [ev.event, ev.kind ?? "", ev.slug ?? "", ev.lang ?? "", ev.value ?? ""].join("|");

export function parseKey(key) {
  const [event, kind, slug, lang, value] = key.split("|");
  return { event, kind, slug, lang, value };
}

export function recordEvent(store, ev, day = dayOf()) {
  const bucket = (store.days[day] ??= {});
  const key = eventKey(ev);
  bucket[key] = (bucket[key] ?? 0) + 1;
}

export function pruneStore(store, today = dayOf(), retentionDays = RETENTION_DAYS) {
  const limit = new Date(`${today}T00:00:00Z`).getTime() - retentionDays * 86400000;
  for (const day of Object.keys(store.days)) {
    if (!DAY.test(day) || new Date(`${day}T00:00:00Z`).getTime() <= limit) delete store.days[day];
  }
  return store;
}

function validStore(data) {
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  return data?.version === 1 && object(data.days)
    && Object.values(data.days).every(bucket => object(bucket)
      && Object.values(bucket).every(count => Number.isSafeInteger(count) && count >= 0));
}

export function loadStoreSync(file) {
  try {
    const data = JSON.parse(readFileSync(file, "utf8"));
    if (!validStore(data)) throw new Error("Formato de agregados inválido.");
    return data;
  } catch (error) {
    if (error.code === "ENOENT") return emptyStore();
    throw new Error("Não foi possível ler o ficheiro de agregados.", { cause: error });
  }
}

export async function saveStore(file, store) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(store), { mode: 0o600 });
  await fs.rename(tmp, file);
}
