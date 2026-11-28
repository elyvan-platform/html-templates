import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic } from "../scripts/build-static.mjs";
import {
  listTemplateDirectories,
  renderShowcasePage,
  renderTemplateViewerPage,
  rootDir,
} from "../scripts/showcase-lib.mjs";

let tmp;
let out;
let templates;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "static-build-"));
  out = path.join(tmp, "dist");
  await buildStatic({ outDir: out });
  templates = await listTemplateDirectories();
});

after(() => fs.rm(tmp, { recursive: true, force: true }));

const exists = (p) => fs.stat(p).then(() => true, () => false);

test("gera páginas base e viewers com paridade face ao servidor", async () => {
  assert.equal(JSON.parse(await fs.readFile(path.join(out, "health.json"), "utf8")).ok, true);
  assert.ok(await exists(path.join(out, "404.html")));
  assert.equal(await fs.readFile(path.join(out, "index.html"), "utf8"), renderShowcasePage(templates));
  for (const t of templates) {
    const html = await fs.readFile(path.join(out, "templates", t.slug, "index.html"), "utf8");
    assert.equal(html, renderTemplateViewerPage(templates, t));
    assert.ok(await exists(path.join(out, "src", t.slug, "index.html")));
  }
});

test("ligações locais absolutas resolvem para ficheiros", async () => {
  const pages = [path.join(out, "index.html"), ...templates.map((t) => path.join(out, "templates", t.slug, "index.html"))];
  const missing = [];
  for (const page of pages) {
    const html = await fs.readFile(page, "utf8");
    const refs = [];
    for (const m of html.matchAll(/\b(?:href|src|data-href)="([^"]+)"/g)) refs.push(m[1]);
    for (const m of html.matchAll(/\bsrcset="([^"]+)"/g)) {
      for (const c of m[1].split(",")) refs.push(c.trim().split(/\s+/)[0]);
    }
    for (const ref of refs) {
      if (!ref.startsWith("/") || ref.startsWith("//") || ref === "/health") continue;
      const clean = decodeURIComponent(ref.split(/[?#]/)[0]);
      let target = path.join(out, clean);
      if (clean === "/" || clean.startsWith("/templates/")) target = path.join(target, "index.html");
      if (!(await exists(target))) missing.push(`${path.basename(path.dirname(page))}: ${ref}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("vercel.json e package.json coerentes", async () => {
  const config = JSON.parse(await fs.readFile(path.join(rootDir, "vercel.json"), "utf8"));
  const pkg = JSON.parse(await fs.readFile(path.join(rootDir, "package.json"), "utf8"));
  assert.equal(config.outputDirectory, "dist");
  assert.match(config.buildCommand, /build:static/);
  assert.ok(pkg.scripts["build:static"]);
  assert.ok(config.rewrites.some((r) => r.source === "/health"));
  const headers = JSON.stringify(config.headers).toLowerCase();
  assert.ok(!headers.includes("deny") && !headers.includes("frame-ancestors"));
  assert.equal(pkg.scripts.start, "node scripts/showcase-server.mjs");
});

test("recusa diretórios de saída perigosos", async () => {
  await assert.rejects(buildStatic({ outDir: rootDir }));
  await assert.rejects(buildStatic({ outDir: "src" }));
  await assert.rejects(buildStatic({ outDir: path.dirname(rootDir) }));
  assert.ok(await exists(path.join(rootDir, "src")));
});
