import assert from "node:assert/strict";
import { readFileSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic, HEADERS } from "../scripts/build-static.mjs";
import {
  escapeHtml,
  listTemplateDirectories,
  renderRobots,
  renderShowcasePage,
  renderSitemap,
  renderTemplateViewerPage,
  templateArea,
} from "../scripts/showcase-lib.mjs";
import { AREA_LABELS_EN, hasEnglishDescription } from "../scripts/showcase/i18n.mjs";

const SITE = "https://exemplo.test";
let tmp, out, templates, previousSite;

before(async () => {
  previousSite = process.env.SITE_URL;
  process.env.SITE_URL = SITE;
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "seo-i18n-"));
  out = path.join(tmp, "dist");
  await buildStatic({ outDir: out });
  templates = await listTemplateDirectories();
});

after(async () => {
  if (previousSite === undefined) delete process.env.SITE_URL;
  else process.env.SITE_URL = previousSite;
  await fs.rm(tmp, { recursive: true, force: true });
});

const read = (...parts) => fs.readFile(path.join(out, ...parts), "utf8");
const attr = (html, re) => html.match(re)?.[1];
const pages = () => [
  ["/", "index.html", "pt-PT"],
  ["/en/", "en/index.html", "en"],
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
    assert.ok(alternates["en"].startsWith(`${SITE}/en/`));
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

test("sitemap tem 2 + 2N URLs com o prefixo do site e robots depende de SITE_URL", async () => {
  const xml = await read("sitemap.xml");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, 2 + 2 * templates.length);
  assert.ok(locs.every((l) => l.startsWith(SITE + "/")));
  assert.equal((xml.match(/<url>/g) || []).length, (xml.match(/<\/url>/g) || []).length);
  const robots = await read("robots.txt");
  assert.match(robots, new RegExp(`Sitemap: ${SITE}/sitemap.xml`));
  assert.ok(!/^Disallow: \/$/m.test(robots));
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
  assert.match(HEADERS, /\/src\/\*\n {2}X-Robots-Tag: noindex/);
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
