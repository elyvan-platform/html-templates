import { readRecipe, recipeEdit } from "./recipe.mjs";
import { recipeFor } from "./recipe-registry.mjs";
import { entryPage, relativeFile, variantFile } from "./paths.mjs";
import { defaultLayout, isDefaultLayout, layoutEdits, locateSections, sectionsOf, variantCss, variantOf } from "./sections.mjs";

const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
const encoder = new TextEncoder();
const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => entities[char]);
}

function locate(text, field, target) {
  if (target.cssVar) {
    if (!target.file.endsWith(".css") || field.type !== "color" || !/^--[\w-]+$/.test(target.cssVar)) {
      throw new Error("Alvo CSS inválido.");
    }
    const root = /:root\s*\{([^}]*)\}/d.exec(text);
    const declarations = root && [...root[1].matchAll(new RegExp(`(?:^|;)\\s*${target.cssVar}\\s*:\\s*([^;]+?)\\s*(?=;|$)`, "gd"))];
    if (declarations?.length === 1) {
      return [declarations[0].indices[1].map(index => index + root.indices[1][0])];
    }
  } else if (target.find) {
    const ranges = [];
    let start = text.indexOf(target.find);
    while (start !== -1) {
      ranges.push([start, start + target.find.length]);
      start = text.indexOf(target.find, start + 1);
    }
    if (ranges.length === (target.count ?? 1)) return ranges;
  }
  throw new Error(`Âncora inválida em ${target.file}: ${target.cssVar ?? target.find}.`);
}

function applyEdits(text, edits, from = 0, to = text.length) {
  let end = from;
  const parts = [];
  for (const edit of edits) {
    if (edit.start < from || edit.end > to) continue;
    parts.push(text.slice(end, edit.start), edit.replacement ?? text.slice(edit.start, edit.end));
    end = edit.end;
  }
  return parts.join("") + text.slice(end, to);
}

function assemble(text, edits, located, layout) {
  const hidden = new Set(layout.hidden);
  const movable = new Map(located.filter(item => !item.section.locked).map(item => [item.section.id, item]));
  const order = layout.order.filter(id => movable.has(id));
  let next = 0;
  const parts = [];
  let position = 0;
  for (const item of located) {
    parts.push(applyEdits(text, edits, position, item.start));
    const source = item.section.locked ? item : movable.get(order[next++]);
    parts.push(hidden.has(source.section.id) ? "" : applyEdits(text, edits, source.start, source.end));
    position = item.end;
  }
  parts.push(applyEdits(text, edits, position, text.length));
  return parts.join("");
}

export function applyCustomization({ manifest, files, values, assets = new Map(), previewSources = new Map(), layout, recipe }) {
  layout ??= defaultLayout(manifest);
  const entry = entryPage(manifest);
  const stylesheet = variantFile(manifest);
  const changes = new Map();
  const altFields = new Map(manifest.fields.filter(field => field.altField).map(field => [field.altField, field.id]));
  for (const field of manifest.fields) {
    const value = values[field.id] ?? field.default;
    const asset = assets.get(field.id);
    const altFor = altFields.get(field.id);
    const changed = field.type === "image" ? Boolean(asset) : value !== field.default && (!altFor || assets.has(altFor));
    for (const target of field.targets) {
      if (!changes.has(target.file)) {
        const original = files.get(target.file);
        if (!original) throw new Error(`Ficheiro em falta: ${target.file}.`);
        changes.set(target.file, { text: decoder.decode(original), edits: [] });
      }
      const { text, edits } = changes.get(target.file);
      const ranges = locate(text, field, target);
      const css = target.file.endsWith(".css");
      const replacement = target.replace ?? "{{value}}";
      if (!target.cssVar && !(target.file.endsWith(".html") || (css && field.type === "image" &&
          replacement.includes("{{src}}") && !/\{\{(?!src\}\})/.test(replacement)))) {
        throw new Error(`Contexto de substituição inválido: ${target.file}.`);
      }
      const tokens = {
        value: escapeHtml(value),
        tel: value.replace(/[^+0-9]/g, ""),
        email: escapeHtml(encodeURIComponent(value).replace(/%40/g, "@")),
        src: asset ? previewSources.get(field.id) ?? relativeFile(target.file, asset.file) : "",
      };
      for (const [start, end] of ranges) {
        edits.push({
          start, end,
          replacement: changed ? replacement.replace(/\{\{(value|tel|email|src)\}\}/g, (_, key) => tokens[key]) : null,
        });
      }
    }
  }
  if (recipe !== undefined) {
    recipe = readRecipe(manifest, { recipe });
    if (!changes.has(entry)) {
      if (!files.has(entry)) throw new Error(`Ficheiro em falta: ${entry}.`);
      changes.set(entry, { text: decoder.decode(files.get(entry)), edits: [] });
    }
    const page = changes.get(entry);
    page.edits.push(recipeEdit(page.text, manifest, recipe));
  }
  let located = [];
  if (sectionsOf(manifest).length) {
    if (!changes.has(entry)) {
      const original = files.get(entry);
      if (!original) throw new Error(`Ficheiro em falta: ${entry}.`);
      changes.set(entry, { text: decoder.decode(original), edits: [] });
    }
    const page = changes.get(entry);
    located = locateSections(page.text, manifest);
    for (const edit of page.edits) {
      for (const { section, start, end } of located) {
        if (edit.start < end && edit.end > start && (edit.start < start || edit.end > end)) {
          throw new Error(`Âncora cruza a secção «${section.label}».`);
        }
      }
    }
    page.edits.push(...layoutEdits(located, layout));
  }
  const result = new Map(files);
  for (const [file, { text, edits }] of changes) {
    edits.sort((a, b) => a.start - b.start || a.end - b.end);
    let end = 0;
    for (const edit of edits) {
      if (edit.start < end) throw new Error(`Âncoras sobrepostas: ${file}.`);
      end = edit.end;
    }
    const reorder = file === entry && located.length && !isDefaultLayout(manifest, layout);
    const extra = file === stylesheet ? variantCss(manifest, layout) : "";
    if (!edits.some(edit => edit.replacement !== null) && !reorder && !extra) continue;
    const output = (reorder ? assemble(text, edits, located, layout) : applyEdits(text, edits)) + extra;
    result.set(file, encoder.encode(output));
  }
  if (located.length) {
    const html = decoder.decode(result.get(entry));
    for (const id of layout.hidden) {
      if (html.includes(`href="#${id}"`)) throw new Error(`Ainda existem ligações para a secção oculta «${id}».`);
    }
  }
  const cssAdded = variantCss(manifest, layout);
  if (cssAdded && !changes.has(stylesheet)) {
    const css = files.get(stylesheet);
    if (!css) throw new Error(`Ficheiro em falta: ${stylesheet}.`);
    result.set(stylesheet, encoder.encode(decoder.decode(css) + cssAdded));
  }
  return result;
}

export function exportConfig(manifest, values, assets, layout, overrides, recipe) {
  if (recipe !== undefined) recipe = readRecipe(manifest, { recipe });
  return JSON.stringify({
    schemaVersion: manifest.schemaVersion,
    template: manifest.slug,
    language: manifest.language ?? "pt-PT",
    values: overrides ? Object.fromEntries(overrides.map(id => [id, values[id]])) : values,
    assets: Object.fromEntries([...assets].map(([id, { file, type, bytes }]) =>
      [id, { file, type, bytes: bytes.length }])),
    ...(recipe === undefined ? {} : { recipe }),
    ...(isDefaultLayout(manifest, layout) ? {} : { layout }),
  }, null, 2) + "\n";
}

function layoutSummary(manifest, layout) {
  if (isDefaultLayout(manifest, layout)) return [];
  const sections = sectionsOf(manifest);
  const label = id => sections.find(section => section.id === id).label;
  const base = defaultLayout(manifest).order;
  return [
    ...(layout.order.some((id, index) => id !== base[index]) ? ["Ordem das secções alterada"] : []),
    ...layout.hidden.map(id => `Secção oculta: ${label(id)}`),
    ...sections.filter(section => variantOf(section, layout))
      .map(section => `Variante de ${section.label}: ${variantOf(section, layout).label}`),
  ];
}

export function packageCustomization({ manifest, files, values, assets, layout, overrides, recipe }) {
  const result = applyCustomization({ manifest, files, values, assets, layout, recipe });
  const changed = manifest.fields.filter(field => {
    if (field.type === "image") return assets.has(field.id);
    const imageField = manifest.fields.find(image => image.altField === field.id);
    return values[field.id] !== field.default && (!imageField || assets.has(imageField.id));
  });
  const layoutChanges = layoutSummary(manifest, layout);
  if (recipe !== undefined) layoutChanges.push(recipeFor(manifest).title);
  const uploads = [...assets.values()];
  const append = (file, section) => {
    const original = result.get(file);
    if (!original) throw new Error(`Ficheiro em falta: ${file}.`);
    result.set(file, encoder.encode(decoder.decode(original) + section));
  };
  append("README.md", "\n\n## Personalização\n\n" +
    (changed.length || layoutChanges.length
      ? [...changed.map(field => field.label), ...layoutChanges].map(line => `- ${line}\n`).join("") : "Configuração original.\n") +
    "\nEste template continua a ser demonstrativo. Confirme os dados antes de o utilizar.\n" +
    (recipeFor(manifest)
      ? "\nA personalização não autoriza a redistribuição do template. Confirme os direitos com o titular antes de publicar ou redistribuir, incluindo no Decision Studio.\n"
      : ""));
  if (uploads.length) {
    append("THIRD-PARTY.md", "\n\n## Conteúdo fornecido por si\n\n" +
      "O utilizador declarou que tem os direitos necessários sobre estas imagens.\n\n" +
      uploads.map(({ file }) => `- \`${file}\`\n`).join(""));
  }
  for (const { file, bytes } of uploads) result.set(file, bytes);
  result.set("personalizacao.json", encoder.encode(exportConfig(manifest, values, assets, layout, overrides, recipe)));
  return [...result].map(([file, data]) => ({ name: `${manifest.slug}/${file}`, data }));
}
