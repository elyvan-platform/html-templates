import { StorageConflict, StorageQuota, StorageUnavailable, openStore } from "./project-store.mjs";
import {
  MAX_PROJECT_FILE, createProject, duplicateProject, inspectProject, normalizeName, parseProjectFile,
  projectFilename, projectState, serializeProject,
} from "./projects.mjs";
import { isDefaultLayout } from "./sections.mjs";

const byId = id => document.getElementById(id);
const AUTOSAVE_MS = 1000;
const QUOTA_MESSAGE = "Sem espaço para guardar o projeto. Apague projetos ou imagens e tente novamente.";

async function makeThumbnail(bytes, type) {
  try {
    const bitmap = await createImageBitmap(new Blob([bytes], { type }));
    const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = globalThis.OffscreenCanvas ? new OffscreenCanvas(width, height) : Object.assign(document.createElement("canvas"), { width, height });
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const toBlob = (mime, quality) => canvas.convertToBlob
      ? canvas.convertToBlob({ type: mime, quality })
      : new Promise(resolve => canvas.toBlob(resolve, mime, quality));
    for (const mime of ["image/webp", "image/jpeg"]) {
      for (const quality of [0.8, 0.5, 0.3]) {
        const blob = await toBlob(mime, quality);
        if (blob && blob.type === mime && blob.size <= 65536) return { type: mime, bytes: new Uint8Array(await blob.arrayBuffer()) };
      }
    }
  } catch { /* sem miniatura */ }
  return undefined;
}

export async function initProjects({ manifest, manifestForLanguage, getState, setState, subscribe, download }) {
  const nameInput = byId("project-name");
  const statusEl = byId("projects-status");
  const savedEl = byId("projects-saved");
  const usageEl = byId("projects-usage");
  const listEl = byId("project-list");
  const conflictEl = byId("project-conflict");
  const importer = byId("project-import");
  const controls = ["project-save", "project-new", "project-clear"].map(byId);
  const colorField = manifest.fields.find(field => field.type === "color");
  const say = message => { statusEl.textContent = message; };
  let store;
  let current = null; // { id, revision, createdAt, thumbnail }
  let dirty = false;
  let timer;
  let saving = Promise.resolve();
  let urls = [];
  let thumbCache = null;

  try {
    store = await openStore();
  } catch (error) {
    say(`${error.message} Os projetos não podem ser guardados; a pré-visualização e as exportações continuam a funcionar.`);
    for (const control of [...controls, nameInput, importer]) control.disabled = true;
    return;
  }

  const markDirty = () => {
    if (!current) return;
    dirty = true;
    savedEl.textContent = "Alterações por guardar";
    clearTimeout(timer);
    timer = setTimeout(() => save({ auto: true }), AUTOSAVE_MS);
  };
  subscribe(markDirty);
  nameInput.addEventListener("input", markDirty);

  function describeError(error) {
    if (error instanceof StorageQuota) return QUOTA_MESSAGE;
    if (error instanceof StorageConflict) return "Este projeto foi alterado noutro separador.";
    return `Não foi possível concluir a operação. ${error.message}`;
  }

  async function updateUsage() {
    const estimate = await store.estimate();
    const mb = bytes => (bytes / 1048576).toFixed(1).replace(".", ",");
    usageEl.textContent = estimate ? `Espaço usado neste browser: ${mb(estimate.usage)} MB de ${mb(estimate.quota)} MB.` : "";
  }

  async function thumbnailFor(assets) {
    const first = manifest.fields.filter(field => field.type === "image").map(field => assets.get(field.id)).find(Boolean);
    if (!first) return undefined;
    if (thumbCache?.bytes === first.bytes) return thumbCache.thumbnail;
    const thumbnail = await makeThumbnail(first.bytes, first.type);
    thumbCache = { bytes: first.bytes, thumbnail };
    return thumbnail;
  }

  function save({ auto = false, asCopy = false } = {}) {
    clearTimeout(timer);
    saving = saving.then(() => doSave({ auto, asCopy }));
    return saving;
  }

  async function doSave({ auto, asCopy }) {
    const { language, values, assets, layout, recipe, recipeErrors } = getState();
    if (recipeErrors?.length) {
      say(recipeErrors.map(({ message }) => message).join(" "));
      return false;
    }
    const bytes = Object.fromEntries([...assets].map(([id, { type, bytes }]) => [id, { type, bytes }]));
    const thumbnail = await thumbnailFor(assets);
    const name = normalizeName(nameInput.value);
    let value;
    let expected = null;
    if (current && !asCopy) {
      value = {
        schemaVersion: 1, id: current.id, template: manifest.slug, name, createdAt: current.createdAt,
        updatedAt: new Date().toISOString(), revision: current.revision + 1, language, values, assets: bytes,
        ...(recipe === undefined ? {} : { recipe }),
        ...(layout && !isDefaultLayout(manifest, layout) ? { layout } : {}),
        ...(thumbnail ? { thumbnail } : {}),
      };
      expected = current.revision;
    } else {
      value = createProject(manifest, { name: asCopy ? normalizeName(`Cópia de ${name}`) : name, language, values, assets: bytes, layout, recipe, thumbnail });
    }
    try {
      await store.put(value, expected);
    } catch (error) {
      say(describeError(error));
      if (error instanceof StorageConflict) conflictEl.hidden = false;
      return false;
    }
    conflictEl.hidden = true;
    current = { id: value.id, revision: value.revision, createdAt: value.createdAt };
    nameInput.value = value.name;
    dirty = false;
    savedEl.textContent = `Guardado às ${new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" })}`;
    if (!auto) say(`Projeto «${value.name}» guardado.`);
    await render();
    return true;
  }

  async function open(id) {
    clearTimeout(timer);
    let stored;
    try {
      stored = await store.get(id);
    } catch (error) {
      say(describeError(error));
      return;
    }
    let localized;
    try {
      localized = manifestForLanguage(stored?.language);
    } catch (error) {
      say(error.message);
      return;
    }
    const info = stored && inspectProject(localized, stored);
    if (!info || info.status !== "ok") {
      say("Este projeto não pode ser aberto.");
      return;
    }
    let state;
    try {
      state = projectState(localized, info.record);
      if (!await setState(state)) return;
    } catch (error) {
      say(`O projeto está danificado. ${error.message}`);
      return;
    }
    let revision = info.record.revision;
    if (info.migrated) {
      try {
        await store.put({ ...info.record, revision: revision + 1 }, revision);
        revision += 1;
      } catch { /* mantém o original; tenta de novo na próxima abertura */ }
    }
    current = { id: info.record.id, revision, createdAt: info.record.createdAt };
    conflictEl.hidden = true;
    nameInput.value = info.record.name;
    const first = manifest.fields.filter(field => field.type === "image").map(field => state.assets.get(field.id)).find(Boolean);
    thumbCache = first && info.record.thumbnail ? { bytes: first.bytes, thumbnail: info.record.thumbnail } : null;
    dirty = false;
    savedEl.textContent = "";
    say(`Projeto «${info.record.name}» aberto. Volte a confirmar os direitos sobre as imagens antes de exportar o ZIP.`);
    nameInput.focus();
  }

  const button = (label, name, action) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.setAttribute("aria-label", `${label} ${name}`);
    element.addEventListener("click", action);
    return element;
  };

  async function render() {
    let records;
    try {
      records = await store.list(manifest.slug);
    } catch (error) {
      say(describeError(error));
      return;
    }
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
    records.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    listEl.replaceChildren(...records.map(stored => {
      const info = inspectProject(manifest, stored);
      const name = typeof stored.name === "string" && stored.name ? stored.name : "Projeto danificado";
      const item = document.createElement("li");
      let visual;
      if (info.status === "ok" && stored.thumbnail?.bytes instanceof Uint8Array) {
        visual = document.createElement("img");
        const url = URL.createObjectURL(new Blob([stored.thumbnail.bytes], { type: stored.thumbnail.type }));
        urls.push(url);
        Object.assign(visual, { src: url, alt: "", width: 48, height: 48 });
      } else {
        visual = document.createElement("span");
        visual.className = "project-swatch";
        const color = colorField?.default;
        if (/^#[0-9a-f]{6}$/i.test(color ?? "")) visual.style.background = color;
      }
      const text = document.createElement("span");
      const note = info.status === "damaged" ? "Projeto danificado"
        : info.status === "future" ? "Criado numa versão mais recente do editor"
          : `Atualizado em ${new Date(stored.updatedAt).toLocaleString("pt-PT")}`;
      text.textContent = `${name} — ${note}`;
      item.append(visual, text);
      if (info.status === "ok") {
        item.append(
          button("Abrir", name, () => open(stored.id)),
          button("Duplicar", name, () => act(async () => {
            await store.put(duplicateProject(manifest, info.record), null);
            say(`Projeto «${name}» duplicado.`);
          })),
        );
      }
      item.append(
        button("Exportar", name, () => {
          try {
            download(serializeProject(manifest, stored), "application/json", projectFilename(manifest, name));
            say(`Projeto «${name}» exportado.`);
          } catch (error) {
            say(describeError(error));
          }
        }),
        button("Apagar", name, () => act(async () => {
          if (!confirm(`Apagar o projeto «${name}»? Esta ação não pode ser anulada.`)) return;
          await store.delete(stored.id);
          if (current?.id === stored.id) current = null;
          say(`Projeto «${name}» apagado.`);
        })),
      );
      return item;
    }));
    updateUsage();
  }

  async function act(work) {
    try {
      await work();
      await render();
    } catch (error) {
      say(describeError(error));
    }
  }

  byId("project-save").addEventListener("click", () => save());
  byId("project-new").addEventListener("click", async () => {
    clearTimeout(timer);
    current = null;
    dirty = false;
    nameInput.value = "";
    savedEl.textContent = "";
    await setState({ language: getState().language });
    say("Novo projeto em branco.");
  });
  byId("project-clear").addEventListener("click", () => act(async () => {
    if (!confirm("Apagar todos os projetos guardados neste browser? Esta ação não pode ser anulada.")) return;
    await store.clearAll();
    current = null;
    say("Todos os projetos foram apagados.");
  }));
  byId("project-conflict-copy").addEventListener("click", () => save({ asCopy: true }));
  byId("project-conflict-reload").addEventListener("click", async () => {
    const id = current?.id;
    if (id && await store.get(id).catch(() => null)) await open(id);
    else {
      current = null;
      conflictEl.hidden = true;
      say("O projeto já não existe. Pode guardá-lo como novo.");
    }
  });
  importer.addEventListener("change", async () => {
    const file = importer.files[0];
    if (!file) return;
    try {
      if (file.size > MAX_PROJECT_FILE) throw new Error("O ficheiro excede 8 MiB.");
      const parsed = parseProjectFile(manifest, await file.text(), manifestForLanguage);
      await store.put(createProject(manifest, parsed), null);
      say(`Projeto «${normalizeName(parsed.name)}» importado.${parsed.unknown ? " Foram ignorados dados desconhecidos." : ""}`);
      await render();
    } catch (error) {
      say(error instanceof StorageQuota ? QUOTA_MESSAGE : error.message);
    } finally {
      importer.value = "";
    }
  });
  addEventListener("pagehide", () => { if (dirty && current) save({ auto: true }); });

  await render();
}
