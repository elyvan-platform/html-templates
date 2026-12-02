import { recipeFor } from "./customizer/recipe-registry.mjs";
import { runInNewContext } from "node:vm";
import { recipeEdit, supportsRecipe } from "./customizer/recipe.mjs";
import { contentLanguages, localizeCustomizerManifest, validateLocalizedInventory } from "./localized-content.mjs";
import assert from "node:assert/strict";
import { readdir, readFile, writeFile, unlink } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { catalog, manifestDir, validateInventory, validateManifest } from "./customizer-catalog.mjs";
import { applyCustomization, packageCustomization } from "./customizer/apply.mjs";
import { validateConfig, validateImage } from "./customizer/fields.mjs";
import { editablePages } from "./customizer/paths.mjs";
import { defaultLayout } from "./customizer/sections.mjs";
import { listTemplateDirectories } from "./showcase-lib.mjs";
import { buildTemplateZip, collectTemplateFiles } from "./template-package.mjs";
import { createZip, readZip } from "./zip-lib.mjs";

const sourceDir = new URL("../distribution/customizer-sources/", import.meta.url);
const defaultPage = "index.html";
const decode = value => value.replace(/&(amp|quot|apos|lt|gt|#39);/g,
  (_, entity) => ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", "#39": "'" })[entity]);

function replaceValue(literal, value, occurrences) {
  assert.equal(literal.split(value).length - 1, occurrences, literal);
  return literal.replaceAll(value, "{{value}}");
}

export async function generateManifest({ slug, batch, editor }, files) {
  if (batch === 0) return JSON.parse(await readFile(new URL(`${slug}.json`, sourceDir)));
  const {
    name, highlight, highlightText, highlightOccurrences = 1,
    highlightLabel = "Texto de destaque", pages = [defaultPage],
  } = editor;
  const titleTargets = [];
  for (const file of pages) {
    const html = files.get(file)?.toString();
    assert.ok(html, `${slug}: ${file}`);
    const titles = [...html.matchAll(/<title>([^<]+)<\/title>/gi)];
    assert.equal(titles.length, 1, file);
    const [find, title] = titles[0];
    const parts = title.split(/ (?:\||—|–) /);
    const offset = parts.at(-1) === name ? title.length - name.length : parts[0] === name ? 0 : -1;
    if (offset < 0) continue;
    titleTargets.push({ file, find, replace: `<title>${title.slice(0, offset)}{{value}}${title.slice(offset + name.length)}</title>` });
  }
  assert.ok(titleTargets.some(target => target.file === defaultPage), slug);
  return {
    schemaVersion: 1,
    slug,
    title: decode(name),
    layout: "fixed",
    ...(pages.length > 1 ? { pages } : {}),
    fields: [
      {
        id: "page-name", label: "Nome no título da página", type: "text",
        required: true, maxLength: 100, default: decode(name), targets: titleTargets,
      },
      {
        id: "highlight", label: highlightLabel, type: "text",
        required: true, maxLength: 140, default: decode(highlightText),
        targets: [{ file: defaultPage, find: highlight, replace: replaceValue(highlight, highlightText, highlightOccurrences) }],
      },
    ],
    contrast: [],
  };
}

function unpack(zip, slug) {
  const prefix = `${slug}/`;
  return new Map(readZip(zip).map(({ name, data }) => {
    assert.ok(name.startsWith(prefix), name);
    return [name.slice(prefix.length), data];
  }));
}

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQsVUCAAEkAIzQr3usAAAAAElFTkSuQmCC", "base64");
const samples = { text: "Exemplo", email: "editor@example.com", url: "https://example.com/", tel: "+351 210 234 567" };

function colorSamples(value) {
  const number = Number.parseInt(value.slice(1), 16);
  return [-1, 1, -256, 256, -65536, 65536]
    .map(delta => number + delta).filter(candidate => candidate >= 0 && candidate <= 0xffffff)
    .map(candidate => "#" + candidate.toString(16).padStart(6, "0"));
}

function verifyResources(slug, files) {
  const root = new URL("https://template.invalid/package/");
  const cssReferences = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi;
  for (const [file, data] of files) {
    if (!/\.(html|css)$/.test(file)) continue;
    const text = data.toString();
    const html = file.endsWith(".html");
    const markup = html ? text.replace(/<(script|style)\b([^>]*)>[\s\S]*?<\/\1>/gi, "<$1$2>") : "";
    const urls = html ? [...markup.matchAll(/<(?:a|link|img|script|source|video|audio)\b[^>]*>/gi)]
      .flatMap(([tag]) => [...tag.matchAll(/\s(?:href|src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)]
        .map(([, double, single]) => double ?? single))
      : [...text.matchAll(cssReferences)].map(([, ...groups]) => groups.find(value => value !== undefined));
    for (const url of urls) {
      if (!url || url.startsWith("#") || /^[a-z][a-z0-9+.-]*:|^\/\//i.test(url)) continue;
      const destination = new URL(url, new URL(file, root));
      const target = decodeURIComponent(destination.pathname.slice(root.pathname.length));
      assert.ok(destination.pathname.startsWith(root.pathname) && files.has(target), `${slug}: ${file} → ${url}`);
    }
  }
}

export function verifyPackage(manifest, files) {
  const { slug } = manifest;
  verifyResources(slug, files);
  if (supportsRecipe(manifest)) {
    const html = files.get(editablePages(manifest)[0]).toString();
    recipeEdit(html, manifest);
    const descriptor = recipeFor(manifest);
    for (const asset of ["blocks-recipes", "estimate"]) {
      assert.ok(files.has(`assets/${asset}.js`) && html.includes(`src="assets/${asset}.js"`), asset);
    }
    const engine = runInNewContext(files.get("assets/blocks-recipes.js").toString() + "\nblocksRecipes");
    assert.equal(engine.version, "1.0.1");
    const recipe = engine.recipes[descriptor.id];
    assert.equal(recipe.valid, true);
    assert.equal(recipe.version, descriptor.version);
    assert.deepEqual(Object.keys(recipe.inputs).sort(), Object.keys(descriptor.fields).sort());
    for (const [key, spec] of Object.entries(descriptor.fields)) {
      assert.equal(recipe.inputs[key].min, spec.min);
      assert.equal(recipe.inputs[key].max, spec.max);
      assert.deepEqual([...recipe.inputs[key].options], spec.options ?? []);
    }
    const example = Object.fromEntries(Object.entries(descriptor.fields).map(([key, spec]) => [key, String(spec.initial)]));
    assert.equal(engine.run(descriptor.id, example).status, "completed");
  }
  for (const page of editablePages(manifest)) assert.ok(files.has(page), `${slug}: ${page}`);
  const defaults = validateConfig(manifest, {});
  assert.deepEqual(defaults.errors, [], slug);
  const layout = defaultLayout(manifest);
  assert.deepEqual(applyCustomization({ manifest, files, values: defaults.values, layout }), files, slug);

  for (const field of manifest.fields) {
    const assets = new Map();
    const input = { ...defaults.values };
    const owner = manifest.fields.find(image => image.altField === field.id);
    if (field.type === "image" || owner) {
      const image = owner ?? field;
      assets.set(image.id, validateImage(image, png));
    }
    if (field.type !== "image") {
      const candidates = field.type === "color" ? colorSamples(field.default) : [samples[field.type]];
      input[field.id] = candidates.find(value => value !== field.default &&
        !validateConfig(manifest, { ...input, [field.id]: value }, assets).errors.length);
      assert.ok(input[field.id], `${slug}: alteração válida para ${field.id}`);
    }
    const config = validateConfig(manifest, input, assets);
    assert.deepEqual(config.errors, [], `${slug}: ${field.id}`);
    const options = { manifest, files, values: config.values, assets, layout };
    const result = applyCustomization(options);
    const baseline = owner ? applyCustomization({ ...options, values: defaults.values }) : files;
    for (const target of field.targets) {
      assert.notDeepEqual(Buffer.from(result.get(target.file)), Buffer.from(baseline.get(target.file)), `${slug}: ${field.id} → ${target.file}`);
    }
    const exported = unpack(createZip(packageCustomization(options)), slug);
    if (assets.size) verifyResources(slug, exported);
    for (const [file, bytes] of result) {
      if (!["README.md", "THIRD-PARTY.md"].includes(file)) assert.deepEqual(exported.get(file), Buffer.from(bytes), file);
    }
    assert.equal(JSON.parse(exported.get("personalizacao.json")).template, slug);
    for (const asset of assets.values()) {
      assert.deepEqual(exported.get(asset.file), png);
      assert.match(exported.get("THIRD-PARTY.md").toString(), /declarou que tem os direitos/);
    }
  }
}

export async function verifyCatalog({ check = true } = {}) {
  const templates = await listTemplateDirectories();
  validateInventory(templates);
  await validateLocalizedInventory(templates, collectTemplateFiles);
  const entries = await readdir(manifestDir);
  const expected = new Map();
  for (const item of catalog) {
    if (item.status !== "supported") continue;
    const template = templates.find(candidate => candidate.slug === item.slug);
    const files = unpack(await buildTemplateZip(template), item.slug);
    const manifest = validateManifest(await generateManifest(item, files), item.slug);
    verifyPackage(manifest, files);
    expected.set(`${item.slug}.json`, JSON.stringify(manifest, null, 2) + "\n");
    if (contentLanguages(item.slug).includes("en")) {
      const english = validateManifest(localizeCustomizerManifest(manifest), item.slug);
      verifyPackage(english, unpack(await buildTemplateZip(template, { language: "en" }), item.slug));
      expected.set(`${item.slug}.en.json`, JSON.stringify(english, null, 2) + "\n");
    }
  }
  const jsonFiles = entries.filter(file => file.endsWith(".json"));
  if (check) {
    assert.deepEqual(jsonFiles.sort(), [...expected.keys()].sort(), "Manifestos publicáveis");
    for (const [file, content] of expected) {
      assert.equal(await readFile(new URL(file, manifestDir), "utf8"), content, file);
    }
  } else {
    for (const file of jsonFiles) if (!expected.has(file)) await unlink(new URL(file, manifestDir));
    for (const [file, content] of expected) await writeFile(new URL(file, manifestDir), content);
  }
  return catalog;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await verifyCatalog({ check: process.argv.includes("--check") });
  for (const batch of [0, 1, 2, 3]) {
    const rows = catalog.filter(item => item.batch === batch);
    const supported = rows.filter(item => item.status === "supported");
    console.log(`Lote ${batch}: ${supported.length}/${rows.length} suportados.`);
    if (supported.length) console.log(`  Suportados: ${supported.map(item => item.slug).join(", ")}`);
    for (const { slug, reason } of rows.filter(item => item.status === "pending")) console.log(`  ${slug} — ${reason}`);
  }
  console.log(`Total: ${catalog.filter(item => item.status === "supported").length}/${catalog.length} suportados.`);
}
