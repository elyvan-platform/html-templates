import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { promises as fs, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic } from "../scripts/build-static.mjs";
import { renderDeployGuidePage } from "../scripts/deploy-guide.mjs";
import { guideVersion, hosts, text } from "../scripts/deploy-guide/content.mjs";
import { listTemplateDirectories } from "../scripts/showcase-lib.mjs";
import { contentLanguages } from "../scripts/localized-content.mjs";

const SITE = "https://guia-verificacao.pt";
let tmp, out, templates;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "deploy-guide-"));
  out = path.join(tmp, "dist");
  await buildStatic({ outDir: out, publicBuild: true, origin: SITE });
  templates = await listTemplateDirectories();
});
after(() => fs.rm(tmp, { recursive: true, force: true }));

const read = file => fs.readFile(path.join(out, file), "utf8");
const render = lang => renderDeployGuidePage(templates, { lang, siteUrl: SITE, allowIndexing: true });
const files = { "pt-PT": "guia/publicar/index.html", en: "en/guia/publicar/index.html" };

test("build estático é igual ao render, em PT e EN", async () => {
  for (const lang of ["pt-PT", "en"]) assert.equal(await read(files[lang]), render(lang));
});

test("idioma, canonical e hreflang recíprocos; EN sem frases de interface PT", async () => {
  const pt = await read(files["pt-PT"]), en = await read(files.en);
  assert.match(pt, /<html lang="pt-PT">/);
  assert.match(en, /<html lang="en">/);
  assert.ok(pt.includes(`rel="canonical" href="${SITE}/guia/publicar/"`));
  assert.ok(en.includes(`rel="canonical" href="${SITE}/en/guia/publicar/"`));
  for (const html of [pt, en]) {
    assert.ok(html.includes(`hreflang="pt-PT" href="${SITE}/guia/publicar/"`));
    assert.ok(html.includes(`hreflang="en" href="${SITE}/en/guia/publicar/"`));
  }
  for (const phrase of ["Descarregar ZIP", "Voltar à montra", "Saltar para o conteúdo", "Antes de começar", "Formulários de demonstração"]) {
    assert.ok(!en.includes(phrase), phrase);
  }
});

test("exemplo real por omissão", async () => {
  for (const [lang, zip] of [["pt-PT", "/downloads/estrato-startup.zip"], ["en", "/downloads/en/estrato-startup.zip"]]) {
    const html = await read(files[lang]);
    assert.ok(html.includes(`href="${zip}"`), zip);
    assert.ok(html.includes('href="/personalizar/estrato-startup/'));
    assert.ok(html.includes('--assets=./<span data-slot="slug">estrato-startup</span>'));
    assert.ok(html.includes("npx wrangler@4 login"));
    assert.ok(html.includes("--compatibility-date=2026-11-01"));
  }
});

test("dados por template: download e licença; EN só onde existe", async () => {
  const html = await read(files.en);
  const data = JSON.parse(html.match(/<script type="application\/json" id="guide-data">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(Object.keys(data).sort(), templates.map(t => t.slug).sort());
  for (const [slug, entry] of Object.entries(data)) {
    assert.deepEqual(Object.keys(entry.variants), contentLanguages(slug));
    for (const variant of Object.values(entry.variants)) {
      assert.match(variant.download, new RegExp(`^/downloads/(en/)?${slug}\\.zip$`));
      assert.ok(variant.license);
    }
  }
});

test("sem credenciais, sem envio e sem deploy automático", async () => {
  for (const lang of ["pt-PT", "en"]) {
    const html = await read(files[lang]);
    for (const [, attrs] of html.matchAll(/<input\b([^>]*)>/g)) {
      assert.doesNotMatch(attrs, /(?:id|name|type)="[^"]*(?:token|key|secret|password)/i, attrs);
    }
    assert.ok(!html.includes("API_TOKEN"));
    assert.ok(!/\bfetch\(/.test(html));
    const form = html.match(/<form id="guide-form"[^>]*>/)[0];
    assert.doesNotMatch(form, /action=|method=/);
    assert.ok(!/<button\b/.test(html.split('<main id="main"')[1]), "sem botões Publicar/Deploy");
  }
});

test("aviso de licença presente enquanto a reutilização não está aprovada", async () => {
  assert.ok(templates.every(t => t.reuseApproved !== true), "pressuposto: nenhum template aprovado");
  const pt = await read(files["pt-PT"]), en = await read(files.en);
  assert.ok(pt.includes(text["pt-PT"].licenseWarn));
  assert.ok(en.includes(text.en.licenseWarn));
  assert.doesNotMatch(pt, /<p data-if="no-reuse" hidden>/);
});

test("fontes oficiais, datas ISO e versão visível", async () => {
  const domains = { workers: "developers.cloudflare.com", pages: "developers.cloudflare.com", github: "docs.github.com", netlify: "docs.netlify.com", vercel: "vercel.com" };
  assert.deepEqual(Object.keys(hosts).sort(), Object.keys(domains).sort());
  for (const [id, host] of Object.entries(hosts)) {
    assert.ok(host.sources.length > 0, id);
    for (const source of host.sources) {
      const url = new URL(source);
      assert.equal(url.protocol, "https:");
      assert.equal(url.hostname, domains[id], source);
    }
    assert.match(host.verifiedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(!Number.isNaN(Date.parse(host.verifiedAt)));
    assert.ok(host.verifiedAt <= new Date().toISOString().slice(0, 10), id);
    assert.ok(["official-docs", "general-knowledge"].includes(host.verification));
  }
  for (const lang of ["pt-PT", "en"]) assert.ok((await read(files[lang])).includes(`v${guideVersion}`));
});

test("o exemplo de formulário existe de facto em estrato-startup", async () => {
  for (const lang of ["pt-PT", "en"]) {
    const html = await read(files[lang]);
    assert.ok(html.includes("#contact-form") && html.includes("assets/main.js"));
  }
  const main = readFileSync(new URL("../src/estrato-startup/assets/main.js", import.meta.url), "utf8");
  assert.match(main, /querySelector\('#contact-form'\)/);
  assert.match(main, /preventDefault\(\)/);
  const index = readFileSync(new URL("../src/estrato-startup/index.html", import.meta.url), "utf8");
  assert.match(index, /<form id="contact-form"/);
  assert.match(index, /type="submit" disabled/);
});

test("servidor serve o guia com e sem barra final", async () => {
  const server = spawn(process.execPath, ["scripts/showcase-server.mjs"], { env: { ...process.env, HOST: "127.0.0.1", PORT: "0" }, stdio: ["ignore", "pipe", "pipe"] });
  try {
    const base = await new Promise((resolve, reject) => {
      server.stdout.on("data", data => { const m = String(data).match(/http:\/\/\S+/); if (m) resolve(m[0]); });
      server.once("exit", code => reject(new Error(`servidor terminou: ${code}`)));
    });
    for (const route of ["/guia/publicar", "/guia/publicar/", "/en/guia/publicar", "/en/guia/publicar/"]) {
      const response = await fetch(base + route);
      assert.equal(response.status, 200, route);
      assert.match(await response.text(), /id="guide-form"/);
    }
  } finally {
    server.kill();
  }
});
