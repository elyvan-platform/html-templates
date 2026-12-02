import assert from "node:assert/strict";
import { readFileSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic } from "../scripts/build-static.mjs";
import {
  escapeHtml,
  listTemplateDirectories,
  renderRobots,
  renderShowcasePage,
  renderSitemap,
  renderTemplateViewerPage,
  templateArea,
} from "../scripts/showcase-lib.mjs";
import { DEFAULT_SITE_URL, resolveSiteConfig } from "../scripts/site-config.mjs";
import { AREA_LABELS_EN, hasEnglishDescription } from "../scripts/showcase/i18n.mjs";

const SITE = "https://catalogo-verificacao.pt";
let tmp, out, templates;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "seo-i18n-"));
  out = path.join(tmp, "dist");
  await buildStatic({ outDir: out, publicBuild: true, origin: SITE });
  templates = await listTemplateDirectories();
});

after(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

const read = (...parts) => fs.readFile(path.join(out, ...parts), "utf8");
const attr = (html, re) => html.match(re)?.[1];
const pages = () => [
  ["/", "index.html", "pt-PT"],
  ["/en/", "en/index.html", "en"],
  ["/guia/publicar/", "guia/publicar/index.html", "pt-PT"],
  ["/en/guia/publicar/", "en/guia/publicar/index.html", "en"],
  ["/projetos/", "projetos/index.html", "pt-PT"],
  ["/en/projetos/", "en/projetos/index.html", "en"],
  ...templates.flatMap((t) => [
    [`/templates/${t.slug}/`, `templates/${t.slug}/index.html`, "pt-PT"],
    [`/en/templates/${t.slug}/`, `en/templates/${t.slug}/index.html`, "en"],
  ]),
];

test("páginas EN existem, com lang=en e sem texto de interface em PT", async () => {
  for (const [, file, lang] of pages().filter(([, , l]) => l === "en")) {
    const html = await read(file);
    assert.match(html, /<html lang="en">/, file);
    for (const phrase of ["Pesquisar templates", "Todas as áreas", "Descarregar ZIP", "Saltar para o conteúdo", "Voltar à montra"]) {
      assert.ok(!html.includes(phrase), `${file}: ${phrase}`);
    }
  }
});

test("título, descrição, canonical e hreflang recíprocos em todas as páginas", async () => {
  const titles = new Set();
  for (const [route, file] of pages()) {
    const html = await read(file);
    assert.match(html, /<meta name="robots" content="index,follow">/, file);
    const title = attr(html, /<title>([^<]+)<\/title>/);
    assert.ok(title && !titles.has(title), `${file}: título único`);
    titles.add(title);
    assert.ok(attr(html, /<meta name="description" content="([^"]+)"/), file);
    const canonical = attr(html, /<link rel="canonical" href="([^"]+)"/);
    assert.equal(canonical, SITE + route, file);
    assert.ok(canonical.endsWith("/"));
    const alternates = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]));
    assert.deepEqual(Object.keys(alternates).sort(), ["en", "pt-PT", "x-default"]);
    assert.equal(alternates["x-default"], alternates["pt-PT"]);
    const pt = route.replace(/^\/en\//, "/");
    assert.deepEqual(alternates, { "pt-PT": SITE + pt, en: SITE + "/en" + pt, "x-default": SITE + pt });
    // o alternativo aponta de volta para esta página
    const other = route.startsWith("/en/") ? alternates["pt-PT"] : alternates["en"];
    const otherFile = other.slice(SITE.length).replace(/^\//, "") + "index.html";
    const back = await read(otherFile);
    for (const code of ["pt-PT", "en"]) {
      assert.ok(back.includes(`hreflang="${code}" href="${alternates[code]}"`), `${otherFile} recíproco ${code}`);
    }
  }
});

test("Open Graph completo e imagem existente", async () => {
  for (const [route, file] of pages()) {
    const html = await read(file);
    const og = (p) => attr(html, new RegExp(`<meta property="${p}" content="([^"]*)"`));
    assert.ok(og("og:title") && og("og:description"), file);
    assert.equal(og("og:url"), SITE + route);
    const image = og("og:image");
    if (image) {
      assert.match(image, /-960\.jpg$/);
      assert.ok(image.startsWith(SITE + "/src/_thumbnails/"));
      await fs.access(path.join(out, image.slice(SITE.length)));
    }
  }
});

test("sitemap e robots do build público têm as rotas autorizadas", async () => {
  const xml = await read("sitemap.xml");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs.sort(), pages().map(([route]) => SITE + route).sort());
  for (const [, loc, links] of xml.matchAll(/<url><loc>([^<]+)<\/loc>(.*?)<\/url>/g)) {
    const pt = loc.slice(SITE.length).replace(/^\/en\//, "/");
    const alternates = Object.fromEntries([...links.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)]
      .map(([, lang, href]) => [lang, href]));
    assert.deepEqual(alternates, { "pt-PT": SITE + pt, en: SITE + "/en" + pt, "x-default": SITE + pt });
  }
  assert.equal((xml.match(/<url>/g) || []).length, (xml.match(/<\/url>/g) || []).length);
  const robots = await read("robots.txt");
  assert.equal(robots, `User-agent: *\nAllow: /\nDisallow: /downloads/\n\nSitemap: ${SITE}/sitemap.xml\n`);
  assert.match(renderRobots({ allowIndexing: false }), /^Disallow: \/$/m);
  assert.match(renderSitemap(templates, { siteUrl: "https://outro.test" }), /https:\/\/outro\.test\/en\//);
});

test("traduções cobrem todos os templates e áreas", () => {
  const descriptions = JSON.parse(readFileSync(new URL("../scripts/showcase/descriptions.en.json", import.meta.url), "utf8"));
  for (const t of templates) assert.ok(hasEnglishDescription(t.slug), t.slug);
  assert.deepEqual(Object.keys(descriptions).filter((s) => !templates.some((t) => t.slug === s)), []);
  for (const t of templates) assert.ok(AREA_LABELS_EN[templateArea(t)], templateArea(t));
});

test("dados são escapados em title, og:title e descrição", () => {
  const evil = { ...templates[0], name: "<script>alert(1)</script>", description: '"><img src=x>' };
  for (const lang of ["pt-PT", "en"]) {
    const html = renderTemplateViewerPage([evil], evil, { lang, siteUrl: SITE });
    assert.ok(!html.includes("<script>alert(1)"));
    assert.ok(html.includes(`<title>${escapeHtml(evil.name)}`));
    assert.ok(html.includes(`content="${escapeHtml(evil.name)}`));
  }
  assert.ok(!renderShowcasePage([evil], { lang: "en", siteUrl: SITE }).includes("<script>alert(1)"));
});

test("/src/* é noindex em _headers e vercel.json", async () => {
  const headers = await read("_headers");
  assert.match(headers, /\/src\/\*\n {2}X-Robots-Tag: noindex/);
  assert.doesNotMatch(headers.split("\n\n")[0], /X-Robots-Tag/i);
  const customizer = await read("personalizar/cafe-aurora/index.html");
  assert.match(customizer, /<meta name="robots" content="noindex">/);
  assert.ok(customizer.includes(`rel="canonical" href="${SITE}/personalizar/cafe-aurora/"`));
  assert.match(await read("404.html"), /<meta name="robots" content="noindex">/);
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const rule = vercel.headers.find((h) => h.source === "/src/(.*)");
  assert.deepEqual(rule.headers, [{ key: "X-Robots-Tag", value: "noindex" }]);
});

test("ligações locais das páginas EN resolvem em dist", async () => {
  for (const [, file] of pages().filter(([, , l]) => l === "en")) {
    const html = await read(file);
    for (const [, url] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      if (url.startsWith("//")) continue;
      const rel = decodeURIComponent(url).replace(/^\//, "");
      const candidates = [rel, path.join(rel, "index.html"), `${rel}/index.html`];
      const found = await Promise.any(candidates.map((c) => fs.stat(path.join(out, c)).then((s) => s.isFile() ? c : Promise.reject())));
      assert.ok(found, `${file}: ${url}`);
    }
  }
});

test("preview com SITE_URL mantém URLs canónicos e bloqueia indexação", async () => {
  const preview = path.join(tmp, "preview");
  await buildStatic({ outDir: preview, origin: SITE });
  const readPreview = (file) => fs.readFile(path.join(preview, file), "utf8");
  assert.equal(await readPreview("robots.txt"), "User-agent: *\nDisallow: /\n");
  assert.match((await readPreview("_headers")).split("\n\n")[0], /X-Robots-Tag: noindex/);
  assert.equal(await readPreview("sitemap.xml"), await read("sitemap.xml"));
  for (const [route, file] of pages()) {
    const html = await readPreview(file);
    assert.match(html, /<meta name="robots" content="noindex">/, file);
    assert.ok(html.includes(`rel="canonical" href="${SITE + route}"`), file);
  }
});

test("build público exige origem HTTPS válida antes de alterar dist", async () => {
  const existing = path.join(tmp, "existing");
  const marker = path.join(existing, "index.html");
  await fs.mkdir(existing);
  await fs.writeFile(marker, "versão anterior");
  for (const origin of [
    "", "http://catalogo-verificacao.pt", "https://localhost", "https://127.1", "https://[::1]",
    "https://html-templates.<subdominio>.workers.dev", "https://example.com", "https://exemplo.test",
    SITE + ":4321", SITE + ":443", SITE + "/foo/..", SITE + "//", SITE + "/?", SITE + "#",
    "https://user:password@catalogo-verificacao.pt",
  ]) {
    await assert.rejects(buildStatic({ outDir: existing, publicBuild: true, origin }), /SITE_URL/, origin);
    assert.equal(await fs.readFile(marker, "utf8"), "versão anterior");
    assert.deepEqual(resolveSiteConfig({ origin }), { siteUrl: DEFAULT_SITE_URL, allowIndexing: false });
  }
  assert.deepEqual(resolveSiteConfig({ publicBuild: true, origin: " HTTPS://CATALOGO-VERIFICACAO.PT/ " }),
    { siteUrl: SITE, allowIndexing: true });
});
