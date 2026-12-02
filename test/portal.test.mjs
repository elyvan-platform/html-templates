import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic } from "../scripts/build-static.mjs";
import { integration, portalPublish, projects, text } from "../scripts/portal/content.mjs";
import { portalStatus, renderPortalPage } from "../scripts/portal/render.mjs";
import { supportedSlugs } from "../scripts/customizer-catalog.mjs";
import { listTemplateDirectories } from "../scripts/showcase-lib.mjs";

const SITE = "https://portal-verificacao.pt";
let tmp, outOff, outOn, templates, status;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "portal-"));
  outOff = path.join(tmp, "off");
  outOn = path.join(tmp, "on");
  await buildStatic({ outDir: outOff, publicBuild: true, origin: SITE, includePortal: false });
  await buildStatic({ outDir: outOn, publicBuild: true, origin: SITE });
  templates = await listTemplateDirectories();
  status = portalStatus(templates);
});
after(() => fs.rm(tmp, { recursive: true, force: true }));

const exists = file => fs.access(file).then(() => true, () => false);
const render = (lang, extra = {}) => renderPortalPage({ lang, siteUrl: SITE, allowIndexing: true, status, ...extra });
const files = { "pt-PT": "projetos/index.html", en: "en/projetos/index.html" };

test("exclusão explícita remove rotas, navegação e entradas no sitemap", async () => {
  assert.equal(portalPublish, true);
  for (const file of Object.values(files)) assert.equal(await exists(path.join(outOff, file)), false);
  for (const file of ["index.html", "en/index.html", "sitemap.xml"]) {
    assert.doesNotMatch(await fs.readFile(path.join(outOff, file), "utf8"), /\/projetos\//);
  }
});

test("o build público por omissão inclui as rotas, a navegação e o sitemap", async () => {
  for (const lang of Object.keys(files)) assert.equal(await fs.readFile(path.join(outOn, files[lang]), "utf8"), render(lang));
  assert.match(await fs.readFile(path.join(outOn, "index.html"), "utf8"), /href="\/projetos\/">Projetos<\/a>/);
  assert.match(await fs.readFile(path.join(outOn, "en/index.html"), "utf8"), /href="\/en\/projetos\/">Projects<\/a>/);
  const sitemap = await fs.readFile(path.join(outOn, "sitemap.xml"), "utf8");
  assert.match(sitemap, new RegExp(`<loc>${SITE}/projetos/</loc>`));
  assert.match(sitemap, new RegExp(`<loc>${SITE}/en/projetos/</loc>`));
});

test("head: lang, canonical, hreflang e robots", () => {
  const pt = render("pt-PT"), en = render("en");
  assert.match(pt, /<html lang="pt-PT"/);
  assert.match(en, /<html lang="en/);
  assert.match(pt, new RegExp(`rel="canonical" href="${SITE}/projetos/"`));
  assert.match(en, new RegExp(`rel="canonical" href="${SITE}/en/projetos/"`));
  for (const html of [pt, en]) {
    assert.match(html, new RegExp(`hreflang="x-default" href="${SITE}/projetos/"`));
    assert.match(html, new RegExp(`hreflang="en" href="${SITE}/en/projetos/"`));
    assert.match(html, /name="robots" content="index,follow"/);
  }
  assert.match(render("pt-PT", { allowIndexing: false }), /name="robots" content="noindex"/);
});

test("destinos públicos e âmbito das licenças nas duas secções e línguas", () => {
  const sites = [
    "https://blocks.elyvan-platform.workers.dev/",
    "https://decision-studio.elyvan-platform.workers.dev/",
    "https://html-templates.elyvan-platform.workers.dev/",
  ];
  assert.deepEqual(projects.map(project => project.links.site.href), sites);
  for (const lang of ["pt-PT", "en"]) {
    const html = render(lang);
    const prefix = lang === "en" ? "/en" : "";
    assert.ok(html.includes(`href="${prefix}/"`));
    assert.ok(html.includes(`href="${prefix}/guia/publicar/"`));
    const licenses = [
      /Licen[çc][ae]: MIT\./,
      lang === "en" ? /Licence: Private SDK \(UNLICENSED\)/ : /Licença: SDK privado \(UNLICENSED\)/,
      lang === "en" ? /Licence: Local evaluation.*requires approval for each template/ : /Licença: Avaliação local.*autorização por template/,
    ];
    for (const [index, project] of projects.entries()) {
      const card = html.match(new RegExp(`<article[^>]+data-project="${project.id}"[^>]*>[\\s\\S]*?</article>`))?.[0];
      const arch = html.match(new RegExp(`<article[^>]+data-arch="${project.id}"[^>]*>[\\s\\S]*?</article>`))?.[0];
      assert.ok(card.includes(`href="${sites[index]}"`));
      assert.match(card, licenses[index]);
      assert.match(arch, licenses[index]);
      assert.equal(project.links.source, null);
    }
  }
});

test("preview sem origem pública mantém o portal acessível e fora do sitemap", async () => {
  const preview = path.join(tmp, "preview");
  await buildStatic({ outDir: preview, origin: "" });
  for (const [lang, file] of Object.entries(files)) {
    const html = await fs.readFile(path.join(preview, file), "utf8");
    assert.equal(html, render(lang, { siteUrl: "http://localhost:4321", allowIndexing: false }));
  }
  assert.doesNotMatch(await fs.readFile(path.join(preview, "sitemap.xml"), "utf8"), /\/projetos\//);
});

test("nota de integração, cenário ilustrativo e estado real", () => {
  assert.equal(integration.validated, false);
  for (const lang of ["pt-PT", "en"]) {
    const html = render(lang);
    assert.ok(html.includes(text[lang].integrationNote));
    assert.ok(html.includes(text[lang].scenarioLabel));
    assert.ok(html.includes(text[lang].statusCount(status)));
  }
  assert.equal(status.total, templates.length);
  assert.equal(status.reuse, templates.filter(t => t.reuseApproved).length);
});

test("sem dependências externas nem frases PT no EN", () => {
  for (const lang of ["pt-PT", "en"]) assert.doesNotMatch(render(lang), /<script src=|<link rel="stylesheet" href="http|@import|fetch\(/);
  const en = render("en");
  assert.ok(!en.includes(text["pt-PT"].intro));
  assert.ok(!en.includes(text["pt-PT"].integrationNote));
});

const externalUrls = [
  "https://blocks.elyvan-platform.workers.dev/recipes",
  "https://blocks.elyvan-platform.workers.dev/downloads/headless/1.0.1/manifest.json",
  "https://decision-studio.elyvan-platform.workers.dev/lab/hybrid",
  "https://decision-studio.elyvan-platform.workers.dev/lab/application",
];

test("links externos exatos, personalizador sem prefixo EN e código-fonte por confirmar", () => {
  for (const lang of ["pt-PT", "en"]) {
    const html = render(lang);
    for (const url of externalUrls) assert.ok(html.includes(`href="${url}"`), url);
    assert.ok(html.includes('href="/personalizar/traco-remodelacoes/" hreflang="pt-PT"'));
    assert.ok(!html.includes("/en/personalizar/"));
    const confirm = text[lang].toConfirm;
    assert.equal(html.split(confirm).length - 1, projects.length);
    for (const match of html.matchAll(new RegExp(`<li>([^<]*)<span[^>]*>${confirm}`, "g"))) assert.ok(match[1].startsWith(text[lang].linkLabels.source));
  }
});

test("personalizáveis calculados a partir do catálogo e sem promessas de integração", () => {
  assert.equal(status.customizable, templates.filter(t => supportedSlugs.has(t.slug)).length);
  assert.equal(integration.validated, false);
  for (const lang of ["pt-PT", "en"]) {
    const html = render(lang);
    assert.ok(html.includes(text[lang].countsFact(status)));
    assert.doesNotMatch(html, /integração total|full integration|fully integrated/i);
    assert.match(html, /vetores locais|local vectors/);
    assert.equal(html.match(/UNLICENSED/g).length, 2);
  }
});

test("textos EN não reutilizam textos PT", () => {
  const en = render("en");
  for (const [key, value] of Object.entries(text["pt-PT"])) {
    if (typeof value === "string" && value !== text.en[key]) assert.ok(!en.includes(value), key);
  }
});
