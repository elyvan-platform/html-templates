import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic } from "../scripts/build-static.mjs";
import { integration, portalPublish, projects, text } from "../scripts/portal/content.mjs";
import { portalStatus, renderPortalPage } from "../scripts/portal/render.mjs";
import { listTemplateDirectories } from "../scripts/showcase-lib.mjs";

const SITE = "https://portal-verificacao.pt";
let tmp, outOff, outOn, templates, status;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "portal-"));
  outOff = path.join(tmp, "off");
  outOn = path.join(tmp, "on");
  await buildStatic({ outDir: outOff, publicBuild: true, origin: SITE });
  await buildStatic({ outDir: outOn, publicBuild: true, origin: SITE, includePortal: true });
  templates = await listTemplateDirectories();
  status = portalStatus(templates);
});
after(() => fs.rm(tmp, { recursive: true, force: true }));

const exists = file => fs.access(file).then(() => true, () => false);
const render = (lang, extra = {}) => renderPortalPage({ lang, siteUrl: SITE, allowIndexing: true, status, ...extra });
const files = { "pt-PT": "projetos/index.html", en: "en/projetos/index.html" };

test("publicação desligada por omissão", async () => {
  assert.equal(portalPublish, false);
  for (const file of Object.values(files)) assert.equal(await exists(path.join(outOff, file)), false);
  assert.doesNotMatch(await fs.readFile(path.join(outOff, "sitemap.xml"), "utf8"), /\/projetos\//);
});

test("com includePortal o build é igual ao render e o sitemap inclui a rota", async () => {
  for (const lang of Object.keys(files)) assert.equal(await fs.readFile(path.join(outOn, files[lang]), "utf8"), render(lang));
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
    assert.match(html, /name="robots" content="noindex"/);
  }
  assert.match(render("pt-PT", { allowIndexing: false }), /name="robots" content="noindex"/);
});

test("três projetos e regra de verdade", () => {
  for (const lang of ["pt-PT", "en"]) {
    const html = render(lang);
    for (const project of projects) assert.match(html, new RegExp(`data-project="${project.id}"`));
    assert.ok(html.includes(text[lang].toConfirm));
  }
  for (const project of projects.filter(p => p.id !== "html-templates")) {
    assert.deepEqual(Object.values(project.links), [null, null, null, null]);
    assert.equal(project.status, "unverified");
    assert.equal(project.license.verified, false);
  }
  for (const project of projects) for (const link of Object.values(project.links).filter(Boolean)) {
    assert.match(link.href, /^(https:\/\/|\/)/);
    assert.match(link.verifiedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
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
