import { readRecipe } from "./recipe.mjs";
import { validateLayout } from "./sections.mjs";

const colorPattern = /^#[0-9a-f]{6}$/i;
const patterns = {
  email: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/u,
  tel: /^\+?[0-9 ().-]{6,20}$/,
  color: colorPattern,
};

function isHttpUrl(value) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function contrastRatio(first, second) {
  const luminance = (hex) => hex.slice(1).match(/../g).reduce((sum, pair, index) => {
    const channel = parseInt(pair, 16) / 255;
    const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    return sum + linear * [0.2126, 0.7152, 0.0722][index];
  }, 0);
  const a = luminance(first) + 0.05;
  const b = luminance(second) + 0.05;
  return Math.max(a, b) / Math.min(a, b);
}

export function validateConfig(manifest, config, assets = new Map()) {
  const errors = [];
  const values = {};
  const fields = new Map(manifest.fields.map(field => [field.id, field]));
  const requiredAltFields = new Set([...assets.keys()].map(id => fields.get(id)?.altField));
  for (const field of fields.values()) {
    if (field.type === "image") continue;
    const needsAlt = requiredAltFields.has(field.id);
    const raw = Object.hasOwn(config, field.id) ? config[field.id] : (needsAlt ? "" : field.default);
    const error = message => errors.push({ field: field.id, message });
    if (typeof raw !== "string") {
      error("Introduza um valor de texto.");
      continue;
    }
    const singleLine = raw.replaceAll("\t", " ");
    const value = singleLine.trim().normalize("NFC");
    const limit = field.maxLength ?? { email: 254, url: 2048, tel: 21 }[field.type] ?? 120;
    if (/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(singleLine)) error("Use apenas uma linha, sem caracteres de controlo.");
    else if (value.length > limit) error(`Use até ${limit} caracteres.`);
    else if (!value && (field.required || needsAlt)) {
      error("Preencha este campo.");
    } else if (value && field.type === "email" && !patterns.email.test(value)) error("Introduza um e-mail válido.");
    else if (value && field.type === "tel" && (!patterns.tel.test(value) || value.replace(/\D/g, "").length < 6)) {
      error("Introduza um telefone com pelo menos seis dígitos.");
    } else if (value && field.type === "url" && !isHttpUrl(value)) error("Introduza um endereço http:// ou https:// válido.");
    else if (value && field.type === "color" && !patterns.color.test(value)) error("Use uma cor no formato #RRGGBB.");
    else values[field.id] = field.type === "color" ? value.toLowerCase() : value;
  }

  for (const { fg, bg, min } of manifest.contrast) {
    const first = values[fg] ?? fg;
    const second = values[bg] ?? bg;
    if (!colorPattern.test(first) || !colorPattern.test(second)) continue;
    const ratio = contrastRatio(first, second);
    if (ratio < min) {
      errors.push({
        field: fields.has(fg) ? fg : bg,
        message: `Contraste entre ${first} e ${second}: ${ratio.toFixed(2)}:1. Mínimo: ${min}:1.`,
      });
    }
  }
  return { values, errors };
}

const startsWith = (bytes, signature, offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

export function validateImage(field, bytes) {
  if (bytes.length > field.maxBytes) throw new Error(`A imagem excede o limite de ${field.maxBytes / 1000} kB.`);
  const formats = [
    ["png", "image/png", startsWith(bytes, [137, 80, 78, 71, 13, 10, 26, 10])],
    ["jpg", "image/jpeg", startsWith(bytes, [255, 216, 255])],
    ["webp", "image/webp", startsWith(bytes, [82, 73, 70, 70]) && startsWith(bytes, [87, 69, 66, 80], 8)],
  ];
  const format = formats.find(([, , matches]) => matches);
  if (!format) throw new Error("Selecione uma imagem PNG, JPEG ou WebP válida.");
  const [ext, type] = format;
  return { file: `assets/custom/${field.id}.${ext}`, type, bytes };
}

export function readConfig(manifest, config) {
  const record = value => value && typeof value === "object" && !Array.isArray(value);
  if (!record(config) || config.schemaVersion !== manifest.schemaVersion || config.template !== manifest.slug) {
    throw new Error("A versão ou o template deste ficheiro de configuração é incompatível.");
  }
  if ((config.language === undefined ? "pt-PT" : config.language) !== (manifest.language ?? "pt-PT")) {
    throw new Error("O idioma da configuração é incompatível.");
  }
  if (!record(config.values) || !record(config.assets)) throw new Error("O ficheiro de configuração está incompleto.");
  const valueFields = new Set(manifest.fields.filter(field => field.type !== "image").map(field => field.id));
  const imageFields = new Set(manifest.fields.filter(field => field.type === "image").map(field => field.id));
  const parsed = validateLayout(manifest, config.layout);
  if (parsed.errors.length) throw new Error(parsed.errors.join(" "));
  const recipe = readRecipe(manifest, config);
  return {
    ...(recipe === undefined ? {} : { recipe }),
    ...(config.layout === undefined ? {} : { layout: parsed.layout }),
    values: Object.fromEntries(Object.entries(config.values).filter(([id]) => valueFields.has(id))),
    images: Object.keys(config.assets).filter(id => imageFields.has(id)),
    unknown: Object.keys(config.values).some(id => !valueFields.has(id))
      || Object.keys(config.assets).some(id => !imageFields.has(id))
      || parsed.unknown
      || Object.keys(config).some(id => !["schemaVersion", "template", "language", "values", "assets", "layout", "recipe"].includes(id)),
  };
}
