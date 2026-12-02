import { readRecipe } from "./recipe.mjs";
import { readConfig, validateImage } from "./fields.mjs";
import { isDefaultLayout, validateLayout } from "./sections.mjs";

export const PROJECT_SCHEMA_VERSION = 1;
export const PROJECT_FORMAT = "template.space/projeto";
export const MAX_PROJECT_FILE = 8 * 1024 * 1024;
export const DEFAULT_NAME = "Projeto sem nome";
export const MIGRATIONS = {};

const MAX_VALUE_LENGTH = 10000;
const record = value => value && typeof value === "object" && !Array.isArray(value);
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const lookup = new Map([...alphabet].map((char, index) => [char, index]));

export function toBase64(bytes) {
  const parts = [];
  for (let start = 0; start < bytes.length; start += 3 * 8192) {
    const chunk = bytes.subarray(start, start + 3 * 8192);
    let out = "";
    for (let i = 0; i < chunk.length; i += 3) {
      const n = (chunk[i] << 16) | ((chunk[i + 1] ?? 0) << 8) | (chunk[i + 2] ?? 0);
      out += alphabet[n >> 18] + alphabet[(n >> 12) & 63] +
        (i + 1 < chunk.length ? alphabet[(n >> 6) & 63] : "=") +
        (i + 2 < chunk.length ? alphabet[n & 63] : "=");
    }
    parts.push(out);
  }
  return parts.join("");
}

export function fromBase64(text) {
  if (typeof text !== "string" || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) {
    throw new Error("Dados de imagem inválidos.");
  }
  const pad = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
  const bytes = new Uint8Array((text.length / 4) * 3 - pad);
  let out = 0;
  for (let i = 0; i < text.length; i += 4) {
    let n = 0;
    for (let j = 0; j < 4; j++) n = (n << 6) | (lookup.get(text[i + j]) ?? 0);
    for (const shift of [16, 8, 0]) if (out < bytes.length) bytes[out++] = (n >> shift) & 255;
  }
  return bytes;
}

export function normalizeName(value) {
  const name = typeof value === "string"
    ? value.replace(/[\p{Cc}\p{Cs}\u2028\u2029]/gu, " ").replace(/\s+/g, " ").trim().normalize("NFC") : "";
  return name ? [...name].slice(0, 80).join("").trim() || DEFAULT_NAME : DEFAULT_NAME;
}

export function slugifyName(name) {
  return normalizeName(name).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "projeto";
}

export function projectFilename(manifest, name) {
  return `${manifest.slug}-projeto-${slugifyName(name)}.json`;
}

const newId = () => globalThis.crypto.randomUUID();

export function createProject(manifest, { name, language = manifest.language ?? "pt-PT", values = {}, assets = {}, layout, recipe, thumbnail, now = new Date() } = {}) {
  const stamp = now.toISOString();
  if (recipe !== undefined) recipe = readRecipe(manifest, { recipe });
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: newId(),
    template: manifest.slug,
    language,
    name: normalizeName(name),
    createdAt: stamp,
    updatedAt: stamp,
    revision: 1,
    values: { ...values },
    assets: Object.fromEntries(Object.entries(assets).map(([id, { type, bytes }]) => [id, { type, bytes: new Uint8Array(bytes) }])),
    ...(layout && !isDefaultLayout(manifest, layout) ? { layout } : {}),
    ...(recipe === undefined ? {} : { recipe }),
    ...(thumbnail ? { thumbnail } : {}),
  };
}

export function duplicateProject(manifest, source, now = new Date()) {
  const copy = createProject(manifest, {
    name: normalizeName(`Cópia de ${source.name}`), language: source.language ?? "pt-PT", values: source.values, assets: source.assets, layout: source.layout, recipe: readRecipe(manifest, source), thumbnail: source.thumbnail, now,
  });
  return copy;
}

// Devolve { record, readOnly }. Nunca muta o original; lança se uma migração falhar.
export function migrateProject(input, migrations = MIGRATIONS, current = PROJECT_SCHEMA_VERSION) {
  if (!record(input) || !Number.isInteger(input.schemaVersion) || input.schemaVersion < 1) {
    throw new Error("Registo de projeto inválido.");
  }
  if (input.schemaVersion > current) return { record: input, readOnly: true, migrated: false };
  let result = structuredClone(input);
  for (let version = result.schemaVersion; version < current; version++) {
    if (typeof migrations[version] !== "function") throw new Error(`Sem migração da versão ${version}.`);
    result = migrations[version](result);
    result.schemaVersion = version + 1;
  }
  return { record: result, readOnly: false, migrated: input.schemaVersion < current };
}

export function validateProject(manifest, value) {
  const errors = [];
  if (!record(value)) return { valid: false, errors: ["Registo inválido."] };
  if (typeof value.id !== "string" || !value.id) errors.push("id inválido");
  if (value.template !== manifest.slug) errors.push("template diferente");
  if (typeof value.name !== "string") errors.push("nome inválido");
  if (!Number.isInteger(value.revision)) errors.push("revisão inválida");
  for (const key of ["createdAt", "updatedAt"]) if (typeof value[key] !== "string") errors.push(`${key} inválido`);
  if (!record(value.values) || Object.values(value.values).some(item => typeof item !== "string")) errors.push("valores inválidos");
  if (!record(value.assets)) errors.push("imagens inválidas");
  else {
    for (const field of manifest.fields.filter(item => item.type === "image")) {
      if (!Object.hasOwn(value.assets, field.id)) continue;
      const asset = value.assets[field.id];
      try {
        if (!record(asset) || !(asset.bytes instanceof Uint8Array)) throw new Error("formato");
        if (validateImage(field, asset.bytes).type !== asset.type) throw new Error("tipo");
      } catch {
        errors.push(`imagem inválida: ${field.id}`);
      }
    }
  }
  if (value.layout !== undefined && validateLayout(manifest, value.layout).errors.length) errors.push("layout inválido");
  if (value.schemaVersion <= PROJECT_SCHEMA_VERSION) {
    try { readRecipe(manifest, value); } catch (error) { errors.push(error.message); }
  }
  if (value.thumbnail !== undefined && !(record(value.thumbnail) && value.thumbnail.bytes instanceof Uint8Array &&
      typeof value.thumbnail.type === "string")) errors.push("miniatura inválida");
  return { valid: errors.length === 0, errors };
}

// Classifica um registo guardado para a lista: ok | future | damaged.
export function inspectProject(manifest, input, migrations = MIGRATIONS) {
  let migrated;
  try {
    migrated = migrateProject(input, migrations);
  } catch (error) {
    return { status: "damaged", record: input, error: error.message };
  }
  const { valid, errors } = validateProject(manifest, migrated.record);
  if (!valid) return { status: "damaged", record: input, error: errors.join("; ") };
  return { status: migrated.readOnly ? "future" : "ok", record: migrated.record, migrated: migrated.migrated };
}

// Extrai valores e imagens utilizáveis, descartando campos que o manifesto já não tem.
export function projectState(manifest, value) {
  const recipe = readRecipe(manifest, value);
  const textIds = new Set(manifest.fields.filter(field => field.type !== "image").map(field => field.id));
  const values = {};
  for (const [id, item] of Object.entries(value.values ?? {})) if (textIds.has(id) && typeof item === "string") values[id] = item;
  const assets = new Map();
  for (const field of manifest.fields.filter(item => item.type === "image")) {
    if (record(value.assets) && Object.hasOwn(value.assets, field.id)) {
      assets.set(field.id, validateImage(field, value.assets[field.id].bytes));
    }
  }
  return { language: value.language === undefined ? "pt-PT" : value.language, legacy: value.language === undefined, values, assets, ...(recipe === undefined ? {} : { recipe }), layout: validateLayout(manifest, value.layout).layout };
}

export function serializeProject(manifest, value) {
  const recipe = value.schemaVersion > PROJECT_SCHEMA_VERSION ? undefined : readRecipe(manifest, value);
  const assets = {};
  for (const field of manifest.fields.filter(item => item.type === "image")) {
    const asset = record(value.assets) && Object.hasOwn(value.assets, field.id) ? value.assets[field.id] : null;
    try {
      const checked = asset && validateImage(field, asset.bytes);
      if (checked) assets[field.id] = { type: checked.type, data: toBase64(checked.bytes) };
    } catch { /* imagem danificada: não é exportada */ }
  }
  const values = {};
  if (record(value.values)) {
    for (const [id, item] of Object.entries(value.values)) if (typeof item === "string") values[id] = item;
  }
  return JSON.stringify({
    format: PROJECT_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    template: manifest.slug,
    language: value.language === undefined ? "pt-PT" : value.language,
    name: normalizeName(value.name),
    createdAt: typeof value.createdAt === "string" ? value.createdAt : new Date().toISOString(),
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date().toISOString(),
    values,
    assets,
    ...(recipe === undefined ? {} : { recipe }),
    ...(value.layout && !isDefaultLayout(manifest, value.layout) ? { layout: validateLayout(manifest, value.layout).layout } : {}),
  }, null, 2) + "\n";
}

// Devolve { name, values, assets, unknown } pronto para createProject; lança em ficheiros inválidos.
export function parseProjectFile(manifest, text, resolveManifest = language => {
  if (language !== (manifest.language ?? "pt-PT")) throw new Error("O idioma do projeto é incompatível.");
  return manifest;
}) {
  if (typeof text !== "string" || text.length > MAX_PROJECT_FILE) throw new Error("O ficheiro excede 8 MiB.");
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("O ficheiro não contém JSON válido.");
  }
  if (!record(data)) throw new Error("O ficheiro de projeto é inválido.");
  const language = data.language === undefined ? "pt-PT" : data.language;
  manifest = resolveManifest(language);
  const textIds = new Set(manifest.fields.filter(field => field.type !== "image").map(field => field.id));
  if (!Object.hasOwn(data, "format")) {
    const legacy = readConfig(manifest, data);
    for (const item of Object.values(legacy.values)) {
      if (typeof item !== "string") throw new Error("Os valores do ficheiro têm de ser texto.");
    }
    return { name: DEFAULT_NAME, language, values: legacy.values, assets: {}, layout: legacy.layout, ...(legacy.recipe === undefined ? {} : { recipe: legacy.recipe }), unknown: legacy.unknown };
  }
  if (data.format !== PROJECT_FORMAT) throw new Error("O formato do ficheiro não é reconhecido.");
  if (data.schemaVersion !== PROJECT_SCHEMA_VERSION) throw new Error("A versão do ficheiro de projeto é incompatível.");
  if (data.template !== manifest.slug) throw new Error("O projeto pertence a outro template.");
  if (!record(data.values) || !record(data.assets)) throw new Error("O ficheiro de projeto está incompleto.");
  const values = {};
  for (const id of textIds) {
    if (!Object.hasOwn(data.values, id)) continue;
    const item = data.values[id];
    if (typeof item !== "string" || item.length > MAX_VALUE_LENGTH) throw new Error("Os valores do ficheiro têm de ser texto.");
    values[id] = item;
  }
  const assets = {};
  for (const field of manifest.fields.filter(item => item.type === "image")) {
    if (!Object.hasOwn(data.assets, field.id)) continue;
    const item = data.assets[field.id];
    if (!record(item) || typeof item.data !== "string" || item.data.length > Math.ceil(field.maxBytes / 3) * 4 + 4) {
      throw new Error(`Imagem inválida ou demasiado grande: ${field.label}.`);
    }
    const { type, bytes } = validateImage(field, fromBase64(item.data));
    assets[field.id] = { type, bytes };
  }
  const parsed = validateLayout(manifest, data.layout);
  if (parsed.errors.length) throw new Error(parsed.errors.join(" "));
  const recipe = readRecipe(manifest, data);
  return { name: normalizeName(data.name), language, values, assets, ...(recipe === undefined ? {} : { recipe }), layout: parsed.layout, unknown: parsed.unknown };
}
