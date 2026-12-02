import { contentLanguages, defaultContentLanguage, templateVariant } from "./localized-content.mjs";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { manifestDir, supportedSlugs, validateManifest } from "./customizer-catalog.mjs";
import { downloadLicenseLabel, escapeHtml, page, pageMetrics, previewStage, stage } from "./showcase-lib.mjs";
import { siteUrl as defaultSiteUrl } from "./site-config.mjs";
export const customizerModules = ["apply.mjs", "editor.mjs", "fields.mjs", "history.mjs", "paths.mjs", "preview.mjs", "project-store.mjs", "projects-ui.mjs", "projects.mjs", "recipe.mjs", "recipe-parameters.mjs", "recipe-editor.mjs", "recipe-construction.mjs", "recipe-hvac.mjs", "recipe-gutter.mjs", "recipe-registry.mjs", "sections.mjs", "zip-core.mjs"];

export async function loadCustomizerManifest(slug, language = defaultContentLanguage) {
  if (!supportedSlugs.has(slug) || !contentLanguages(slug).includes(language)) return null;
  const manifest = JSON.parse(await readFile(new URL(`${slug}${language === "en" ? ".en" : ""}.json`, manifestDir), "utf8"));
  return validateManifest(manifest, slug);
}

export async function loadCustomizerManifests() {
  return new Map(await Promise.all([...supportedSlugs].map(async slug => [slug, await loadCustomizerManifest(slug)])));
}

function customizerVariants(manifest) {
  const slug = manifest.slug;
  return Object.fromEntries(contentLanguages(slug).map(language => {
    const variant = templateVariant(slug, language);
    const localized = language === defaultContentLanguage ? manifest :
      validateManifest(JSON.parse(readFileSync(new URL(`${slug}.en.json`, manifestDir), "utf8")), slug);
    return [language, { ...variant, manifest: localized }];
  }));
}

function renderField(field) {
  const id = `field-${escapeHtml(field.id)}`;
  const image = field.type === "image";
  const type = ["image", "url", "tel", "email"].includes(field.type)
    ? (image ? "file" : field.type) : "text";
  const help = field.help ?? (image
    ? `PNG, JPEG ou WebP, até ${field.maxBytes / 1000} kB.`
    : field.type === "color" ? "Formato #RRGGBB." : "");
  return `<div class="custom-field">
<label for="${id}">${escapeHtml(field.label)}</label>
<input id="${id}" type="${type}" aria-invalid="false" aria-describedby="${id}-help ${id}-error"${image
    ? ' accept="image/png,image/jpeg,image/webp"'
    : ` value="${escapeHtml(field.default)}"${field.required ? " required" : ""}`}>
${image ? `<button type="button" data-remove="${escapeHtml(field.id)}" hidden>Remover ${escapeHtml(field.label.toLowerCase())}</button>` : ""}
<small id="${id}-help">${escapeHtml(help)}</small><small id="${id}-error" class="custom-error"></small>
</div>`;
}

function renderSections(manifest) {
  const sections = manifest.sections ?? [];
  if (!sections.length) return '<p id="section-panel">Este template tem um layout fixo.</p>';
  const items = sections.map(section => {
    const id = escapeHtml(section.id);
    const label = escapeHtml(section.label);
    const locked = Boolean(section.locked);
    const toggle = section.optional || locked;
    return `<li data-section="${id}"><span class="section-name" id="section-${id}-name">${label}</span>
${toggle ? `<label><input type="checkbox" data-show="${id}" checked${locked ? ` disabled aria-describedby="section-${id}-locked"` : ""}> Mostrar «${label}»</label>` : `<small>Esta secção é sempre apresentada.</small>`}
${locked ? `<small id="section-${id}-locked">Secção fixa: mantém o lugar e não pode ser ocultada.</small>` : ""}
<button type="button" data-move="up" data-for="${id}"${locked ? " disabled" : ""}>Mover «${label}» para cima</button>
<button type="button" data-move="down" data-for="${id}"${locked ? " disabled" : ""}>Mover «${label}» para baixo</button>
${section.variants?.length ? `<label>Variante de «${label}» <select data-variant="${id}"><option value="default">Original</option>${section.variants.map(variant => `<option value="${escapeHtml(variant.id)}">${escapeHtml(variant.label)}</option>`).join("")}</select></label>` : ""}</li>`;
  });
  return `<fieldset class="custom-group" id="section-panel"><legend>Secções</legend>
<p id="section-help">Reordene, oculte ou escolha uma variante de disposição. A navegação acompanha as alterações.</p>
<ol id="section-list" aria-describedby="section-help">${items.join("\n")}</ol></fieldset>`;
}

function renderFields(manifest) {
  if (!manifest.sections?.length) return manifest.fields.map(renderField).join("\n");
  const labels = new Map(manifest.sections.map(section => [section.id, section.label]));
  const groups = [["Tema", manifest.fields.filter(field => field.group === "theme")]];
  for (const [id, label] of labels) groups.push([label, manifest.fields.filter(field => field.group !== "theme" && field.section === id)]);
  groups.push(["Geral", manifest.fields.filter(field => field.group !== "theme" && !labels.has(field.section))]);
  return groups.filter(([, fields]) => fields.length)
    .map(([label, fields]) => `<fieldset class="custom-group"><legend>${escapeHtml(label)}</legend>\n${fields.map(renderField).join("\n")}</fieldset>`)
    .join("\n");
}

export function renderCustomizerPage(template, manifest, { siteUrl = defaultSiteUrl(), metrics } = {}) {
  const variants = customizerVariants(manifest);
  const lang = "pt-PT";
  const name = escapeHtml(manifest.title);
  return page({
    lang, siteUrl, ptPath: `/personalizar/${manifest.slug}/`,
    title: `Personalizar ${manifest.title} | template.space`,
    description: "Edite o template no browser e descarregue a versão personalizada.",
    robots: "noindex", alternates: false,
    metrics: pageMetrics(metrics, "customizer", manifest.slug),
  }, `<main id="main" class="viewer-shell">
<style>
.custom-layout{display:grid;grid-template-columns:minmax(17rem,23rem) minmax(0,1fr);gap:24px;align-items:start;margin:24px 0}
.custom-form{padding:20px;background:var(--panel);border:1px solid var(--line);border-radius:12px;min-width:0}
.custom-field{margin-bottom:14px}.custom-field label,.custom-field small{display:block}
.custom-form input:not([type="checkbox"]),#recipe-editor select{display:block;box-sizing:border-box;width:100%;min-width:0;margin:5px 0;padding:8px;background:var(--bg);color:var(--text);border:1px solid var(--muted);border-radius:6px;font:inherit}
.custom-field small,.custom-form button{font-size:.875rem}.custom-error{font-weight:700}
.custom-group{margin:0 0 16px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;min-width:0}.custom-group legend{padding:0 6px;font-weight:700}
.custom-history{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px}
#section-list{list-style:decimal;padding-left:1.4rem;margin:8px 0}#section-list li{margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--line)}
#section-list li>*{display:block;margin:4px 0}#section-list .section-name{font-weight:700}#section-list select{margin-top:4px;font:inherit}
.custom-actions{display:grid;gap:8px}.custom-actions button:disabled{opacity:.65}
.custom-preview{min-width:0}.custom-preview h2{margin:0;font-size:1.125rem}
@media(min-width:901px){.custom-preview{position:sticky;top:12px}}
@media(max-width:900px){.custom-layout{grid-template-columns:minmax(0,1fr)}}
.custom-projects{padding:20px;margin-top:24px;background:var(--panel);border:1px solid var(--line);border-radius:12px}
.custom-projects h2{margin:0 0 8px;font-size:1.125rem}.custom-projects ul{list-style:none;padding:0;margin:12px 0}
.custom-projects li{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px}
.custom-projects img,.project-swatch{width:48px;height:48px;border-radius:6px;object-fit:cover;background:var(--line)}
.custom-projects input:not([type="file"]){padding:6px;background:var(--bg);color:var(--text);border:1px solid var(--muted);border-radius:6px;font:inherit}
</style>
<a href="${escapeHtml(template.viewerHref)}">Voltar ao template</a><h1>Personalizar ${name}</h1>
<p>Edite os campos para atualizar a pré-visualização. A personalização é feita neste browser.</p>
<noscript><p>Ative o JavaScript para utilizar o editor.</p></noscript>
<section class="custom-projects" aria-labelledby="projects-title"><h2 id="projects-title">Os meus projetos</h2>
<p>Os projetos ficam guardados apenas neste browser. Exporte-os para ter uma cópia de segurança.</p>
<p><label for="project-name">Nome do projeto</label> <input id="project-name" type="text" maxlength="80" autocomplete="off">
<button type="button" id="project-save">Guardar projeto</button> <button type="button" id="project-new">Novo projeto</button></p>
<p><label for="project-import">Importar projeto (.json)</label> <input id="project-import" type="file" accept=".json,application/json"></p>
<p id="projects-saved"></p>
<div id="project-conflict" hidden><button type="button" id="project-conflict-copy">Guardar como cópia</button> <button type="button" id="project-conflict-reload">Recarregar projeto</button></div>
<ul id="project-list" aria-label="Projetos guardados"></ul>
<p id="projects-usage"></p>
<button type="button" id="project-clear">Apagar todos os projetos deste browser</button>
<p id="projects-status" role="status"></p></section>
<div class="custom-layout">
<form id="customizer-form" class="custom-form" novalidate aria-label="Campos do template">
${variants?.en ? `<p><label for="content-language">Idioma do conteúdo</label>
<select id="content-language"><option value="pt-PT">Português (Portugal)</option><option value="en">English</option></select></p>` : ""}
<div class="custom-history" role="group" aria-label="Histórico de alterações">
<button type="button" id="history-undo" disabled>Anular</button> <button type="button" id="history-redo" disabled>Refazer</button>
<button type="button" id="reset-sections"${manifest.sections?.length ? "" : " hidden"}>Repor secções</button> <button type="button" id="reset-all">Repor tudo</button></div>
${renderSections(manifest)}
${renderFields(manifest)}
<fieldset class="custom-group" id="recipe-editor" hidden></fieldset>
<p id="customizer-rights" hidden><label><input type="checkbox" id="image-rights" aria-describedby="image-rights-error"> Tenho direitos sobre as imagens carregadas</label><small id="image-rights-error" class="custom-error"></small></p>
<p class="license-note">Licença do template · ${escapeHtml(downloadLicenseLabel(template.slug))}</p>
<div id="customizer-errors" role="alert"></div>
<p id="zip-compatibility" hidden>Este browser permite pré-visualizar e exportar JSON. A exportação ZIP requer suporte para descompactar ficheiros neste browser.</p>
<div class="custom-actions"><button type="submit" id="export-zip" disabled>Descarregar ZIP personalizado</button>
<button type="button" id="export-json" disabled>Exportar configuração (.json)</button>
<div><label for="import-json">Importar configuração (.json)</label><input id="import-json" type="file" accept=".json,application/json"></div></div>
<p id="customizer-status" role="status"></p></form>
<section class="custom-preview" aria-labelledby="customizer-preview-title"><div class="preview-toolbar"><h2 id="customizer-preview-title">Pré-visualização</h2>${previewStage(lang)}</div>
${manifest.pages?.length > 1 ? `<label for="preview-page">Página da pré-visualização</label>
<select id="preview-page">${manifest.pages.map(file => `<option>${escapeHtml(file)}</option>`).join("")}</select>` : ""}
${stage(lang, "about:blank", manifest.title, "allow-scripts")}</section></div>
<script type="application/json" id="customizer-manifest">${JSON.stringify(manifest).replace(/</g, "\\u003c")}</script>
<script type="application/json" id="customizer-variants">${JSON.stringify(variants).replace(/</g, "\\u003c")}</script>
<script type="module" src="/customizer/editor.mjs"></script></main>`);
}
