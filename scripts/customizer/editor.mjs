import { createRecipeEditor } from "./recipe-editor.mjs";
import { readRecipe, recipeEdit, supportsRecipe } from "./recipe.mjs";
import { editablePages, entryPage, variantFile } from "./paths.mjs";
import { previewDocument } from "./preview.mjs";
import { applyCustomization, exportConfig, packageCustomization } from "./apply.mjs";
import { readConfig, validateConfig, validateImage } from "./fields.mjs";
import { crc32, encodeZip, parseZip } from "./zip-core.mjs";
import { createHistory } from "./history.mjs";
import { defaultLayout, isDefaultLayout, sectionsOf, validateLayout } from "./sections.mjs";
import { initProjects } from "./projects-ui.mjs";

const byId = id => document.getElementById(id);
const variants = JSON.parse(byId("customizer-variants").textContent);
let variant = variants["pt-PT"];
let manifest = variant.manifest;
const defaultManifest = manifest;
const languagePicker = byId("content-language");
const requestedLanguage = new URLSearchParams(location.search).get("lang") ?? "pt-PT";

function resolveVariant(language = "pt-PT") {
  if (typeof language !== "string" || !Object.hasOwn(variants, language)) {
    throw new Error("O idioma do conteúdo não está disponível neste template.");
  }
  return variants[language];
}
const manifestForLanguage = language => resolveVariant(language).manifest;
const form = byId("customizer-form");
const recipePanel = byId("recipe-editor");
const recipeEditor = createRecipeEditor(recipePanel);
const frame = byId("device-frame");
const alert = byId("customizer-errors");
const status = byId("customizer-status");
const rights = byId("image-rights");
const zipButton = byId("export-zip");
const jsonButton = byId("export-json");
const importer = byId("import-json");
const pagePicker = byId("preview-page");
const pages = editablePages(manifest);
let previewPage = entryPage(manifest);
let previewFragment = "";
let lastValidFiles;
let recipePreviewInvalid = false;
if (pagePicker) pagePicker.value = previewPage;
let root = new URL(variant.root, location.origin).href;
const fields = manifest.fields.map(field => ({ ...field, input: byId(`field-${field.id}`) }));
const images = fields.filter(field => field.type === "image");
const textFields = fields.filter(field => field.type !== "image");
const edited = new Set();
const assets = new Map();
const imageErrors = new Map();
const pending = new Set();
const sections = sectionsOf(manifest);
const history = createHistory();
const list = byId("section-list");
const undoButton = byId("history-undo");
const redoButton = byId("history-redo");
let layout = defaultLayout(manifest);
let originals;
const recipePackages = new Map();
let timer;
let exporting = false;
let variantLoading = false;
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
  if (languagePicker) languagePicker.disabled = exporting || pending.size > 0;
  jsonButton.disabled = exporting || variantLoading || pending.size > 0 || !originals;
  zipButton.disabled = jsonButton.disabled || !canInflate;
}

function showErrors(errors, focus = false) {
  for (const { id, input } of fields) {
    const messages = errors.filter(error => error.field === id).map(error => error.message);
    byId(`field-${id}-error`).textContent = messages.join(" ");
    input.setAttribute("aria-invalid", String(messages.length > 0));
  }
  recipeEditor.showErrors(errors);
  const rightsError = errors.find(error => error.field === "rights");
  byId("image-rights-error").textContent = rightsError?.message ?? "";
  rights.setAttribute("aria-invalid", String(Boolean(rightsError)));
  const summary = errors.length ? "Corrija os campos assinalados para continuar." : "";
  if (alert.textContent !== summary) alert.textContent = summary;
  if (focus && errors.length) {
    const first = fields.find(field => errors.some(error => error.field === field.id));
    (first?.input ?? byId(errors[0].field) ?? rights).focus();
  }
}

function currentConfig(requireRights = false) {
  const input = Object.fromEntries(textFields.map(field => [field.id, field.input.value]));
  const { values, errors } = validateConfig(manifest, input, assets);
  for (const [field, message] of imageErrors) errors.push({ field, message });
  if (requireRights && assets.size && !rights.checked) {
    errors.push({ field: "rights", message: "Confirme que tem direitos sobre as imagens carregadas." });
  }
  const recipe = recipeEditor.config(manifest);
  errors.push(...recipe.errors);
  return { values, errors, recipe: recipe.recipe };
}

function refresh() {
  const { values, errors, recipe } = currentConfig();
  showErrors(errors);
  recipePreviewInvalid = errors.some(({ field }) => field.startsWith("recipe-"));
  if (errors.length || pending.size || !originals) {
    renderPreview();
    return;
  }
  const previewSources = new Map([...assets].map(([id, asset]) => [id, asset.preview]));
  const files = applyCustomization({ manifest, files: originals, values, assets, previewSources, layout, recipe });
  lastValidFiles = files;
  renderPreview();
}

function renderPreview() {
  if (!lastValidFiles) return;
  const html = previewDocument(lastValidFiles, originals, previewPage, root, pages, previewFragment, recipePreviewInvalid);
  if (frame.srcdoc !== html) frame.srcdoc = html;
}

function selectPreview(page, fragment = "") {
  previewPage = page;
  previewFragment = fragment;
  pagePicker.value = page;
  renderPreview();
}

if (pagePicker) {
  pagePicker.addEventListener("change", () => selectPreview(pagePicker.value));
  window.addEventListener("message", event => {
    if (event.source !== frame.contentWindow || event.origin !== "null" || !pages.includes(event.data?.page)) return;
    const fragment = typeof event.data.fragment === "string" && event.data.fragment.startsWith("#") ? event.data.fragment : "";
    selectPreview(event.data.page, fragment);
  });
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
    commit(null);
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
    if (alt && alt.input.value === oldAlt && (oldAlt === alt.default || previous)) {
      alt.input.value = "";
      edited.add(alt.id);
    }
  } catch (error) {
    if (field.input.files[0] === file) imageErrors.set(field.id, error.message);
  } finally {
    if (field.input.files[0] === file) {
      pending.delete(field.id);
      updateImages();
      commit(null);
    }
  }
}

function getState() {
  const recipeDraft = recipeEditor.snapshot();
  const { recipe, errors: recipeErrors } = recipeEditor.config(manifest, recipeDraft);
  return {
    language: variant.language,
    recipe, recipeDraft, recipeErrors,
    values: Object.fromEntries(textFields.filter(field => edited.has(field.id)).map(field => [field.id, field.input.value])),
    assets: new Map([...assets].map(([id, { file, type, bytes }]) => [id, { file, type, bytes }])),
    layout: structuredClone(layout),
  };
}

function updateHistoryButtons() {
  undoButton.disabled = !history.canUndo;
  redoButton.disabled = !history.canRedo;
}

function commit(key) {
  history.push(getState(), { key });
  updateHistoryButtons();
}

// Reflete o layout nos controlos: ordem da lista, caixas, variantes e botões de mover.
function syncSections(moved) {
  if (!list) return;
  const items = new Map([...list.children].map(item => [item.dataset.section, item]));
  for (const id of layout.order) list.append(items.get(id));
  const movable = layout.order.filter(id => !sections.find(section => section.id === id).locked);
  for (const section of sections) {
    const item = items.get(section.id);
    const show = item.querySelector("[data-show]");
    if (show && !section.locked) show.checked = !layout.hidden.includes(section.id);
    const variant = item.querySelector("[data-variant]");
    if (variant) variant.value = layout.variants[section.id] ?? "default";
    const at = movable.indexOf(section.id);
    item.querySelector('[data-move="up"]').disabled = section.locked || at <= 0;
    item.querySelector('[data-move="down"]').disabled = section.locked || at === movable.length - 1;
    item.classList.toggle("is-hidden", layout.hidden.includes(section.id));
  }
  // Um botão desativado perde o foco: passa para o botão oposto da mesma secção.
  if (moved) (moved.disabled ? moved.parentElement.querySelector(`[data-move]:not([data-move="${moved.dataset.move}"])`) : moved).focus();
}

function changeLayout(next, key, message, focus) {
  const parsed = validateLayout(manifest, next);
  layout = parsed.layout;
  syncSections(focus);
  commit(key);
  scheduleRefresh();
  notify();
  if (message) status.textContent = message;
}

function moveSection(id, direction, button) {
  const movable = layout.order.filter(item => !sections.find(section => section.id === item).locked);
  const at = movable.indexOf(id);
  const to = at + direction;
  if (at < 0 || to < 0 || to >= movable.length) return;
  [movable[at], movable[to]] = [movable[to], movable[at]];
  let next = 0;
  const order = layout.order.map(item => sections.find(section => section.id === item).locked ? item : movable[next++]);
  const label = sections.find(section => section.id === id).label;
  changeLayout({ ...layout, order }, null, `«${label}» passou para a posição ${order.indexOf(id) + 1} de ${order.length}.`, button);
}

// Aplica um instantâneo do histórico sem criar nova entrada.
async function restore(snapshot, message) {
  await setState(snapshot);
  updateHistoryButtons();
  notify();
  status.textContent = message;
}

async function undo() {
  const snapshot = history.undo();
  if (snapshot) await restore(snapshot, "Alteração anulada.");
}

async function redo() {
  const snapshot = history.redo();
  if (snapshot) await restore(snapshot, "Alteração refeita.");
}

function resetSections() {
  if (isDefaultLayout(manifest, layout)) return;
  changeLayout(defaultLayout(manifest), null, "Secções repostas.");
}

async function resetAll() {
  const before = getState();
  const isBase = !before.assets.size && isDefaultLayout(manifest, before.layout)
    && !edited.size && !before.recipeDraft;
  if (isBase) return;
  await setState({ language: variant.language });
  commit(null);
  notify();
  status.textContent = "Tudo reposto. Pode anular esta ação.";
}

// Substitui o estado do editor; os valores em falta voltam ao valor por omissão.
async function setState({ values = {}, assets: next = new Map(), layout: nextLayout, language, legacy = false, recipe, recipeDraft }) {
  const nextVariant = resolveVariant(language);
  if (!recipeDraft && recipe !== undefined) recipe = readRecipe(nextVariant.manifest, { recipe });
  if (!await activateVariant(nextVariant)) return false;
  recipeEditor.restore(manifest, recipe, recipeDraft);
  silent = true;
  try {
    for (const field of images) clearImage(field);
    rights.checked = false;
    layout = validateLayout(manifest, nextLayout).layout;
    syncSections();
    edited.clear();
    for (const field of textFields) {
      const hasValue = Object.hasOwn(values, field.id);
      field.input.value = hasValue ? values[field.id] : field.default;
      if (hasValue && (!legacy || values[field.id] !== field.default)) edited.add(field.id);
    }
    const token = {};
    setState.token = token;
    for (const field of images) {
      const asset = next.get(field.id);
      if (!asset) continue;
      pending.add(field.id);
      try {
        const loaded = await loadAsset(field, asset.bytes);
        if (setState.token !== token) return;
        assets.set(field.id, loaded);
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
    return true;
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

async function loadZip(selected) {
  const prefix = `${selected.manifest.slug}/`;
  const entries = parseZip(await fetchBytes(selected.download));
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
  const { values, errors, recipe } = currentConfig(true);
  const exportLayout = structuredClone(layout);
  const overrides = [...edited];
  showErrors(errors, true);
  if (errors.length) return;
  const selectedAssets = new Map(assets);
  const selected = variant;
  const exportManifest = manifest;
  exporting = true;
  updateButtons();
  status.textContent = "A preparar o ZIP…";
  try {
    const files = recipePackages.get(selected) ?? await loadZip(selected);
    const entries = packageCustomization({ manifest: exportManifest, files, values, assets: selectedAssets,
      layout: exportLayout, overrides, recipe });
    if (canDeflate) {
      for (const entry of entries) entry.deflated = await transform(entry.data, new CompressionStream("deflate-raw"));
    }
    download(encodeZip(entries), "application/zip", `${manifest.slug}-personalizado.zip`);
    status.textContent = "ZIP personalizado pronto.";
    // Só o slug sai daqui (ver docs/metricas.md); nunca o JSON exportado nem os valores editados.
    window.dispatchEvent(new CustomEvent("elyvan:metric", { detail: { event: "customizer_download", slug: manifest.slug } }));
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
    const next = resolveVariant(config?.language);
    const imported = readConfig(next.manifest, config);
    const { values, errors } = validateConfig(next.manifest, imported.values);
    if (errors.length) {
      const details = errors.map(({ field, message }) => `${fields.find(item => item.id === field).label}: ${message}`);
      throw new Error(details.join(" "));
    }
    if (importer.files[0] !== file) return;
    const overrides = Object.fromEntries(Object.keys(imported.values).map(id => [id, values[id]]));
    if (!await setState({ values: overrides, layout: imported.layout, recipe: imported.recipe, language: next.language, legacy: config.language === undefined })) return;
    commit(null);
    notify();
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
    commit(null);
  });
}
form.addEventListener("input", event => {
  if (event.target === languagePicker || event.target.closest("#section-list")) return;
  if (recipePanel.contains(event.target)) {
    commit(event.target.type === "checkbox" ? null : event.target.id);
  }
  const field = textFields.find(field => field.input === event.target);
  if (field) {
    edited.add(field.id);
    commit(`field:${field.id}`);
  }
  scheduleRefresh();
  notify();
});
list?.addEventListener("change", ({ target }) => {
  const { show, variant } = target.dataset;
  const section = sections.find(item => item.id === (show ?? variant));
  if (show) {
    const hidden = target.checked ? layout.hidden.filter(id => id !== show) : [...layout.hidden, show];
    changeLayout({ ...layout, hidden }, null, `«${section.label}» ${target.checked ? "visível" : "oculta"}.`);
  } else if (variant) {
    const variants = { ...layout.variants, [variant]: target.value };
    changeLayout({ ...layout, variants }, null, `Variante de «${section.label}» alterada.`);
  }
});
list?.addEventListener("click", ({ target }) => {
  const button = target.closest("[data-move]");
  if (button && !button.disabled) moveSection(button.dataset.for, button.dataset.move === "up" ? -1 : 1, button);
});
undoButton.addEventListener("click", undo);
redoButton.addEventListener("click", redo);
byId("reset-sections").addEventListener("click", resetSections);
byId("reset-all").addEventListener("click", resetAll);
document.addEventListener("keydown", event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "z") return;
  const { target } = event;
  if (target.closest?.('textarea,select,input:not([type="checkbox"]):not([type="file"])')) return;
  event.preventDefault();
  (event.shiftKey ? redo : undo)();
});
form.addEventListener("submit", exportZip);
importer.addEventListener("change", importJson);
jsonButton.addEventListener("click", () => {
  const { values, errors, recipe } = currentConfig();
  showErrors(errors, true);
  if (errors.length) return;
  download(exportConfig(manifest, values, assets, layout, [...edited], recipe), "application/json", `${manifest.slug}-personalizacao.json`);
  status.textContent = "Configuração JSON pronta.";
});

// Abrir um projeto (ou começar um novo) torna esse estado a base do histórico.
async function openState(state) {
  if (!await setState(state)) return false;
  history.reset(getState());
  updateHistoryButtons();
  return true;
}

let requestId = 0;
async function activateVariant(next) {
  if (exporting && next !== variant) throw new Error("Aguarde pela exportação do ZIP.");
  const id = ++requestId;
  if (next === variant && originals) {
    variantLoading = false;
    updateButtons();
    return true;
  }
  const nextRoot = new URL(next.root, location.origin).href;
  const nextManifest = next.manifest;
  const paths = new Set([...editablePages(nextManifest),
    ...nextManifest.fields.flatMap(field => field.targets.map(target => target.file))]);
  if (sections.some(section => section.variants?.length)) paths.add(variantFile(nextManifest));
  variantLoading = true;
  updateButtons();
  let files;
  try {
    if (supportsRecipe(nextManifest) && canInflate) {
      files = recipePackages.get(next) ?? await loadZip(next);
      if (!recipePackages.has(next)) {
        const html = files.get(entryPage(nextManifest));
        if (!html || !files.has("assets/estimate.js") || !files.has("assets/construction-recipe.js")) {
          throw new Error("O ZIP da Recipe está incompleto.");
        }
        recipeEdit(new TextDecoder().decode(html), nextManifest);
        if (id === requestId) recipePackages.set(next, files);
      }
    } else {
      files = new Map(await Promise.all([...paths].map(async file => [file, await fetchBytes(nextRoot + file)])));
    }
  } catch (error) {
    if (id === requestId) throw error;
    return false;
  } finally {
    if (id === requestId) {
      variantLoading = false;
      updateButtons();
    }
  }
  if (id !== requestId) return false;
  for (const field of textFields) {
    const nextDefault = nextManifest.fields.find(candidate => candidate.id === field.id).default;
    if (field.input.value !== field.default) edited.add(field.id);
    if (!edited.has(field.id)) field.input.value = nextDefault;
    field.default = nextDefault;
    field.input.defaultValue = nextDefault;
  }
  recipeEditor.restore(nextManifest, undefined, recipeEditor.snapshot());
  variant = next;
  manifest = nextManifest;
  root = nextRoot;
  originals = files;
  if (languagePicker) languagePicker.value = next.language;
  if (next.language !== (new URLSearchParams(location.search).get("lang") ?? "pt-PT")) {
    window.history.replaceState(null, "", next.customizer);
  }
  return true;
}

syncSections();
byId("zip-compatibility").hidden = canInflate;
try {
  await activateVariant(Object.hasOwn(variants, requestedLanguage) ? variants[requestedLanguage] : variant);
  refresh();
} catch (error) {
  status.textContent = `Não foi possível carregar a pré-visualização. ${error.message}`;
}
history.reset(getState());
updateButtons();

languagePicker?.addEventListener("change", async () => {
  try {
    if (!await activateVariant(resolveVariant(languagePicker.value))) return;
    refresh();
    commit(null);
    notify();
  } catch (error) {
    languagePicker.value = variant.language;
    status.textContent = error.message;
  }
});

initProjects({ manifest: defaultManifest, manifestForLanguage, getState, setState: openState,
  subscribe: callback => { notify = callback; }, download });
