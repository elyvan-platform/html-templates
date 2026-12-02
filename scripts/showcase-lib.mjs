import { portalPtPath, portalPublish } from "./portal/content.mjs";
import { templateVariant } from "./localized-content.mjs";
import { supportedSlugs } from "./customizer-catalog.mjs";
import { readFileSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { publicOrigin, siteUrl as defaultSiteUrl } from "./site-config.mjs";
import { DEFAULT_LANG, areaLabel, clientStrings, localPath, normalizeLang, t, templateDescription } from "./showcase/i18n.mjs";
import { licenseProblems } from "./license-audit.mjs";
import { THUMBNAIL_DIR, THUMBNAIL_SIZE, THUMBNAIL_WIDTHS } from "./thumbnail-lib.mjs";

export const rootDir = process.cwd();
export const srcDir = path.join(rootDir, "src");

export async function listTemplateDirectories() {
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  const templates = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }

    const slug = entry.name;
    const indexPath = path.join(srcDir, slug, "index.html");

    try {
      const html = await fs.readFile(indexPath, "utf8");
      templates.push(await extractTemplateMeta(slug, html));
    } catch (error) {
      if (error && error.code === "ENOENT") {
        continue;
      }

      throw error;
    }
  }

  return templates.sort((left, right) => left.name.localeCompare(right.name, "pt"));
}

// Editorial selection is explicit; unlisted templates are never featured.
const licenseManifest = JSON.parse(readFileSync(path.join(rootDir, "distribution", "manifest.json"), "utf8"));
export function downloadLicenseLabel(slug, lang = DEFAULT_LANG) {
  const license = licenseManifest.licenses[licenseManifest.templates[slug]?.codeLicense];
  if (!license) throw new Error(`Licença não definida para ${slug}`);
  return lang === "en" ? license.labelEn ?? license.label : license.label;
}

const featuredSlugs = new Set(['architecture-studio', 'cafe-aurora', 'estrato-startup']);

// Free reuse is only announced for MIT-style licences with documented confirmation (same checks as resolveLicense).
function isReuseApproved(slug) {
  const entry = licenseManifest.templates[slug];
  const license = licenseManifest.licenses[entry?.codeLicense];
  return license?.requiresConfirmation === true && licenseProblems(entry, licenseManifest).length === 0;
}

export async function extractTemplateMeta(slug, html) {
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const descriptionMatch = html.match(
    /<meta\s+name=["']description["']\s+content=["']([\s\S]*?)["']\s*\/?>/i,
  );

  const rawTitle = decodeHtml(titleMatch?.[1] || "");
  const name = cleanTemplateName(rawTitle) || slugToTitle(slug);
  const description = decodeHtml(descriptionMatch?.[1] || "").trim();
  const previewHref = await findPreviewAsset(slug);
  const thumbnail = await findThumbnail(slug);

  return {
    slug,
    featured: featuredSlugs.has(slug),
    reuseApproved: isReuseApproved(slug),
    customizable: supportedSlugs.has(slug),
    name,
    description,
    previewHref,
    thumbnail,
    href: `/src/${slug}/index.html`,
    viewerHref: `/templates/${slug}`,
    downloadHref: `/downloads/${slug}.zip`,
  };
}

// Returns the generated thumbnail set (see capture-thumbnails.mjs) or null when it is missing.
async function findThumbnail(slug) {
  const widest = Math.max(...THUMBNAIL_WIDTHS);
  try {
    await fs.access(path.join(rootDir, THUMBNAIL_DIR, `${slug}-${widest}.jpg`));
    return `/${THUMBNAIL_DIR}/${slug}`;
  } catch (error) {
    if (error && error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

async function findPreviewAsset(slug) {
  const previewNames = [
    "preview.webp",
    "preview.png",
    "preview.jpg",
    "preview.jpeg",
    "preview.svg",
  ];

  for (const fileName of previewNames) {
    const candidate = path.join(srcDir, slug, fileName);

    try {
      const stats = await fs.stat(candidate);

      if (stats.isFile()) {
        return `/src/${slug}/${fileName}`;
      }
    } catch (error) {
      if (error && error.code === "ENOENT") {
        continue;
      }

      throw error;
    }
  }

  return null;
}

function decodeHtml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function cleanTemplateName(title) {
  if (!title) {
    return "";
  }

  const separators = [" | ", " — ", " - ", " – "];

  for (const separator of separators) {
    if (title.includes(separator)) {
      return title.split(separator)[0].trim();
    }
  }

  return title.trim();
}

function slugToTitle(slug) {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const styles = readFileSync(new URL('./showcase/ui.css', import.meta.url), 'utf8');
const clientScript = readFileSync(new URL('./showcase/ui.js', import.meta.url), 'utf8');
const metricsScript = readFileSync(new URL('./showcase/metrics.js', import.meta.url), 'utf8');

// Com medição inativa os helpers devolvem '' e a página fica byte-idêntica à versão sem métricas.
// Só o cliente próprio (endpoint) cria atributos e feedback; o token CF só acrescenta o beacon de visitas.
export const metricAttrs = (metrics, event, slug) =>
  metrics?.enabled && metrics.endpoint ? ` data-metric="${event}" data-metric-slug="${escapeHtml(slug)}"` : '';

// Prepara meta.metrics para uma página: undefined quando a medição está desligada.
export const pageMetrics = (metrics, kind, slug = null) => (metrics?.enabled ? { ...metrics, kind, slug } : undefined);

function feedbackBlock(lang, metrics) {
  if (!metrics?.enabled || !metrics.endpoint || !metrics.feedback) return '';
  const options = [['useful', 'feedbackUseful'], ['not_useful', 'feedbackNotUseful'], ['using', 'feedbackUsing']];
  return `<section class="feedback" data-metrics-feedback-block aria-labelledby="feedback-title"><h2 id="feedback-title">${t(lang, 'feedbackQuestion')}</h2><div class="viewer-nav">${options.map(([value, key]) => `<button type="button" data-metrics-feedback="${value}">${t(lang, key)}</button>`).join('')}</div><p role="status" data-metrics-thanks hidden>${t(lang, 'feedbackThanks')}</p></section>`;
}

function metricsMarkup(lang, metrics) {
  const own = Boolean(metrics.endpoint);
  const config = own ? JSON.stringify({ endpoint: metrics.endpoint, kind: metrics.kind, slug: metrics.slug, lang }).replace(/</g, '\\u003c') : '';
  const notice = own ? `<p class="metrics-notice"><small>${t(lang, 'metricsNotice')} <button type="button" data-metrics-optout>${t(lang, 'metricsOptOut')}</button></small></p>` : '';
  const cf = metrics.cfToken ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='${JSON.stringify({ token: metrics.cfToken })}'></script>` : '';
  const scripts = own ? `<script type="application/json" id="metrics-config">${config}</script><script>${metricsScript}</script>` : '';
  return { notice, scripts: scripts + cf };
}

export function templateArea(template) {
  const value = `${template.slug} ${template.name}`.toLowerCase();
  const groups = [
    ['Cultura e revistas', /margem-revista|music-player/],
    ['Saúde', /saude|saúde|clinica|clínica|farmacia|farmácia/],
    ['Restauração', /cafe|café|pastelaria|casa-da-mesa/],
    ['Beleza', /hair|tesoura/],
    ['Comércio', /mercado|mercearia|atelie-digital/],
    ['Desporto', /training|fitness-dashboard|atlantico|atlântico/],
    ['Educação', /agrupamento|learning-platform/],
    ['Serviços públicos', /junta/],
    ['Hotelaria', /stay|solar-do-sossego/],
    ['Viagens', /travel-explorer/],
    ['Construção e serviços', /^(?:ar-sereno|beiral-caleiros|traco-remodelacoes) /],
    ['Arquitetura', /forma-norte|architecture-studio/],
    ['Branding e design', /agencia-criativa/],
    ['Imobiliário', /limiar-imobiliaria/],
    ['Design e decoração', /maison|albor|lume-configurator/],
    ['Mobilidade', /rota-norte/],
    ['Automóvel', /automotive/],
    ['Finanças', /finance-dashboard|balanço|balanco/],
    ['Emprego e carreiras', /oportuna/],
    ['Meteorologia', /weather-app/],
    ['Gestão de projetos', /project-management|compasso/],
    ['Jogos e entretenimento', /gaming-community/],
    ['Tecnologia', /pulso-conference|saas|orbit|admin-dashboard|crypto-dashboard|nexo-ai|ai-chat-interface|portfolio-developer|cyber|entrelinhas|estrato-startup/],
  ];
  return groups.find(([, pattern]) => pattern.test(value))?.[0] || 'Outras áreas';
}

// Cuts at a word boundary near `max` characters, for meta descriptions.
export function truncateDescription(text, max = 160) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const boundary = cut.lastIndexOf(' ');
  return `${(boundary > max * 0.6 ? cut.slice(0, boundary) : cut).replace(/[\s,;:.—-]+$/, '')}…`;
}

const SITE_NAME = 'template.space';

// Canonical paths (always with trailing slash, the final URL on Cloudflare) for a Portuguese path.
const canonicalPath = (lang, ptPath) => {
  const target = localPath(lang, ptPath);
  return target.endsWith('/') ? target : `${target}/`;
};

// meta: { lang, siteUrl, title, description, ptPath, image?, imageAlt?, robots? }
export function page(meta, body) {
  const lang = normalizeLang(meta.lang);
  const site = meta.siteUrl;
  const canonical = `${site}${canonicalPath(lang, meta.ptPath)}`;
  const urlFor = code => `${site}${canonicalPath(code, meta.ptPath)}`;
  const description = escapeHtml(truncateDescription(meta.description));
  const title = escapeHtml(meta.title);
  const og = (property, content) => `<meta property="${property}" content="${escapeHtml(content)}">`;
  const otherLang = lang === 'en' ? DEFAULT_LANG : 'en';
  const image = meta.image
    ? `${og('og:image', `${site}${meta.image}`)}${og('og:image:width', String(THUMBNAIL_SIZE.width))}${og('og:image:height', String(THUMBNAIL_SIZE.height))}${og('og:image:alt', meta.imageAlt || meta.title)}`
    : '';
  const locales = { 'pt-PT': 'pt_PT', en: 'en_GB' };
  const measure = meta.metrics?.enabled ? metricsMarkup(lang, meta.metrics) : { notice: '', scripts: '' };
  return `<!DOCTYPE html>
<html lang="${t(lang, 'htmlLang')}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title><meta name="description" content="${description}">
<meta name="robots" content="${escapeHtml(meta.robots ?? "noindex")}"><link rel="canonical" href="${escapeHtml(canonical)}">
${meta.alternates === false ? "" : `<link rel="alternate" hreflang="pt-PT" href="${escapeHtml(urlFor('pt-PT'))}"><link rel="alternate" hreflang="en" href="${escapeHtml(urlFor('en'))}"><link rel="alternate" hreflang="x-default" href="${escapeHtml(urlFor('pt-PT'))}">`}
${og('og:type', 'website')}${og('og:site_name', SITE_NAME)}${og('og:title', meta.title)}${og('og:description', truncateDescription(meta.description))}${og('og:url', canonical)}${og('og:locale', locales[lang])}${meta.alternates === false ? '' : og('og:locale:alternate', locales[otherLang])}${image}<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}">
<style>${styles}</style>
<script>try{const t=localStorage.getItem('showcase-theme');document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}</script>
</head><body><a class="skip-link" href="#main">${t(lang, 'skip')}</a><div class="shell">
<header class="topbar"><a class="brand" href="${localPath(lang, '/')}" aria-label="${escapeHtml(t(lang, 'brandAria'))}"><span class="brand-mark" aria-hidden="true">✦</span>template.space</a>
<div class="topbar-controls">${meta.alternates === false ? "" : `<a class="lang-switch" href="${escapeHtml(canonicalPath(otherLang, meta.ptPath))}" hreflang="${t(otherLang, 'htmlLang')}" lang="${t(otherLang, 'htmlLang')}" aria-label="${escapeHtml(t(otherLang, 'langSwitchName'))}">${t(otherLang, 'langSwitchLabel')}</a>`}
<label class="theme-control" for="theme">${t(lang, 'appearance')} <select id="theme"><option value="system" selected>${t(lang, 'system')}</option><option value="light">${t(lang, 'light')}</option><option value="dark">${t(lang, 'dark')}</option></select></label>${meta.includePortal ? `<a class="projects-link" href="${localPath(lang, portalPtPath)}">${t(lang, 'projectsLink')}</a>` : ""}</div></header>
${body}
<footer class="footer"><span>${t(lang, 'footerLeft')}</span><span>${t(lang, 'footerRight')}</span></footer>${measure.notice}</div><script type="application/json" id="ui-strings">${JSON.stringify(clientStrings(lang)).replace(/</g, '\\u003c')}</script><script>${clientScript}</script>${measure.scripts}</body></html>`;
}

export function renderThumbnail(template, index = 0, lang = DEFAULT_LANG) {
  const name = escapeHtml(template.name);
  const fallback = `<span class="thumb-fallback" aria-hidden="true">${name}</span>`;
  if (!template.thumbnail) {
    return `<span class="thumb-frame is-missing">${fallback}</span>`;
  }
  const set = ext => THUMBNAIL_WIDTHS.map(width => `${escapeHtml(template.thumbnail)}-${width}.${ext} ${width}w`).join(', ');
  const sizes = '(max-width: 650px) 100vw, (max-width: 1100px) 50vw, 460px';
  // The first row is above the fold on desktop: load it eagerly and let the browser lazy-load the rest natively.
  const loading = index < 3 ? 'loading="eager"' + (index === 0 ? ' fetchpriority="high"' : '') : 'loading="lazy"';
  return `<span class="thumb-frame">${fallback}<picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}"><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img class="thumbnail" src="${escapeHtml(template.thumbnail)}-${Math.min(...THUMBNAIL_WIDTHS)}.jpg" srcset="${set('jpg')}" sizes="${sizes}" width="${THUMBNAIL_SIZE.width}" height="${THUMBNAIL_SIZE.height}" alt="${t(lang, 'thumbAlt', { name })}" ${loading} decoding="async"></picture></span>`;
}

export function previewStage(lang) {
  return `<div class="devices" role="group" aria-label="${t(lang, 'previewDevice')}">
${[['mobile','Mobile'],['tablet','Tablet'],['desktop','Desktop']].map(([key,label]) => `<button type="button" data-device="${key}" aria-pressed="${key === 'desktop'}">${label}</button>`).join('')}
</div>`;
}
export function stage(lang, href = 'about:blank', name = '', sandbox = 'allow-scripts allow-same-origin allow-forms allow-popups') {
  return `<section class="preview-stage" aria-label="${t(lang, 'simulation')}"><p class="viewport-label" id="viewport-label" aria-live="polite"></p><div class="frame-wrap"><iframe class="device-frame" id="device-frame" src="${escapeHtml(href)}" title="${escapeHtml(t(lang, 'iframeTitle', { name }))}" sandbox="${escapeHtml(sandbox)}"></iframe></div></section>`;
}

// The thumbnail's widest JPG is the Open Graph image: crawlers do not reliably support AVIF/WebP.
const ogImage = template => template?.thumbnail ? `${template.thumbnail}-${Math.max(...THUMBNAIL_WIDTHS)}.jpg` : null;

// The editor only exists in Portuguese: English pages link to it with an explicit hreflang and a note.
function customizeLinkHtml(lang, slug, name, className = '') {
  const variant = templateVariant(slug, lang);
  const note = variant.language === "en" ? t(lang, "customizeEnglishNote") : t(lang, "customizeLinkNote");
  const attrs = lang === DEFAULT_LANG ? '' : ' hreflang="pt-PT"';
  return `<a${className ? ` class="${className}"` : ''} href="${escapeHtml(variant.customizer)}"${attrs}>${t(lang, 'customizeLink')}${note ? ` ${note}` : ''}${name ? `<span class="sr-only"> ${name}</span>` : ''}</a>`;
}

export function renderShowcasePage(templates, { lang = DEFAULT_LANG, siteUrl = defaultSiteUrl(), allowIndexing = false, metrics, includePortal = portalPublish } = {}) {
  lang = normalizeLang(lang);
  const sortLocale = t(lang, 'sortLocale');
  const areas = [...new Set(templates.map(templateArea))].map(pt => [pt, areaLabel(pt, lang)]).sort((a, b) => a[1].localeCompare(b[1], sortLocale));
  const ordered = [...templates].sort((a, b) => a.name.localeCompare(b.name, 'pt') || a.slug.localeCompare(b.slug, 'en'));
  const renderCard = (template, index) => {
    const variant = templateVariant(template.slug, lang);
    const note = lang === "en" && variant.language !== "en" ? `<p class="license-note">${t(lang, "contentNote")}</p>` : "";
    const name = escapeHtml(template.name), href = escapeHtml(variant.href), areaPt = templateArea(template), area = escapeHtml(areaLabel(areaPt, lang));
    const description = templateDescription(template, lang);
    const copy = description.text ? escapeHtml(description.text) : t(lang, 'defaultCopy');
    const copyAttrs = description.fallback ? ' lang="pt-PT"' : '';
    const customizable = template.customizable === true;
    const search = [template.name, areaLabel(areaPt, lang), areaPt, description.text, customizable ? t(lang, 'customizableKeywords') : ''].join(' ');
    const cardLink = escapeHtml(canonicalPath(lang, `/templates/${template.slug}/`));
    const badges = (template.featured === true ? `<span class="featured-badge">${t(lang, 'featured')}</span>` : '')
      + (customizable ? `<span class="customizable-badge">${t(lang, 'customizableBadge')}</span>` : '')
      + (template.reuseApproved === true ? `<span class="customizable-badge">${t(lang, 'reuseBadge')}</span>` : '');
    const customizeAction = customizable ? customizeLinkHtml(lang, template.slug, name) : '';
    const preview = `data-preview data-href="${href}" data-name="${name}"${metricAttrs(metrics, 'demo_open', template.slug)}`;
    return `<article class="template-card" data-area="${area}" data-name="${name}" data-slug="${escapeHtml(template.slug)}"${customizable ? ' data-customizable="true"' : ''} data-search="${escapeHtml(search)}">
<button type="button" class="template-preview" ${preview}>${renderThumbnail(template, index, lang)}<span class="preview-tag">${t(lang, 'explore')}<span class="sr-only"> ${name}</span></span></button>
<div class="template-body">${badges}<p class="template-kicker">${area}</p><h2><a href="${cardLink}">${name}</a></h2><p class="template-copy"${copyAttrs}>${copy}</p>${note}
<div class="selection-actions"><button type="button" data-favorite aria-pressed="false">${t(lang, 'favoriteBtn')}</button><button type="button" data-compare aria-pressed="false">${t(lang, 'compareBtn')}</button></div><div class="card-actions"><a href="${href}" target="_blank" rel="noopener"${metricAttrs(metrics, 'demo_open', template.slug)}>${t(lang, 'openSite')}</a>${customizeAction}<a href="${escapeHtml(variant.download)}" download class="download-action"${metricAttrs(metrics, 'download_click', template.slug)}>${t(lang, 'downloadZip')}<span class="sr-only"> ${name}</span></a><button type="button" class="preview-action" ${preview} aria-label="${escapeHtml(t(lang, 'previewAria', { name: template.name }))}">${t(lang, 'previewBtn')}</button></div></div></article>`;
  };
  const featured = ordered.filter(template => template.featured === true);
  const regular = ordered.filter(template => template.featured !== true);
  const heroTemplate = featured.find(template => template.thumbnail) || ordered.find(template => template.thumbnail);
  const meta = {
    lang, siteUrl, robots: allowIndexing ? "index,follow" : "noindex", ptPath: '/', title: t(lang, 'homeTitle'), description: t(lang, 'homeDescription'),
    image: ogImage(heroTemplate), imageAlt: heroTemplate ? t(lang, 'thumbAlt', { name: heroTemplate.name }) : '',
    metrics: pageMetrics(metrics, 'showcase'), includePortal,
  };
  const customizableCount = templates.filter(template => template.customizable === true).length;
  const approvedCount = templates.filter(template => template.reuseApproved === true).length;
  const heroExtras = templates.length ? `<ul class="hero-points"><li>${t(lang, 'heroPoint1')}</li>${customizableCount ? `<li>${t(lang, 'heroPoint2', { count: customizableCount })}</li>` : ''}<li>${t(lang, 'heroPoint3')}</li></ul>
<div class="hero-ctas"><a class="button primary" href="#catalogue">${t(lang, 'ctaExplore', { count: templates.length })}</a>${customizableCount ? `<a class="button" href="#catalogue" data-customizable-cta>${t(lang, 'ctaCustomize')}</a>` : ''}<a class="button" href="${escapeHtml(localPath(lang, '/guia/publicar/'))}">${t(lang, 'guideLink')}</a></div>
<p class="license-note">${t(lang, 'licenseHero')}${approvedCount ? ` ${t(lang, 'licenseHeroReuse', { count: approvedCount })}` : ''}</p>` : '';
  return page(meta, `<main id="main"><section class="hero"><p class="eyebrow">${t(lang, 'heroEyebrow')}</p><h1>${t(lang, 'heroTitle')}</h1><p class="hero-copy">${t(lang, 'heroCopy')}</p>${heroExtras}<div class="hero-bottom"><span class="collection-label">${t(lang, 'collection', { count: String(templates.length).padStart(2,'0') })}</span><span class="results"><span class="status-dot"></span>${t(lang, 'ready')}</span></div></section>
<section class="catalogue" id="catalogue" aria-label="${t(lang, 'catalogueLabel')}"><div class="selection-bar"><button type="button" id="favorites-view" aria-pressed="false">${t(lang, 'favorites')}</button><button type="button" id="open-comparison">${t(lang, 'compareCount')}</button><button type="button" id="clear-comparison">${t(lang, 'clearComparison')}</button><span id="selection-status" role="status">${t(lang, 'selectStatus')}</span></div><section id="comparison" hidden aria-labelledby="comparison-title"><h2 id="comparison-title" tabindex="-1">${t(lang, 'comparisonTitle')}</h2><p>${t(lang, 'comparisonCopy')}</p><div id="comparison-items" class="comparison-items"></div><button type="button" id="back-catalogue">${t(lang, 'backCatalogue')}</button></section><div id="catalogue-controls"><div class="toolbar"><label class="search" for="search"><span aria-hidden="true">⌕</span><input id="search" type="search" placeholder="${t(lang, 'searchPlaceholder')}" aria-label="${t(lang, 'searchLabel')}"></label><label class="sort-control" for="sort">${t(lang, 'sortBy')} <select id="sort"><option value="az">${t(lang, 'sortAz')}</option><option value="za">${t(lang, 'sortZa')}</option></select></label>${customizableCount ? `<button type="button" id="customizable-filter" aria-pressed="false">${t(lang, 'filterCustomizable')}</button>` : ''}<span class="results" id="result-count" role="status">${clientStrings(lang).count.replace('{count}', templates.length).replace('{total}', templates.length)}</span></div>
<div class="mobile-area-filter"><label for="area-select">${t(lang, 'filterArea')}</label><select id="area-select"><option value="all">${t(lang, 'allAreas')}</option>${areas.map(([, label]) => `<option value="${escapeHtml(label)}">${escapeHtml(label)}</option>`).join('')}</select></div>
<div class="filters" role="group" aria-label="${t(lang, 'filterArea')}"><button type="button" data-filter="all" aria-pressed="true">${t(lang, 'allAreas')}</button>${areas.map(([, label]) => `<button type="button" data-filter="${escapeHtml(label)}" aria-pressed="false">${escapeHtml(label)}</button>`).join('')}</div>
<section id="featured-section" aria-labelledby="featured-title" ${featured.length ? '' : 'hidden'}><h2 id="featured-title" class="section-title">${t(lang, 'featured')}</h2><div class="templates-grid" id="featured-grid">${featured.map(renderCard).join('')}</div></section><section id="catalogue-section" aria-labelledby="catalogue-title" ${regular.length ? '' : 'hidden'}><h2 id="catalogue-title" class="section-title">${t(lang, 'allTemplates')}</h2><div class="templates-grid" id="catalogue-grid">${regular.map((template, index) => renderCard(template, index + featured.length)).join('')}</div></section><div class="empty-state" id="no-results" ${templates.length ? 'hidden' : ''}><h2>${t(lang, 'noResultsTitle')}</h2><p>${t(lang, 'noResultsCopy')}</p><button type="button" id="reset-filters">${t(lang, 'resetFilters')}</button></div></div></section></main>
<dialog class="preview-dialog" id="preview-dialog" aria-labelledby="preview-title"><div class="preview-toolbar"><h2 class="preview-title" id="preview-title">${t(lang, 'preview')}</h2>${previewStage(lang)}<div class="preview-links"><a id="preview-direct" href="#" target="_blank" rel="noopener">${t(lang, 'openSite')}</a><button type="button" id="close-preview" aria-label="${t(lang, 'closeAria')}">${t(lang, 'close')}</button></div></div>${stage(lang)}</dialog>`);
}

export function renderTemplateViewerPage(templates, currentTemplate, { lang = DEFAULT_LANG, siteUrl = defaultSiteUrl(), allowIndexing = false, metrics } = {}) {
  lang = normalizeLang(lang);
  const index = templates.findIndex(template => template.slug === currentTemplate.slug);
  const previous = templates[(index - 1 + templates.length) % templates.length];
  const next = templates[(index + 1) % templates.length];
  const viewerLink = template => lang === 'en' ? `/en${template.viewerHref}` : template.viewerHref;
  const area = areaLabel(templateArea(currentTemplate), lang);
  const description = templateDescription(currentTemplate, lang);
  const meta = {
    lang, siteUrl, robots: allowIndexing ? "index,follow" : "noindex", ptPath: `/templates/${currentTemplate.slug}/`,
    title: t(lang, 'templateTitle', { name: currentTemplate.name, area }),
    description: description.text || t(lang, 'defaultCopy'),
    image: ogImage(currentTemplate), imageAlt: t(lang, 'thumbAlt', { name: currentTemplate.name }),
    metrics: pageMetrics(metrics, 'viewer', currentTemplate.slug),
  };
  const licenseLabel = downloadLicenseLabel(currentTemplate.slug, lang);
  const copy = description.text ? `<p class="template-description"${description.fallback ? ' lang="pt-PT"' : ''}>${escapeHtml(description.text)}</p>` : '';
  const variant = templateVariant(currentTemplate.slug, lang);
  const note = lang === "en" && variant.language !== "en" ? `<p class="license-note">${t(lang, 'contentNote')}</p>` : '';
  return page(meta, `<main id="main" class="viewer-shell"><a href="${localPath(lang, '/')}">${t(lang, 'backToShowcase')}</a><p class="eyebrow">${escapeHtml(area)}</p><h1>${escapeHtml(currentTemplate.name)}</h1>${copy}${note}<nav class="viewer-nav" aria-label="${t(lang, 'viewerNav')}"><a class="button" href="${escapeHtml(viewerLink(previous))}">${t(lang, 'prev')}</a><a class="button" href="${escapeHtml(viewerLink(next))}">${t(lang, 'next')}</a><a class="button" href="${escapeHtml(variant.href)}" target="_blank" rel="noopener"${metricAttrs(metrics, 'demo_open', currentTemplate.slug)}>${t(lang, 'openSite')}</a><a class="button" href="${escapeHtml(variant.download)}" download${metricAttrs(metrics, 'download_click', currentTemplate.slug)}>${t(lang, 'downloadZip')}</a><a class="button" href="${escapeHtml(localPath(lang, '/guia/publicar/'))}?template=${encodeURIComponent(currentTemplate.slug)}">${t(lang, 'guideLink')}</a>${currentTemplate.customizable ? customizeLinkHtml(lang, currentTemplate.slug, '', 'button') : ''}</nav><p class="license-note">${t(lang, 'license', { label: escapeHtml(licenseLabel) })}${currentTemplate.reuseApproved === true ? ` ${t(lang, 'reuseNote')}` : ''}</p><div class="preview-toolbar"><span>${t(lang, 'explorePrompt')}</span>${previewStage(lang)}</div>${stage(lang, variant.href, currentTemplate.name)}${feedbackBlock(lang, metrics)}</main>`);
}

const xmlEscape = value => escapeHtml(value);

export function renderSitemap(templates, { siteUrl = defaultSiteUrl(), includePortal = false } = {}) {
  const entry = ptPath => {
    const links = [['pt-PT', 'pt-PT'], ['en', 'en'], ['x-default', 'pt-PT']]
      .map(([hreflang, lang]) => `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${xmlEscape(siteUrl + canonicalPath(lang, ptPath))}"/>`).join('');
    return ['pt-PT', 'en'].map(lang => `<url><loc>${xmlEscape(siteUrl + canonicalPath(lang, ptPath))}</loc>${links}</url>`).join('\n');
  };
  const paths = ['/', '/guia/publicar/', ...(includePortal && publicOrigin(siteUrl) ? [portalPtPath] : []), ...templates.map(template => `/templates/${template.slug}/`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${paths.map(entry).join('\n')}
</urlset>
`;
}

export function renderRobots({ siteUrl = defaultSiteUrl(), allowIndexing = false } = {}) {
  if (!allowIndexing) return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\nDisallow: /downloads/\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

export function renderNotFoundPage(message, { lang = DEFAULT_LANG } = {}) {
  return `<!DOCTYPE html>
<html lang="${t(lang, 'htmlLang')}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Not Found</title>
  <meta name="robots" content="noindex">
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #111;
      color: #f2ece4;
      font-family: "Segoe UI", sans-serif;
    }

    main {
      padding: 32px;
      border-radius: 20px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      text-align: center;
    }

    a {
      color: #d4a373;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <main>
    <h1>${message}</h1>
    <p><a href="${localPath(lang, '/')}">${t(lang, 'backHome')}</a></p>
  </main>
</body>
</html>`;
}
