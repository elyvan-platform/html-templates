import { templateVariant } from "./localized-content.mjs";
import { DEFAULT_SITE_URL, resolveSiteConfig } from "./site-config.mjs";

const args = process.argv.slice(2);
const skipHealth = args.includes("--skip-health");
const cloudflare = args.includes("--cloudflare");
const base = args.find((a) => !a.startsWith("--"))?.replace(/\/+$/, "");

const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const mode = option("mode");
const canonical = option("canonical");
const allowIndexing = mode === "public";

if (!base || !["public", "preview"].includes(mode) || !canonical) {
  console.error("Uso: node scripts/smoke-deploy.mjs <baseUrl> --mode=public|preview --canonical=<origem> [--skip-health] [--cloudflare] [--alias=<origem>]");
  process.exit(2);
}
const seo = resolveSiteConfig({ origin: canonical });
if (canonical !== seo.siteUrl || (allowIndexing && (canonical === DEFAULT_SITE_URL || new URL(base).origin !== canonical))) {
  throw new Error("Origem canónica inválida para o modo esperado.");
}

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
};

// fetch segue redirects: no Cloudflare Workers há 307 para o URL com barra final.
async function get(pathname, { binary = false } = {}) {
  const response = await fetch(base + pathname, { signal: AbortSignal.timeout(15_000) });
  check(new URL(response.url).origin === new URL(base).origin, `${pathname} redireciona para outra origem`);
  const body = binary ? new Uint8Array(await response.arrayBuffer()) : await response.text();
  return { response, body, type: response.headers.get("content-type") || "" };
}

const metaRobots = (page) => page.body.match(/<meta name="robots" content="([^"]+)"/)?.[1] || "";
const noindex = (value) => /\b(?:noindex|none)\b/i.test(value || "");
const headerNoindex = (page) => noindex(page.response.headers.get("x-robots-tag"));

function checkCatalogue(page, route, pt) {
  check(page.response.status === 200 && page.type.includes("text/html"), `${route} não responde 200 HTML`);
  check(new URL(page.response.url).pathname === route, `${route} tem URL final incorreto`);
  check(page.body.includes(`rel="canonical" href="${canonical + route}"`), `${route} tem canonical incorreto`);
  check(page.body.includes(`property="og:url" content="${canonical + route}"`), `${route} tem og:url incorreto`);
  for (const [lang, alternate] of [["pt-PT", pt], ["en", "/en" + pt], ["x-default", pt]]) {
    check(page.body.includes(`rel="alternate" hreflang="${lang}" href="${canonical + alternate}"`), `${route} tem hreflang ${lang} incorreto`);
  }
  check(allowIndexing ? metaRobots(page) === "index,follow" : noindex(metaRobots(page)), `${route} tem meta robots incorreta`);
  if (allowIndexing || cloudflare) {
    check(headerNoindex(page) === !allowIndexing, `${route} tem X-Robots-Tag incorreto`);
  }
}

async function checkDemo(route) {
  const page = await get(route);
  check(page.response.status === 200 && page.type.includes("text/html"), `${route} não responde 200 HTML`);
  const canonicalPath = route.endsWith("/index.html") ? route.slice(0, -"index.html".length) : route.slice(0, -".html".length);
  check([route, canonicalPath].includes(new URL(page.response.url).pathname), `${route} tem URL final incorreto`);
  check(headerNoindex(page), `${route} sem X-Robots-Tag noindex`);
}


const home = await get("/");
check(home.response.status === 200, "/ não responde 200");
check(home.type.includes("text/html"), "/ não é text/html");
check(home.body.includes('data-href="/src/'), "/ sem data-href=/src/");
check(home.body.includes("preview-dialog"), "/ sem #preview-dialog");
check(!/deny/i.test(home.response.headers.get("x-frame-options") || ""), "X-Frame-Options: DENY");

if (home.response.headers.get("x-content-type-options") !== "nosniff") {
  console.warn("Aviso: X-Content-Type-Options: nosniff em falta em /");
}

if (cloudflare) {
  for (const p of ["/_headers", "/_redirects"]) {
    const res = await get(p);
    check(!(res.response.status === 200 && /X-Content-Type-Options|\/health\.json/.test(res.body)), `${p} está a ser servido publicamente`);
  }
}

if (!skipHealth) {
  const health = await get("/health").catch(() => null);
  let ok = false;
  try { ok = JSON.parse(health.body).ok === true; } catch {}
  check(health?.response.status === 200 && ok, "/health inválido");
}

const allSlugs = [...new Set([...home.body.matchAll(/data-slug="([^"]+)"/g)].map((m) => m[1]))];
const slugs = allSlugs.slice(0, 3);
check(slugs.length > 0, "nenhum data-slug na montra");

const imageTypes = { jpg: "image/jpeg", webp: "image/webp", avif: "image/avif" };
for (const slug of slugs) {
  for (const p of [`/templates/${slug}`, `/templates/${slug}/`]) {
    const page = await get(p);
    check(page.response.status === 200, `${p} não responde 200`);
    if (p.endsWith("/")) checkCatalogue(page, p, `/templates/${slug}/`);
    check(page.body.includes(`src="/src/${slug}/index.html"`), `${p} sem iframe do template`);
  }
  await checkDemo(`/src/${slug}/index.html`);
  for (const [ext, type] of Object.entries(imageTypes)) {
    const match = home.body.match(new RegExp(`/src/_thumbnails/${slug}[^"'\\s,]*\\.${ext}`));
    if (match) {
      const img = await get(match[0]);
      check(img.response.status === 200 && img.type.includes(type), `${match[0]} inválido`);
    }
  }
}


checkCatalogue(home, "/", "/");
const en = await get("/en/");
checkCatalogue(en, "/en/", "/");
check(/<html lang="en"/.test(en.body), "/en/ sem lang=en");
const portalPath = "/projetos/";
for (const [prefix, lang, title, showcase] of [
  ["", "pt-PT", "Elyvan Labs — Projetos", home],
  ["/en", "en", "Elyvan Labs — Projects", en],
]) {
  const route = prefix + portalPath;
  check(showcase.body.includes(`href="${route}"`), `montra ${lang} sem ligação para ${route}`);
  const page = await get(route);
  checkCatalogue(page, route, portalPath);
  check(page.body.includes(`<html lang="${lang}">`) && page.body.includes(`<h1>${title}</h1>`), `${route} tem idioma ou título incorreto`);
  for (const project of ["blocks", "decision-studio", "html-templates"]) {
    check(page.body.includes(`data-project="${project}"`) && page.body.includes(`href="https://${project}.elyvan-platform.workers.dev/"`), `${route} sem cartão ou destino de ${project}`);
  }
  check(page.body.includes('href="/personalizar/traco-remodelacoes/"') && page.body.includes('href="https://blocks.elyvan-platform.workers.dev/recipes"'), `${route} sem ligações do personalizador ou das Recipes`);
}
const robots = await get("/robots.txt");
check(robots.response.status === 200, "/robots.txt não responde 200");
const directives = robots.body.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
check(directives.join("\n") === (allowIndexing
  ? `User-agent: *\nAllow: /\nDisallow: /downloads/\nSitemap: ${canonical}/sitemap.xml`
  : "User-agent: *\nDisallow: /"), "robots.txt tem diretivas incorretas");

const sitemap = await get("/sitemap.xml");
check(sitemap.response.status === 200, "/sitemap.xml não responde 200");
const expectedRoutes = ["/", "/guia/publicar/", ...(canonical === DEFAULT_SITE_URL ? [] : [portalPath]), ...allSlugs.map((slug) => `/templates/${slug}/`)];
const expectedLocs = expectedRoutes.flatMap((route) => [canonical + route, canonical + "/en" + route]);
const locs = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
check(JSON.stringify(locs.sort()) === JSON.stringify(expectedLocs.sort()), "sitemap tem URLs incorretos");

for (const slug of slugs) {
  const pt = `/templates/${slug}/`;
  const page = await get(`/en${pt}`);
  checkCatalogue(page, "/en" + pt, pt);
  const demo = templateVariant(slug, "en").href;
  check(page.body.includes(`src="${demo}"`), `/en${pt} sem iframe do template`);
  if (demo !== templateVariant(slug).href) await checkDemo(demo);
}

const ogImage = home.body.match(/property="og:image" content="([^"]+)"/)?.[1];
if (ogImage?.startsWith(canonical + "/src/_thumbnails/")) {
  const image = await get(ogImage.slice(canonical.length));
  check(image.response.status === 200 && image.type.startsWith("image/"), "imagem OG inválida");
} else {
  check(false, "imagem OG ausente ou fora da origem canónica");
}

await checkDemo("/src/atlantico-fc/academy.html");
const customizerRoute = "/personalizar/cafe-aurora/";
const customizer = await get(customizerRoute);
check(customizer.response.status === 200 && noindex(metaRobots(customizer)), `${customizerRoute} inválido ou sem noindex`);
check(customizer.body.includes(`rel="canonical" href="${canonical + customizerRoute}"`), "personalizador com canonical incorreto");

const zipRoutes = new Set(slugs.flatMap((slug) => [
  templateVariant(slug).download,
  templateVariant(slug, "en").download,
]));
for (const route of zipRoutes) {
  const zip = await get(route, { binary: true });
  check(zip.response.status === 200 && /zip|octet-stream/i.test(zip.type)
    && zip.body[0] === 0x50 && zip.body[1] === 0x4b, `${route} inválido`);
}

const missingZip = await get("/downloads/nao-existe.zip");
check(missingZip.response.status === 404, "/downloads/nao-existe.zip deveria devolver 404");

for (const arg of args.filter((arg) => arg.startsWith("--alias="))) {
  const alias = new URL(arg.slice("--alias=".length)).origin;
  check(alias !== new URL(base).origin, "o alias deve ser diferente do host consultado");
  const response = await fetch(alias, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
  await response.body?.cancel();
  check([401, 403, 404, 410].includes(response.status) || headerNoindex({ response }),
    `${alias} responde sem proteção contra indexação`);
}

for (const p of ["/templates/nao-existe", "/nao-existe", "/en/nao-existe"]) {
  const page = await get(p);
  check(page.response.status === 404 && page.type.includes("text/html") && noindex(metaRobots(page)), `${p} deveria ser 404 HTML com noindex`);
}

if (failures.length) {
  console.error(`Smoke falhou:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`Smoke OK (${mode}): ${base} | canonical: ${canonical}`);
