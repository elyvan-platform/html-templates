import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic, checkAssetLimits } from "../scripts/build-static.mjs";
import { resolveBuildMode } from "../scripts/build-cloudflare.mjs";
import { effectiveConfig, readWranglerConfig, validateDeployTarget, validatePreviewTarget, verifyArtifact } from "../scripts/deploy-cloudflare.mjs";
import { resolveSiteConfig } from "../scripts/site-config.mjs";
import { rootDir, srcDir } from "../scripts/showcase-lib.mjs";

const siteUrl = "https://html-templates.elyvan-platform.workers.dev";
let tmp;
let out;
let wrangler;
let vercel;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "cf-deploy-"));
  out = path.join(tmp, "dist");
  await buildStatic({ outDir: out, origin: "" });
  wrangler = await readWranglerConfig();
  vercel = JSON.parse(await fs.readFile(path.join(rootDir, "vercel.json"), "utf8"));
});

after(() => fs.rm(tmp, { recursive: true, force: true }));

test("wrangler.jsonc: só assets, alinhado com o Vercel", () => {
  assert.equal(wrangler.main, undefined);
  assert.equal(wrangler.workers_dev, true);
  assert.equal(wrangler.preview_urls, false);
  const preview = effectiveConfig(wrangler, { env: "preview" });
  validatePreviewTarget(wrangler);
  assert.notEqual(preview.name, wrangler.name);
  assert.equal(preview.workers_dev, true);
  assert.equal(preview.preview_urls, true);
  assert.deepEqual(preview.assets, wrangler.assets);
  assert.equal(preview.compatibility_date, wrangler.compatibility_date);
  assert.throws(() => validatePreviewTarget({
    ...wrangler, env: { preview: { ...preview, name: wrangler.name } },
  }), /Worker separado/);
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

test("a configuração efetiva mantém o host canónico ativo", () => {
  const production = effectiveConfig(wrangler);
  validateDeployTarget(production, siteUrl);
  assert.throws(() => validateDeployTarget({ ...production, workers_dev: false }, siteUrl), /workers_dev ativo/);
  assert.throws(() => validateDeployTarget({ ...production, preview_urls: true }, siteUrl), /preview_urls desativado/);
  assert.throws(() => validateDeployTarget(production, "https://outro.elyvan-platform.workers.dev"), /outro/);
  const customHost = "catalogo.minhamarca.pt";
  const customOrigin = `https://${customHost}`;
  assert.throws(() => validateDeployTarget(production, customOrigin), /custom_domain/);
  validateDeployTarget({
    ...production, workers_dev: false, routes: [{ pattern: customHost, custom_domain: true }],
  }, customOrigin);
});

test("o Build command seleciona o modo a partir do branch ou do override local", () => {
  for (const [env, mode] of [
    [{}, "public"],
    [{ WORKERS_CI_BRANCH: "main" }, "public"],
    [{ WORKERS_CI_BRANCH: "feat/x" }, "preview"],
    [{ WORKERS_CI_BRANCH: "release", PRODUCTION_BRANCH: "release" }, "public"],
    [{ CF_BUILD_MODE: "preview" }, "preview"],
  ]) {
    assert.equal(resolveBuildMode(env), mode);
  }
  assert.throws(() => resolveBuildMode({ CF_BUILD_MODE: "typo" }), /CF_BUILD_MODE/);
  assert.throws(() => resolveSiteConfig({ publicBuild: true, origin: "" }), /SITE_URL/);
});

test("o contrato de scripts separa build, deploy e geração de catálogo", async () => {
  const { scripts } = JSON.parse(await fs.readFile(path.join(rootDir, "package.json"), "utf8"));
  assert.equal(scripts.build, "node scripts/build-cloudflare.mjs");
  assert.equal(scripts["deploy:cf"], "node scripts/deploy-cloudflare.mjs");
  assert.equal(scripts["deploy:cf:preview"], "node scripts/deploy-cloudflare.mjs --preview");
  assert.match(scripts["build:catalogue"], /capture-thumbnails/);
});

test("o build estático produz artefactos válidos apenas para o seu modo de publicação", async () => {
  const publicOut = path.join(tmp, "public");
  await buildStatic({ outDir: publicOut, publicBuild: true, origin: siteUrl });
  await verifyArtifact(publicOut, { mode: "public", siteUrl });
  await verifyArtifact(out, { mode: "preview" });
  await assert.rejects(verifyArtifact(out, { mode: "public", siteUrl }), /inválido para public/);
  await assert.rejects(verifyArtifact(publicOut, { mode: "preview" }), /inválido para preview/);
  await assert.rejects(verifyArtifact(path.join(tmp, "inexistente"), { mode: "public", siteUrl }), /inválido para public/);
});
