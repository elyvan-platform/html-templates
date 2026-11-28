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

export function applyCustomization({ manifest, files, values, assets = new Map(), previewSources = new Map() }) {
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
        src: asset ? previewSources.get(field.id) ?? (css ? asset.file.slice("assets/".length) : asset.file) : "",
      };
      for (const [start, end] of ranges) {
        edits.push({
          start, end,
          replacement: changed ? replacement.replace(/\{\{(value|tel|email|src)\}\}/g, (_, key) => tokens[key]) : null,
        });
      }
    }
  }
  const result = new Map(files);
  for (const [file, { text, edits }] of changes) {
    edits.sort((a, b) => a.start - b.start);
    let end = 0;
    const parts = [];
    for (const edit of edits) {
      if (edit.start < end) throw new Error(`Âncoras sobrepostas: ${file}.`);
      parts.push(text.slice(end, edit.start), edit.replacement ?? text.slice(edit.start, edit.end));
      end = edit.end;
    }
    if (edits.some(edit => edit.replacement !== null)) {
      result.set(file, encoder.encode(parts.join("") + text.slice(end)));
    }
  }
  return result;
}

export function exportConfig(manifest, values, assets) {
  return JSON.stringify({
    schemaVersion: manifest.schemaVersion,
    template: manifest.slug,
    values,
    assets: Object.fromEntries([...assets].map(([id, { file, type, bytes }]) =>
      [id, { file, type, bytes: bytes.length }])),
  }, null, 2) + "\n";
}

export function packageCustomization({ manifest, files, values, assets }) {
  const result = applyCustomization({ manifest, files, values, assets });
  const changed = manifest.fields.filter(field => {
    if (field.type === "image") return assets.has(field.id);
    const imageField = manifest.fields.find(image => image.altField === field.id);
    return values[field.id] !== field.default && (!imageField || assets.has(imageField.id));
  });
  const uploads = [...assets.values()];
  const append = (file, section) => {
    const original = result.get(file);
    if (!original) throw new Error(`Ficheiro em falta: ${file}.`);
    result.set(file, encoder.encode(decoder.decode(original) + section));
  };
  append("README.md", "\n\n## Personalização\n\n" +
    (changed.length ? changed.map(field => `- ${field.label}\n`).join("") : "Configuração original.\n") +
    "\nEste template continua a ser demonstrativo. Confirme os dados antes de o utilizar.\n");
  if (uploads.length) {
    append("THIRD-PARTY.md", "\n\n## Conteúdo fornecido por si\n\n" +
      "O utilizador declarou que tem os direitos necessários sobre estas imagens.\n\n" +
      uploads.map(({ file }) => `- \`${file}\`\n`).join(""));
  }
  for (const { file, bytes } of uploads) result.set(file, bytes);
  result.set("personalizacao.json", encoder.encode(exportConfig(manifest, values, assets)));
  return [...result].map(([file, data]) => ({ name: `${manifest.slug}/${file}`, data }));
}
