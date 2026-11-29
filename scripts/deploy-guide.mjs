import { contentLanguages, templateVariant } from "./localized-content.mjs";
import { downloadLicenseLabel, escapeHtml, page, pageMetrics } from "./showcase-lib.mjs";
import { siteUrl as defaultSiteUrl } from "./site-config.mjs";
import { DEFAULT_LANG, localPath, normalizeLang, t } from "./showcase/i18n.mjs";
import { compatibilityDate, exampleSlug, formSourceList, guideVersion, hosts, projectNamePattern, text } from "./deploy-guide/content.mjs";

export const guidePtPath = "/guia/publicar/";

const slot = (name, value) => `<span data-slot="${name}">${escapeHtml(value)}</span>`;
const code = html => `<code>${html}</code>`;

// Dados por template para o script do cliente (o HTML renderizado no servidor é a fonte de verdade do exemplo).
function guideData(templates) {
  return Object.fromEntries(templates.map(template => {
    const variants = Object.fromEntries(contentLanguages(template.slug).map(language => {
      const variant = templateVariant(template.slug, language);
      return [language, { download: variant.download, customizer: variant.customizer, license: downloadLicenseLabel(template.slug, language) }];
    }));
    return [template.slug, { name: template.name, customizable: template.customizable === true, reuseApproved: template.reuseApproved === true, variants }];
  }));
}

const styles = `<style>
.guide-form,.guide-section,.guide-host{padding:20px;margin:0 0 20px;background:var(--panel);border:1px solid var(--line);border-radius:12px;min-width:0}
.guide-form label,.guide-form legend{font-weight:700}.guide-form p{margin:0 0 14px}
.guide-form select,.guide-form input[type="text"]{display:block;box-sizing:border-box;max-width:100%;margin:5px 0;padding:8px;background:var(--bg);color:var(--text);border:1px solid var(--muted);border-radius:6px;font:inherit}
.guide-form fieldset{border:1px solid var(--line);border-radius:8px;margin:0 0 14px}.guide-form fieldset label{display:block;font-weight:400;margin:4px 0}
.guide-warn{border-left:4px solid var(--accent);padding-left:12px}.guide-error{font-weight:700}
.guide-section h2,.guide-host h3{margin-top:0}.guide-section li,.guide-host li{margin-bottom:8px;overflow-wrap:anywhere}
.guide-host small,.guide-section small{color:var(--muted)}
code{font-family:ui-monospace,monospace;font-size:.875em;overflow-wrap:anywhere;background:var(--bg);padding:1px 5px;border-radius:4px}
.guide-checklist{list-style:none;padding:0}.guide-checklist label{display:flex;gap:8px;align-items:flex-start}
</style>`;

// Sem JavaScript tudo continua visível. O script só troca texto de slots e mostra/oculta alojamentos.
const clientScript = `(()=>{
const dataEl=document.getElementById('guide-data');if(!dataEl)return;
const data=JSON.parse(dataEl.textContent);const form=document.getElementById('guide-form');
const pattern=new RegExp(form.dataset.pattern);const fallbackLang=form.dataset.lang;
const select=form.elements.namedItem('template'),zipLang=form.elements.namedItem('zip-language'),project=form.elements.namedItem('project-name');
const error=document.getElementById('project-error');let touched=false;
const query=new URLSearchParams(location.search).get('template');
if(query&&Object.hasOwn(data,query))select.value=query;
const set=(name,value)=>document.querySelectorAll('[data-slot="'+name+'"]').forEach(el=>{el.textContent=value});
function update(){
const slug=select.value;if(!Object.hasOwn(data,slug))return;const entry=data[slug];
const langs=Object.keys(entry.variants);
for(const option of zipLang.options)option.disabled=!langs.includes(option.value);
if(!langs.includes(zipLang.value))zipLang.value=langs.includes(fallbackLang)?fallbackLang:langs[0];
zipLang.disabled=langs.length<2;
const variant=entry.variants[zipLang.value];
if(!touched)project.value=slug;
const valid=pattern.test(project.value)&&project.value.length<=63;
project.setAttribute('aria-invalid',String(!valid));error.hidden=valid;
const name=valid?project.value:slug;
set('slug',slug);set('project',name);set('name',entry.name);set('license',variant.license);
document.querySelectorAll('[data-href-slot="zip"]').forEach(a=>{a.href=variant.download});
document.querySelectorAll('[data-href-slot="customizer"]').forEach(a=>{a.href=variant.customizer});
document.querySelectorAll('[data-if="customizable"]').forEach(el=>{el.hidden=!entry.customizable});
document.querySelectorAll('[data-if="reuse"]').forEach(el=>{el.hidden=!entry.reuseApproved});
document.querySelectorAll('[data-if="no-reuse"]').forEach(el=>{el.hidden=entry.reuseApproved});
const host=form.elements.namedItem('host').value;
document.querySelectorAll('[data-host]').forEach(el=>{el.hidden=el.dataset.host!==host});
const chosen=form.querySelector('input[name="host"]:checked');if(chosen)set('host',chosen.dataset.label);
}
form.addEventListener('submit',event=>event.preventDefault());
project.addEventListener('input',()=>{touched=project.value!=='';update()});
form.addEventListener('change',update);
update();
})();`;

export function renderDeployGuidePage(templates, { lang = DEFAULT_LANG, siteUrl = defaultSiteUrl(), allowIndexing = false, metrics } = {}) {
  lang = normalizeLang(lang);
  const c = text[lang];
  const example = templates.find(template => template.slug === exampleSlug) ?? templates[0];
  const slug = example.slug;
  const languages = contentLanguages(slug);
  const zipLanguage = languages.includes(lang) ? lang : DEFAULT_LANG;
  const variant = templateVariant(slug, zipLanguage);
  const reuse = example.reuseApproved === true;
  const tokens = {
    slug: () => code(slot("slug", slug)),
    project: () => code(slot("project", slug)),
    cmdLogin: () => code("npx wrangler@4 login"),
    cmdDeploy: () => code(`npx wrangler@4 deploy --assets=./${slot("slug", slug)} --name=${slot("project", slug)} --compatibility-date=${escapeHtml(compatibilityDate)}`),
    cmdPages: () => code(`npx wrangler@4 pages deploy ./${slot("slug", slug)} --project-name=${slot("project", slug)}`),
  };
  const rich = value => escapeHtml(value).replace(/\{(\w+)\}/g, (match, name) => tokens[name]?.() ?? match);
  const list = (items, tag = "ul", attrs = "") => `<${tag}${attrs}>${items.map(item => `<li>${rich(item)}</li>`).join("")}</${tag}>`;
  const hostIds = Object.keys(hosts);
  const kind = host => host.verification === "official-docs" ? c.kindOfficial : c.kindGeneral;
  const sources = urls => `<ul>${urls.map(url => `<li><a href="${escapeHtml(url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(new URL(url).hostname + new URL(url).pathname)}</a></li>`).join("")}</ul>`;
  const verifiedDates = hostIds.map(id => hosts[id].verifiedAt).sort();
  const hostSection = id => {
    const host = hosts[id];
    return `<section class="guide-host" data-host="${id}" aria-labelledby="host-${id}"><h3 id="host-${id}">${escapeHtml(host.name)}${host.recommended ? ` <small>(${c.recommended})</small>` : ""}</h3>
${list(c.steps[id], "ol")}
<h4>${c.limitsTitle}</h4>${list(host.limits[lang])}
<p><small>${escapeHtml(c.verifiedOn.replace("{date}", host.verifiedAt).replace("{kind}", kind(host)))}</small></p>
<h4>${c.sourcesTitle}</h4>${sources(host.sources)}</section>`;
  };
  const radios = hostIds.map((id, index) => `<label><input type="radio" name="host" value="${id}" data-label="${escapeHtml(hosts[id].name)}"${index === 0 ? " checked" : ""}> ${escapeHtml(hosts[id].name)}${hosts[id].recommended ? ` (${c.recommended})` : ""}</label>`).join("\n");
  const options = [...templates].sort((a, b) => a.name.localeCompare(b.name, "pt")).map(template =>
    `<option value="${escapeHtml(template.slug)}"${template.slug === slug ? " selected" : ""}>${escapeHtml(template.name)}</option>`).join("");
  const data = JSON.stringify(guideData(templates)).replace(/</g, "\\u003c");
  const meta = {
    lang, siteUrl, robots: allowIndexing ? "index,follow" : "noindex", ptPath: guidePtPath,
    title: c.htmlTitle, description: c.description,
    metrics: pageMetrics(metrics, "guide"),
  };
  return page(meta, `<main id="main" class="viewer-shell">${styles}
<a href="${localPath(lang, "/")}">${t(lang, "backToShowcase")}</a>
<h1>${escapeHtml(c.title)}</h1><p>${escapeHtml(c.intro)}</p>
<noscript><p>${escapeHtml(c.noJs)}</p></noscript>
<form id="guide-form" class="guide-form" aria-label="${escapeHtml(c.controls)}" data-pattern="${escapeHtml(projectNamePattern)}" data-lang="${lang}">
<p><label for="guide-template">${c.template}</label><select id="guide-template" name="template">${options}</select></p>
<p><label for="guide-zip-language">${c.zipLang}</label><select id="guide-zip-language" name="zip-language"><option value="pt-PT"${zipLanguage === "pt-PT" ? " selected" : ""}>${c.zipLangPt}</option><option value="en"${zipLanguage === "en" ? " selected" : ""}${languages.includes("en") ? "" : " disabled"}>${c.zipLangEn}</option></select></p>
<fieldset><legend>${c.host}</legend>
${radios}</fieldset>
<p><label for="guide-project">${c.project}</label><input id="guide-project" name="project-name" type="text" maxlength="63" value="${escapeHtml(slug)}" autocomplete="off" spellcheck="false" aria-describedby="project-help project-error" aria-invalid="false"><small id="project-help">${c.projectHelp}</small><br><small id="project-error" class="guide-error" role="alert" hidden>${c.projectError}</small></p>
<p aria-live="polite"><strong>${c.result}:</strong> ${slot("name", example.name)} · ${slot("host", hosts[hostIds[0]].name)} · ${code(slot("project", slug))}</p>
</form>
<section class="guide-section guide-warn" aria-labelledby="guide-license"><h2 id="guide-license">${c.licenseTitle}</h2>
<p>${c.licenseLabel}: <strong>${slot("license", downloadLicenseLabel(slug, zipLanguage))}</strong></p>
<p data-if="no-reuse"${reuse ? " hidden" : ""}>${escapeHtml(c.licenseWarn)}</p><p data-if="reuse"${reuse ? "" : " hidden"}>${escapeHtml(c.licenseReuse)}</p>
<p>${escapeHtml(c.assets)}</p><p>${escapeHtml(c.costs)}</p></section>
<section class="guide-section" aria-labelledby="guide-download"><h2 id="guide-download">${c.sDownload}</h2>
<p>${c.dl} <a data-href-slot="zip" href="${escapeHtml(variant.download)}" download>${c.dlLink}</a></p><p>${escapeHtml(c.dlExtract)}</p>
<p data-if="customizable"${example.customizable ? "" : " hidden"}>${c.customizeLead} <a data-href-slot="customizer" href="${escapeHtml(variant.customizer)}" hreflang="pt-PT">${c.customizeLink}</a>. ${escapeHtml(c.customizeHow)}</p></section>
<section class="guide-section" aria-labelledby="guide-customize"><h2 id="guide-customize">${c.sCustomize}</h2>${list(c.customizeList)}</section>
<section class="guide-section" aria-labelledby="guide-paths"><h2 id="guide-paths">${c.sPaths}</h2>${list(c.pathsList)}</section>
<section aria-labelledby="guide-publish"><h2 id="guide-publish">${c.sPublish}</h2>
${hostIds.map(hostSection).join("\n")}</section>
<section class="guide-section" aria-labelledby="guide-forms"><h2 id="guide-forms">${c.sForms}</h2>${list(c.formsList)}<h3>${c.formsOptions}</h3>${list(c.formsOptList)}<h4>${c.sourcesTitle}</h4>${sources(formSourceList)}</section>
<section class="guide-section" aria-labelledby="guide-verify"><h2 id="guide-verify">${c.sVerify}</h2>
<fieldset><legend>${c.checklistTitle}</legend><ul class="guide-checklist">${c.checklist.map((item, index) => `<li><label><input type="checkbox" id="check-${index + 1}"> ${escapeHtml(item)}</label></li>`).join("")}</ul></fieldset>
<p>${escapeHtml(c.maintain)}</p></section>
<p class="license-note">${escapeHtml(c.footer.replace("{version}", guideVersion).replace("{date}", verifiedDates.at(-1)))}</p>
<script type="application/json" id="guide-data">${data}</script>
<script>${clientScript}</script></main>`);
}
