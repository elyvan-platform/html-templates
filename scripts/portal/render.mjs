import { contentLanguages } from "../localized-content.mjs";
import { escapeHtml, page, pageMetrics } from "../showcase-lib.mjs";
import { siteUrl as defaultSiteUrl } from "../site-config.mjs";
import { DEFAULT_LANG, localPath, normalizeLang } from "../showcase/i18n.mjs";
import { integration, portalPtPath, portalPublish, portalVersion, projects, text } from "./content.mjs";

// Estado real do HTML Templates, partilhado por build, servidor e testes.
export function portalStatus(templates) {
  return {
    total: templates.length,
    en: templates.filter(template => contentLanguages(template.slug).includes("en")).length,
    reuse: templates.filter(template => template.reuseApproved === true).length,
  };
}

const styles = `<style>
.portal-grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));margin:0 0 24px}
.portal-card,.portal-section{padding:20px;background:var(--panel);border:1px solid var(--line);border-radius:12px;min-width:0}
.portal-section{margin:0 0 20px}.portal-card h3,.portal-section h2{margin-top:0}
.portal-badge{display:inline-block;padding:2px 8px;border:1px solid var(--accent);border-radius:999px;font-size:.85em}
.portal-card ul{padding-left:18px}.portal-card li,.portal-section li{margin-bottom:6px;overflow-wrap:anywhere}
.portal-card small,.portal-muted{color:var(--muted)}
</style>`;

export function renderPortalPage({ lang = DEFAULT_LANG, siteUrl = defaultSiteUrl(), allowIndexing = false, status, metrics } = {}) {
  lang = normalizeLang(lang);
  const c = text[lang];
  const e = escapeHtml;
  const link = (kind, value) => {
    const label = c.linkLabels[kind];
    if (!value) return `<li>${e(label)}: <span class="portal-muted">${e(c.toConfirm)}</span></li>`;
    const internal = value.href.startsWith("/");
    return internal
      ? `<li><a href="${e(localPath(lang, value.href))}">${e(label)}</a></li>`
      : `<li><a href="${e(value.href)}" target="_blank" rel="noopener noreferrer">${e(label)}</a></li>`;
  };
  const license = project => project.id === "html-templates" && project.license.verified
    ? `${c.htmlTemplatesLicense}${status ? ` ${status.reuse === 0 ? c.reuseNone : c.statusCount({ ...status })}` : ""}`
    : project.license.verified ? "" : c.licenseTbc;
  const cards = projects.map(project => `<article class="portal-card" data-project="${e(project.id)}" aria-labelledby="p-${e(project.id)}">
<h3 id="p-${e(project.id)}">${e(project.name)}</h3><p><span class="portal-badge">${e(c.statusLabels[project.status])}</span></p>
<p>${e(project.summary[lang])}</p><p><small>${e(project.role[lang])} ${e(project.statusNote[lang])}</small></p>
<p>${e(c.licenseLabel)}: ${e(license(project))}</p>
<ul>${Object.keys(c.linkLabels).map(kind => link(kind, project.links[kind])).join("")}</ul></article>`).join("");
  const arch = projects.map(project => `<article class="portal-card" data-arch="${e(project.id)}"><h3>${e(project.name)}</h3>
<p>${e(c.artifact)}: ${e(c.arch[project.id])}</p><p>${e(c.distribution)}: ${e(c.dist[project.id])}</p><p>${e(c.licenseLabel)}: ${e(license(project) || c.licenseTbc)}</p></article>`).join("");
  const dates = projects.map(project => project.verifiedAt).filter(Boolean).sort();
  const meta = {
    lang, siteUrl, robots: allowIndexing && portalPublish ? "index,follow" : "noindex", ptPath: portalPtPath,
    title: c.title, description: c.description,
    metrics: pageMetrics(metrics, "portal"),
  };
  return page(meta, `<main id="main" class="viewer-shell">${styles}
<a href="${e(localPath(lang, "/"))}">${e(c.back)}</a><p class="eyebrow">${e(c.eyebrow)}</p><h1>${e(c.title)}</h1><p>${e(c.intro)}</p>
<section class="portal-section" aria-labelledby="projects-h"><h2 id="projects-h">${e(c.projectsTitle)}</h2><div class="portal-grid">${cards}</div></section>
${status ? `<section class="portal-section" aria-labelledby="status-h"><h2 id="status-h">${e(c.statusTitle)}</h2><p data-portal-status>${e(c.statusCount(status))}</p></section>` : ""}
<section class="portal-section" aria-labelledby="arch-h"><h2 id="arch-h">${e(c.archTitle)}</h2><p>${e(c.archIntro)}</p><div class="portal-grid">${arch}</div>
${integration.validated ? "" : `<p class="portal-note" data-integration-note><strong>${e(c.integrationNote)}</strong></p>`}</section>
<section class="portal-section" aria-labelledby="scenario-h"><h2 id="scenario-h">${e(c.scenarioTitle)}</h2><p><em>${e(c.scenarioLabel)}</em></p><ol>${c.scenarioSteps.map(step => `<li>${e(step)}</li>`).join("")}</ol></section>
<p class="portal-muted">${e(c.footer({ version: portalVersion, date: dates.at(-1) }))}</p></main>`);
}
