import { supportsRecipe } from "./customizer/recipe.mjs";
import { editablePages, entryPage } from "./customizer/paths.mjs";
import { readFileSync } from "node:fs";

export const catalog = JSON.parse(readFileSync(new URL("../distribution/customizer-catalog.json", import.meta.url)));
export const supportedSlugs = new Set();
const slugs = new Set();
for (const { slug, batch, status, reason } of catalog) {
  if (typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug) || slugs.has(slug) || ![0, 1, 2, 3].includes(batch) ||
      !["supported", "pending"].includes(status) || (status === "pending" && (typeof reason !== "string" || !reason.trim()))) {
    throw new Error(`Entrada inválida no catálogo de personalização: ${slug}.`);
  }
  slugs.add(slug);
  if (status === "supported") supportedSlugs.add(slug);
}

export function validateInventory(templates) {
  const actual = new Set(templates.map(template => template.slug));
  const missing = [...actual].filter(slug => !slugs.has(slug));
  const orphaned = [...slugs].filter(slug => !actual.has(slug));
  if (missing.length || orphaned.length) {
    throw new Error(`Inventário divergente. Em falta: ${missing.join(", ")}. Órfãos: ${orphaned.join(", ")}.`);
  }
}

export const manifestDir = new URL("../distribution/customizer/", import.meta.url);

const nonEmpty = value => typeof value === "string" && Boolean(value.trim());
const identifier = value => nonEmpty(value) && /^[a-z][a-z0-9-]*$/.test(value);
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
const packagePath = file => typeof file === "string" && file.split("/").every(part =>
  /^[\w.-]+$/.test(part) && part !== "." && part !== "..");

export function validateManifest(manifest, slug) {
  const fail = detail => { throw new Error(`Manifesto inválido (${slug}): ${detail}.`); };
  if (manifest?.slug !== slug || manifest.schemaVersion !== 1 || !nonEmpty(manifest.title) ||
      !Array.isArray(manifest.fields) || !manifest.fields.length || !Array.isArray(manifest.contrast)) fail("contrato v1");
  if (Object.hasOwn(manifest, "recipe") &&
      (!supportsRecipe(manifest) || Object.keys(manifest.recipe).length !== 2)) fail("Recipe");
  const entry = entryPage(manifest);
  const pages = editablePages(manifest);
  if (!Array.isArray(pages) || !pages.includes(entry) || new Set(pages).size !== pages.length ||
      pages.some(file => !packagePath(file) || !file.endsWith(".html")) ||
      (manifest.variantFile !== undefined && (!packagePath(manifest.variantFile) || !manifest.variantFile.endsWith(".css")))) fail("páginas ou CSS");
  const sections = manifest.sections ?? [];
  if (!Array.isArray(sections) || sections.some(section => !identifier(section?.id) ||
      !nonEmpty(section.label) || !nonEmpty(section.start) || (section.locked && section.optional)) ||
      new Set(sections.map(section => section.id)).size !== sections.length ||
      manifest.layout !== (sections.length ? undefined : "fixed")) fail("secções");
  const fields = new Map(manifest.fields.map(field => [field?.id, field]));
  if (fields.size !== manifest.fields.length) fail("IDs duplicados");
  for (const field of fields.values()) {
    if (!identifier(field?.id) || !nonEmpty(field.label) || typeof field.default !== "string" ||
        (field.maxLength !== undefined && !positiveInteger(field.maxLength)) ||
        !["text", "color", "email", "tel", "url", "image"].includes(field.type) ||
        (field.type === "image" && (!positiveInteger(field.maxBytes) || field.default !== "")) ||
        (field.section && !sections.some(section => section.id === field.section)) ||
        (field.altField && (field.type !== "image" || fields.get(field.altField)?.type !== "text")) ||
        !Array.isArray(field.targets) || !field.targets.length) fail(field?.id ?? "campo sem ID");
    for (const target of field.targets) {
      if (!packagePath(target?.file) || !(pages.includes(target.file) || target.file.endsWith(".css")) ||
          nonEmpty(target.find) === nonEmpty(target.cssVar) ||
          (target.replace !== undefined && !nonEmpty(target.replace)) ||
          (target.count !== undefined && !positiveInteger(target.count))) fail(`alvo de ${field.id}`);
    }
  }
  const color = value => /^#[a-f\d]{6}$/i.test(value) || fields.get(value)?.type === "color";
  for (const pair of manifest.contrast) {
    if (!pair || !color(pair.fg) || !color(pair.bg) || !(Number.isFinite(pair.min) && pair.min >= 1 && pair.min <= 21)) fail("contraste");
  }
  return manifest;
}
