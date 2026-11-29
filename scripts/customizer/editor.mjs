import { applyCustomization, exportConfig, packageCustomization } from "./apply.mjs";
import { readConfig, validateConfig, validateImage } from "./fields.mjs";
import { crc32, encodeZip, parseZip } from "./zip-core.mjs";
import { initProjects } from "./projects-ui.mjs";

const byId = id => document.getElementById(id);
const manifest = JSON.parse(byId("customizer-manifest").textContent);
const form = byId("customizer-form");
const frame = byId("device-frame");
const alert = byId("customizer-errors");
const status = byId("customizer-status");
const rights = byId("image-rights");
const zipButton = byId("export-zip");
const jsonButton = byId("export-json");
const importer = byId("import-json");
const decoder = new TextDecoder();
const root = new URL(`/src/${manifest.slug}/`, location.origin).href;
const fields = manifest.fields.map(field => ({ ...field, input: byId(`field-${field.id}`) }));
const images = fields.filter(field => field.type === "image");
const textFields = fields.filter(field => field.type !== "image");
const assets = new Map();
const imageErrors = new Map();
const pending = new Set();
let originals;
let timer;
let exporting = false;
let silent = false;
let notify = () => {};

function supportsStream(Stream) {
  try {
    new Stream("deflate-raw");
    return true;
  } catch {
    return false;
  }
}

const canInflate = supportsStream(globalThis.DecompressionStream);
const canDeflate = supportsStream(globalThis.CompressionStream);

function updateButtons() {
  jsonButton.disabled = exporting || pending.size > 0;
  zipButton.disabled = jsonButton.disabled || !canInflate;
}

function showErrors(errors, focus = false) {
  for (const { id, input } of fields) {
    const messages = errors.filter(error => error.field === id).map(error => error.message);
    byId(`field-${id}-error`).textContent = messages.join(" ");
    input.setAttribute("aria-invalid", String(messages.length > 0));
  }
  const rightsError = errors.find(error => error.field === "rights");
  byId("image-rights-error").textContent = rightsError?.message ?? "";
  rights.setAttribute("aria-invalid", String(Boolean(rightsError)));
  const summary = errors.length ? "Corrija os campos assinalados para continuar." : "";
  if (alert.textContent !== summary) alert.textContent = summary;
  if (focus && errors.length) {
    const first = fields.find(field => errors.some(error => error.field === field.id));
    (first?.input ?? rights).focus();
  }
}

function currentConfig(requireRights = false) {
  const input = Object.fromEntries(textFields.map(field => [field.id, field.input.value]));
  const { values, errors } = validateConfig(manifest, input, assets);
  for (const [field, message] of imageErrors) errors.push({ field, message });
  if (requireRights && assets.size && !rights.checked) {
    errors.push({ field: "rights", message: "Confirme que tem direitos sobre as imagens carregadas." });
  }
  return { values, errors };
}

function refresh() {
  const { values, errors } = currentConfig();
  showErrors(errors);
  if (errors.length || pending.size || !originals) return;
  const previewSources = new Map([...assets].map(([id, asset]) => [id, asset.preview]));
  const files = applyCustomization({ manifest, files: originals, values, assets, previewSources });
  const css = decoder.decode(files.get("assets/style.css"));
  const html = decoder.decode(files.get("index.html"))
    .replace("<head>", '<head><base href="about:srcdoc">')
    .replace('<link rel="stylesheet" href="assets/style.css">', () => `<style>${css}</style>`)
    .replace('src="assets/main.js"', () => `src="${root}assets/main.js"`)
    .replace('href="../../index.html"', () => `href="${location.origin}/"`);
  if (frame.srcdoc !== html) frame.srcdoc = html;
}

function scheduleRefresh() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try {
      refresh();
    } catch (error) {
      status.textContent = `Não foi possível atualizar a pré-visualização. ${error.message}`;
    }
  }, 300);
}

function updateImages() {
  byId("customizer-rights").hidden = assets.size === 0;
  for (const image of images) {
    if (image.altField) byId(`field-${image.altField}`).required = assets.has(image.id);
  }
  if (!assets.size) rights.checked = false;
  updateButtons();
  scheduleRefresh();
  if (!silent) notify();
}

function clearImage(field) {
  pending.delete(field.id);
  assets.delete(field.id);
  imageErrors.delete(field.id);
  field.input.value = "";
  document.querySelector(`[data-remove="${field.id}"]`).hidden = true;
}

async function loadAsset(field, bytes) {
  const asset = validateImage(field, bytes);
  const preview = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(new Blob([asset.bytes], { type: asset.type }));
  });
  const image = new Image();
  image.src = preview;
  await image.decode().catch(() => { throw new Error("Não foi possível abrir a imagem."); });
  return { ...asset, preview };
}

async function readImage(field) {
  const file = field.input.files[0];
  const previous = assets.has(field.id);
  const alt = field.altField && textFields.find(item => item.id === field.altField);
  const oldAlt = alt?.input.value;
  pending.delete(field.id);
  imageErrors.delete(field.id);
  assets.delete(field.id);
  const remove = document.querySelector(`[data-remove="${field.id}"]`);
  remove.hidden = !file;
  if (!file) {
    updateImages();
    return;
  }
  rights.checked = false;
  pending.add(field.id);
  updateImages();
  try {
    if (file.size > field.maxBytes) throw new Error(`A imagem excede o limite de ${field.maxBytes / 1000} kB.`);
    const asset = await loadAsset(field, new Uint8Array(await file.arrayBuffer()));
    if (field.input.files[0] !== file) return;
    assets.set(field.id, asset);
    if (alt && alt.input.value === oldAlt && (oldAlt === alt.default || previous)) alt.input.value = "";
  } catch (error) {
    if (field.input.files[0] === file) imageErrors.set(field.id, error.message);
  } finally {
    if (field.input.files[0] === file) {
      pending.delete(field.id);
      updateImages();
    }
  }
}

function getState() {
  return {
    values: Object.fromEntries(textFields.map(field => [field.id, field.input.value])),
    assets: new Map([...assets].map(([id, { file, type, bytes }]) => [id, { file, type, bytes }])),
  };
}

// Substitui o estado do editor; os valores em falta voltam ao valor por omissão.
async function setState({ values = {}, assets: next = new Map() }) {
  silent = true;
  try {
    for (const field of images) clearImage(field);
    rights.checked = false;
    for (const field of textFields) field.input.value = Object.hasOwn(values, field.id) ? values[field.id] : field.default;
    const token = {};
    setState.token = token;
    for (const field of images) {
      const asset = next.get(field.id);
      if (!asset) continue;
      pending.add(field.id);
      try {
        assets.set(field.id, await loadAsset(field, asset.bytes));
        document.querySelector(`[data-remove="${field.id}"]`).hidden = false;
      } catch (error) {
        imageErrors.set(field.id, error.message);
      } finally {
        pending.delete(field.id);
      }
      if (setState.token !== token) return;
    }
    updateImages();
    refresh();
  } finally {
    silent = false;
  }
}

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("O ficheiro do template está indisponível.");
  return new Uint8Array(await response.arrayBuffer());
}

async function transform(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

async function loadZip() {
  const prefix = `${manifest.slug}/`;
  const entries = parseZip(await fetchBytes(`/downloads/${manifest.slug}.zip`));
  const files = new Map();
  for (const { name, method, raw, crc, size } of entries) {
    if (!name.startsWith(prefix) || files.has(name.slice(prefix.length))) throw new Error("O ZIP do template é inválido.");
    let bytes;
    if (method === 0) bytes = raw;
    else if (method === 8) bytes = await transform(raw, new DecompressionStream("deflate-raw"));
    else throw new Error("O método de compressão do ZIP é incompatível.");
    if (bytes.length !== size || crc32(bytes) !== crc) throw new Error("O ZIP do template está corrompido.");
    files.set(name.slice(prefix.length), bytes);
  }
  return files;
}

function download(data, type, filename) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportZip(event) {
  event.preventDefault();
  if (zipButton.disabled) return;
  const { values, errors } = currentConfig(true);
  showErrors(errors, true);
  if (errors.length) return;
  const selectedAssets = new Map(assets);
  exporting = true;
  updateButtons();
  status.textContent = "A preparar o ZIP…";
  try {
    const files = await loadZip();
    const entries = packageCustomization({ manifest, files, values, assets: selectedAssets });
    if (canDeflate) {
      for (const entry of entries) entry.deflated = await transform(entry.data, new CompressionStream("deflate-raw"));
    }
    download(encodeZip(entries), "application/zip", `${manifest.slug}-personalizado.zip`);
    status.textContent = "ZIP personalizado pronto.";
  } catch (error) {
    status.textContent = `Não foi possível exportar o ZIP. ${error.message}`;
  } finally {
    exporting = false;
    updateButtons();
  }
}

async function importJson() {
  const file = importer.files[0];
  if (!file) return;
  try {
    if (file.size > 65536) throw new Error("O ficheiro JSON excede 64 KiB.");
    let config;
    try {
      config = JSON.parse(await file.text());
    } catch {
      throw new Error("O ficheiro não contém uma configuração JSON válida.");
    }
    if (importer.files[0] !== file) return;
    const imported = readConfig(manifest, config);
    const { values, errors } = validateConfig(manifest, imported.values);
    if (errors.length) {
      const details = errors.map(({ field, message }) => `${fields.find(item => item.id === field).label}: ${message}`);
      throw new Error(details.join(" "));
    }
    for (const field of textFields) field.input.value = values[field.id];
    for (const field of images) clearImage(field);
    updateImages();
    status.textContent = [
      "Configuração importada.",
      imported.unknown ? "Foram ignoradas chaves desconhecidas." : "",
      imported.images.length ? "Volte a carregar as imagens para as incluir no ZIP." : "",
    ].filter(Boolean).join(" ");
  } catch (error) {
    if (importer.files[0] === file) status.textContent = error.message;
  } finally {
    if (importer.files[0] === file) importer.value = "";
  }
}

for (const field of images) {
  field.input.addEventListener("change", () => readImage(field));
  document.querySelector(`[data-remove="${field.id}"]`).addEventListener("click", () => {
    clearImage(field);
    field.input.focus();
    updateImages();
  });
}
form.addEventListener("input", () => {
  scheduleRefresh();
  notify();
});
form.addEventListener("submit", exportZip);
importer.addEventListener("change", importJson);
jsonButton.addEventListener("click", () => {
  const { values, errors } = currentConfig();
  showErrors(errors, true);
  if (errors.length) return;
  download(exportConfig(manifest, values, assets), "application/json", `${manifest.slug}-personalizacao.json`);
  status.textContent = "Configuração JSON pronta.";
});

initProjects({ manifest, getState, setState, subscribe: callback => { notify = callback; }, download });
updateButtons();
byId("zip-compatibility").hidden = canInflate;
try {
  const paths = new Set(["index.html", "assets/style.css", ...fields.flatMap(field => field.targets.map(target => target.file))]);
  originals = new Map(await Promise.all([...paths].map(async file => [file, await fetchBytes(root + file)])));
  refresh();
} catch (error) {
  status.textContent = `Não foi possível carregar a pré-visualização. ${error.message}`;
}
