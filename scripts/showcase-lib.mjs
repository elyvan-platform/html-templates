import { readFileSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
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
const downloadLicenseLabel = JSON.parse(
  readFileSync(path.join(rootDir, "distribution", "manifest.json"), "utf8"),
).licenses["todos-os-direitos-reservados"].label;

const featuredSlugs = new Set(['architecture-studio', 'cafe-aurora', 'estrato-startup']);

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

function page(title, body) {
  return `<!DOCTYPE html>
<html lang="pt-PT"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title><meta name="description" content="Descubra templates para a sua área e explore cada detalhe em mobile, tablet e desktop.">
<style>${styles}</style>
<script>try{const t=localStorage.getItem('showcase-theme');document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}</script>
</head><body><a class="skip-link" href="#main">Saltar para o conteúdo</a><div class="shell">
<header class="topbar"><a class="brand" href="/" aria-label="template.space — Montra de templates — início"><span class="brand-mark" aria-hidden="true">✦</span>template.space</a>
<label class="theme-control" for="theme">Aparência <select id="theme"><option value="system" selected>Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label></header>
${body}
<footer class="footer"><span>template.space / Uma ideia. Infinitas possibilidades.</span><span>Explore. Experimente. Imagine.</span></footer></div><script>${clientScript}</script></body></html>`;
}

export function renderThumbnail(template, index = 0) {
  const name = escapeHtml(template.name);
  const fallback = `<span class="thumb-fallback" aria-hidden="true">${name}</span>`;
  if (!template.thumbnail) {
    return `<span class="thumb-frame is-missing">${fallback}</span>`;
  }
  const set = ext => THUMBNAIL_WIDTHS.map(width => `${escapeHtml(template.thumbnail)}-${width}.${ext} ${width}w`).join(', ');
  const sizes = '(max-width: 650px) 100vw, (max-width: 1100px) 50vw, 460px';
  // The first row is above the fold on desktop: load it eagerly and let the browser lazy-load the rest natively.
  const loading = index < 3 ? 'loading="eager"' + (index === 0 ? ' fetchpriority="high"' : '') : 'loading="lazy"';
  return `<span class="thumb-frame">${fallback}<picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}"><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img class="thumbnail" src="${escapeHtml(template.thumbnail)}-${Math.min(...THUMBNAIL_WIDTHS)}.jpg" srcset="${set('jpg')}" sizes="${sizes}" width="${THUMBNAIL_SIZE.width}" height="${THUMBNAIL_SIZE.height}" alt="Pré-visualização da página inicial de ${name}" ${loading} decoding="async"></picture></span>`;
}

function previewStage() {
  return `<div class="devices" role="group" aria-label="Dispositivo de preview">
${[['mobile','Mobile'],['tablet','Tablet'],['desktop','Desktop']].map(([key,label]) => `<button type="button" data-device="${key}" aria-pressed="${key === 'desktop'}">${label}</button>`).join('')}
</div>`;
}
function stage(href = 'about:blank', name = '') {
  return `<section class="preview-stage" aria-label="Simulação do template"><p class="viewport-label" id="viewport-label" aria-live="polite"></p><div class="frame-wrap"><iframe class="device-frame" id="device-frame" src="${escapeHtml(href)}" title="Preview de ${escapeHtml(name)}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe></div></section>`;
}

export function renderShowcasePage(templates) {
  const areas = [...new Set(templates.map(templateArea))].sort((a,b) => a.localeCompare(b,'pt'));
  const ordered = [...templates].sort((a, b) => a.name.localeCompare(b.name, 'pt') || a.slug.localeCompare(b.slug, 'en'));
  const renderCard = (template, index) => {
    const name = escapeHtml(template.name), href = escapeHtml(template.href), area = escapeHtml(templateArea(template));
    const preview = `data-preview data-href="${href}" data-name="${name}"`;
    return `<article class="template-card" data-area="${area}" data-name="${name}" data-slug="${escapeHtml(template.slug)}" data-search="${escapeHtml([template.name, templateArea(template), template.description || ''].join(' '))}">
<button type="button" class="template-preview" ${preview}>${renderThumbnail(template, index)}<span class="preview-tag">Explorar template ↗<span class="sr-only"> ${name}</span></span></button>
<div class="template-body">${template.featured === true ? '<span class="featured-badge">Em destaque</span>' : ''}<p class="template-kicker">${area}</p><h2>${name}</h2><p class="template-copy">${escapeHtml(template.description || 'Explore este template e descubra uma nova possibilidade para o seu projeto.')}</p>
<div class="selection-actions"><button type="button" data-favorite aria-pressed="false">♡ Favorito</button><button type="button" data-compare aria-pressed="false">Comparar</button></div><div class="card-actions"><a href="${href}" target="_blank" rel="noopener">Abrir site ↗</a><a href="${escapeHtml(`/downloads/${template.slug}.zip`)}" download class="download-action">Descarregar ZIP<span class="sr-only"> ${name}</span></a><button type="button" class="preview-action" ${preview} aria-label="Preview → ${name}">Preview →</button></div></div></article>`;
  };
  const featured = ordered.filter(template => template.featured === true);
  const regular = ordered.filter(template => template.featured !== true);
  return page('Montra de Templates', `<main id="main"><section class="hero"><p class="eyebrow">Uma nova perspetiva digital</p><h1>O próximo passo da sua marca começa <span>aqui.</span></h1><p class="hero-copy">Design com personalidade, para cada ideia. Descubra o seu template e experimente-o em qualquer ecrã.</p><div class="hero-bottom"><span class="collection-label">Coleção / ${String(templates.length).padStart(2,'0')} templates</span><span class="results"><span class="status-dot"></span>Prontos para explorar</span></div></section>
<section class="catalogue" aria-label="Coleção de templates"><div class="selection-bar"><button type="button" id="favorites-view" aria-pressed="false">Favoritos</button><button type="button" id="open-comparison">Comparar (0/3)</button><button type="button" id="clear-comparison">Limpar comparação</button><span id="selection-status" role="status">Selecione 2 ou 3 templates para comparar.</span></div><section id="comparison" hidden aria-labelledby="comparison-title"><h2 id="comparison-title" tabindex="-1">Comparação de templates</h2><p>Remova um template e regresse ao catálogo para o substituir. Pode comparar até 3.</p><div id="comparison-items" class="comparison-items"></div><button type="button" id="back-catalogue">Regressar ao catálogo</button></section><div id="catalogue-controls"><div class="toolbar"><label class="search" for="search"><span aria-hidden="true">⌕</span><input id="search" type="search" placeholder="Pesquisar templates…" aria-label="Pesquisar templates"></label><label class="sort-control" for="sort">Ordenar por <select id="sort"><option value="az">Nome (A–Z)</option><option value="za">Nome (Z–A)</option></select></label><span class="results" id="result-count" role="status">${templates.length} de ${templates.length} templates</span></div>
<div class="mobile-area-filter"><label for="area-select">Filtrar por área</label><select id="area-select"><option value="all">Todas as áreas</option>${areas.map(area => `<option value="${escapeHtml(area)}">${escapeHtml(area)}</option>`).join('')}</select></div>
<div class="filters" role="group" aria-label="Filtrar por área"><button type="button" data-filter="all" aria-pressed="true">Todas as áreas</button>${areas.map(area => `<button type="button" data-filter="${escapeHtml(area)}" aria-pressed="false">${escapeHtml(area)}</button>`).join('')}</div>
<section id="featured-section" aria-labelledby="featured-title" ${featured.length ? '' : 'hidden'}><h2 id="featured-title" class="section-title">Em destaque</h2><div class="templates-grid" id="featured-grid">${featured.map(renderCard).join('')}</div></section><section id="catalogue-section" aria-labelledby="catalogue-title" ${regular.length ? '' : 'hidden'}><h2 id="catalogue-title" class="section-title">Todos os templates</h2><div class="templates-grid" id="catalogue-grid">${regular.map((template, index) => renderCard(template, index + featured.length)).join('')}</div></section><div class="empty-state" id="no-results" ${templates.length ? 'hidden' : ''}><h2>Nenhum template encontrado</h2><p>Experimente outra pesquisa ou explore todas as áreas.</p><button type="button" id="reset-filters">Limpar filtros</button></div></div></section></main>
<dialog class="preview-dialog" id="preview-dialog" aria-labelledby="preview-title"><div class="preview-toolbar"><h2 class="preview-title" id="preview-title">Preview</h2>${previewStage()}<div class="preview-links"><a id="preview-direct" href="#" target="_blank" rel="noopener">Abrir site ↗</a><button type="button" id="close-preview" aria-label="Fechar × preview">Fechar ×</button></div></div>${stage()}</dialog>`);
}

export function renderTemplateViewerPage(templates, currentTemplate) {
  const index = templates.findIndex(template => template.slug === currentTemplate.slug);
  const previous = templates[(index - 1 + templates.length) % templates.length];
  const next = templates[(index + 1) % templates.length];
  return page(`${currentTemplate.name} | Preview`, `<main id="main" class="viewer-shell"><a href="/">← Voltar à montra</a><p class="eyebrow">${escapeHtml(templateArea(currentTemplate))}</p><h1>${escapeHtml(currentTemplate.name)}</h1><nav class="viewer-nav" aria-label="Navegação entre templates"><a class="button" href="${escapeHtml(previous.viewerHref)}">← Anterior</a><a class="button" href="${escapeHtml(next.viewerHref)}">Seguinte →</a><a class="button" href="${escapeHtml(currentTemplate.href)}" target="_blank" rel="noopener">Abrir site ↗</a><a class="button" href="${escapeHtml(`/downloads/${currentTemplate.slug}.zip`)}" download>Descarregar ZIP</a></nav><p class="license-note">Licença: ${escapeHtml(downloadLicenseLabel)} — ver LICENSE.txt no ZIP.</p><div class="preview-toolbar"><span>Explore em diferentes ecrãs</span>${previewStage()}</div>${stage(currentTemplate.href,currentTemplate.name)}</main>`);
}

export function renderNotFoundPage(message) {
  return `<!DOCTYPE html>
<html lang="pt-PT">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Not Found</title>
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
    <p><a href="/">Voltar à montra</a></p>
  </main>
</body>
</html>`;
}
