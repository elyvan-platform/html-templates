import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic, checkAssetLimits } from "../scripts/build-static.mjs";
import { rootDir, srcDir } from "../scripts/showcase-lib.mjs";

let tmp;
let out;
let wrangler;
let vercel;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "cf-deploy-"));
  out = path.join(tmp, "dist");
  await buildStatic({ outDir: out, origin: "" });
  wrangler = JSON.parse(await fs.readFile(path.join(rootDir, "wrangler.jsonc"), "utf8"));
  vercel = JSON.parse(await fs.readFile(path.join(rootDir, "vercel.json"), "utf8"));
});

after(() => fs.rm(tmp, { recursive: true, force: true }));

test("wrangler.jsonc: só assets, alinhado com o Vercel", () => {
  assert.equal(wrangler.main, undefined);
  assert.equal(wrangler.workers_dev, false);
  assert.equal(wrangler.preview_urls, false);
  assert.notEqual(wrangler.env.preview.name, wrangler.name);
  assert.equal(wrangler.env.preview.workers_dev, true);
  assert.equal(wrangler.env.preview.preview_urls, true);
  assert.equal(path.normalize(wrangler.assets.directory), vercel.outputDirectory);
  assert.equal(wrangler.assets.not_found_handling, "404-page");
  assert.equal(wrangler.assets.html_handling, "auto-trailing-slash");
});

test("_redirects, _headers e 404 na raiz", async () => {
  const redirects = await fs.readFile(path.join(out, "_redirects"), "utf8");
  assert.match(redirects, /^\/health \/health\.json 200$/m);
  await fs.stat(path.join(out, "health.json"));
  await fs.stat(path.join(out, "404.html"));
  const headers = await fs.readFile(path.join(out, "_headers"), "utf8");
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers.split("\n\n")[0], /X-Robots-Tag: noindex/);
  assert.equal(await fs.readFile(path.join(out, "robots.txt"), "utf8"), "User-agent: *\nDisallow: /\n");
  const html = await fs.readFile(path.join(out, "index.html"), "utf8");
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.ok(html.includes('rel="canonical" href="http://localhost:4321/"'));
  assert.match(headers, /Referrer-Policy: strict-origin-when-cross-origin/);
  assert.doesNotMatch(headers, /deny|frame-ancestors|x-frame-options/i);
  const cache = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === "Cache-Control");
  assert.ok(headers.includes(`Cache-Control: ${cache.value}`));
});

test("limites de assets", async () => {
  const { fileCount } = await checkAssetLimits(out);
  assert.ok(fileCount > 0);
  await assert.rejects(checkAssetLimits(out, { maxFiles: 1 }));
  await assert.rejects(checkAssetLimits(out, { maxBytes: 1 }));
});

test("thumbnails copiados", async () => {
  const names = await fs.readdir(path.join(srcDir, "_thumbnails"));
  for (const name of names) await fs.stat(path.join(out, "src", "_thumbnails", name));
});
