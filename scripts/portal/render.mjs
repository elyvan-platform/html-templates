import { contentLanguages } from "../localized-content.mjs";
import { escapeHtml, page, pageMetrics } from "../showcase-lib.mjs";
import { siteUrl as defaultSiteUrl } from "../site-config.mjs";
import { DEFAULT_LANG, localPath, normalizeLang } from "../showcase/i18n.mjs";
import { supportedSlugs } from "../customizer-catalog.mjs";
import { integration, portalPtPath, portalPublish, portalVersion, projects, text } from "./content.mjs";

// Estado real do HTML Templates, partilhado por build, servidor e testes.
export function portalStatus(templates) {
  return {
    total: templates.length,
    customizable: templates.filter(template => supportedSlugs.has(template.slug)).length,
    en: templates.filter(template => contentLanguages(template.slug).includes("en")).length,
    reuse: templates.filter(template => template.reuseApproved === true).length,
  };
}

const styles = `<style>
.portal-grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));margin:0 0 24px}
.portal-card,.portal-section{padding:20px;background:var(--panel);border:1px solid var(--line);border-radius:12px;min-width:0}
.portal-section{margin:0 0 20px}.portal-card h3,.portal-section h2{margin-top:0}
.portal-card a,.portal-back{text-decoration:underline}
.portal-badge{display:inline-block;padding:2px 8px;border:1px solid var(--accent);border-radius:999px;font-size:.85em}
.portal-card ul{padding-left:18px}.portal-card li,.portal-section li{margin-bottom:6px;overflow-wrap:anywhere}
.portal-card small,.portal-muted{color:var(--muted)}
.portal-nav ul,.portal-hero ul{display:flex;flex-wrap:wrap;gap:8px 16px;list-style:none;padding:0;margin:0 0 20px}
.portal-cta{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;background:var(--panel);border:2px solid var(--accent);border-radius:8px;font-weight:600;overflow-wrap:anywhere}
.portal-nav a,.portal-card li a{display:inline-block;min-height:24px}
.portal-card a:focus-visible,.portal-nav a:focus-visible,.portal-back:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
</style>`;

export function renderPortalPage({ lang = DEFAULT_LANG, siteUrl = defaultSiteUrl(), allowIndexing = false, status, metrics } = {}) {
  lang = normalizeLang(lang);
  const c = text[lang];
  const e = escapeHtml;
  const link = value => {
    const label = e(c.linkLabels[value.kind]);
    if (!value.href.startsWith("/")) return `<a href="${e(value.href)}" rel="noopener noreferrer">${label}</a>`;
    const localized = value.localize !== false;
    return `<a href="${e(localized ? localPath(lang, value.href) : value.href)}"${value.hreflang ? ` hreflang="${e(value.hreflang)}"` : ""}>${label}</a>`;
  };
  const factText = fact => (fact.computed ? (status ? c.countsFact(status) : null) : fact.text[lang]);
  const cards = projects.map(project => `<article class="portal-card" data-project="${e(project.id)}" aria-labelledby="p-${e(project.id)}">
<h3 id="p-${e(project.id)}">${e(project.name)}</h3><p><span class="portal-badge">${e(c.statusLabels[project.status])}</span></p>
<p>${e(project.summary[lang])}</p>
<ul>${project.facts.map(fact => factText(fact)).filter(Boolean).map(fact => `<li>${e(fact)}</li>`).join("")}</ul>
<p>${e(c.licenseLabel)}: ${e(c.licenses[project.id])}</p>
<p>${link(project.cta).replace("<a ", '<a class="portal-cta" ')}</p>
<ul aria-label="${e(c.moreLinks)}">${project.extra.map(value => `<li>${link(value)}</li>`).join("")}<li>${e(c.linkLabels.source)}: <span class="portal-muted">${e(c.toConfirm)}</span></li></ul></article>`).join("");
  const arch = projects.map(project => `<article class="portal-card" data-arch="${e(project.id)}"><h3>${e(project.name)}</h3>
<p>${e(c.artifact)}: ${e(c.arch[project.id])}</p><p>${e(c.distribution)}: ${e(c.dist[project.id])}</p><p>${e(c.licenseLabel)}: ${e(c.licenses[project.id])}</p></article>`).join("");
  const meta = {
    lang, siteUrl, robots: allowIndexing && portalPublish ? "index,follow" : "noindex", ptPath: portalPtPath,
    title: c.title, description: c.description,
    metrics: pageMetrics(metrics, "portal"),
  };
  return page(meta, `<main id="main" class="viewer-shell">${styles}
<a class="portal-back" href="${e(localPath(lang, "/"))}">${e(c.back)}</a><p class="eyebrow">${e(c.eyebrow)}</p><h1>${e(c.title)}</h1><p>${e(c.intro)}</p>
<div class="portal-hero"><ul><li><a class="portal-cta" href="#projects-h">${e(c.heroCta)}</a></li><li><a class="portal-cta" href="${e(localPath(lang, "/"))}">${e(c.heroCta2)}</a></li></ul></div>
<nav class="portal-nav" aria-label="${e(c.navLabel)}"><ul><li><a href="#projects-h">${e(c.projectsTitle)}</a></li>${status ? `<li><a href="#status-h">${e(c.statusTitle)}</a></li>` : ""}<li><a href="#arch-h">${e(c.archTitle)}</a></li><li><a href="#scenario-h">${e(c.scenarioTitle)}</a></li></ul></nav>
<section class="portal-section" aria-labelledby="projects-h"><h2 id="projects-h">${e(c.projectsTitle)}</h2><div class="portal-grid">${cards}</div></section>
${status ? `<section class="portal-section" aria-labelledby="status-h"><h2 id="status-h">${e(c.statusTitle)}</h2><p data-portal-status>${e(c.statusCount(status))}</p></section>` : ""}
<section class="portal-section" aria-labelledby="arch-h"><h2 id="arch-h">${e(c.archTitle)}</h2><p>${e(c.archIntro)}</p><div class="portal-grid">${arch}</div>
${integration.validated ? "" : `<p class="portal-note" data-integration-note><strong>${e(c.integrationNote)}</strong></p>`}
<p data-integration-local>${e(c.verifiedLocally)}</p></section>
<section class="portal-section" aria-labelledby="scenario-h"><h2 id="scenario-h">${e(c.scenarioTitle)}</h2><p><em>${e(c.scenarioLabel)}</em></p><ol>${c.scenarioSteps.map(step => `<li>${e(step)}</li>`).join("")}</ol></section>
<p class="portal-muted">${e(c.footer(portalVersion))}</p></main>`);
}
