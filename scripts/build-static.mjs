import { contentLanguages, readVariantFile, templateVariant, validateLocalizedInventory } from "./localized-content.mjs";
import { validateInventory } from "./customizer-catalog.mjs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  listTemplateDirectories,
  renderNotFoundPage,
  renderRobots,
  renderSitemap,
  renderShowcasePage,
  renderTemplateViewerPage,
  rootDir,
  srcDir,
} from "./showcase-lib.mjs";
import { resolveSiteConfig } from "./site-config.mjs";
import { hasEnglishDescription } from "./showcase/i18n.mjs";
import { auditAll } from "./license-audit.mjs";
import { collectTemplateFiles, buildDownloads } from "./template-package.mjs";
import { renderDeployGuidePage, guidePtPath } from "./deploy-guide.mjs";
import { portalPtPath, portalPublish } from "./portal/content.mjs";
import { portalStatus, renderPortalPage } from "./portal/render.mjs";
import { customizerModules, loadCustomizerManifests, renderCustomizerPage } from "./customizer-page.mjs";

// Limites do plano Free do Cloudflare Workers Static Assets.
export const CF_MAX_FILES = 20000;
export const CF_MAX_FILE_BYTES = 25 * 1024 * 1024;

// Paridade com vercel.json. Ao mudar rotas/headers, atualizar também o servidor Node,
// vercel.json, wrangler.jsonc e estas constantes (_redirects/_headers do Cloudflare).
export const THUMBNAIL_CACHE_CONTROL = "public, max-age=3600, stale-while-revalidate=86400";
export const REDIRECTS = "/health /health.json 200\n";
function renderHeaders({ allowIndexing }) {
  return `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin${allowIndexing ? "\n\n/src/*" : ""}
  X-Robots-Tag: noindex

/src/_thumbnails/*
  Cache-Control: ${THUMBNAIL_CACHE_CONTROL}
`;
}

export async function checkAssetLimits(dir, { maxFiles = CF_MAX_FILES, maxBytes = CF_MAX_FILE_BYTES } = {}) {
  let fileCount = 0;
  let totalBytes = 0;
  const walk = async (current) => {
    for (const entry of await fs.readdir(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
        continue;
      }
      const { size } = await fs.stat(full);
      fileCount += 1;
      totalBytes += size;
      if (fileCount > maxFiles) {
        throw new Error(`Demasiados ficheiros em ${dir}: mais de ${maxFiles}.`);
      }
      if (size > maxBytes) {
        throw new Error(`Ficheiro acima do limite de ${maxBytes} bytes: ${full}`);
      }
    }
  };
  await walk(dir);
  return { fileCount, totalBytes };
}

export async function buildStatic({ outDir = "dist", publicBuild = false, origin, includePortal = portalPublish, metrics = { enabled: false } } = {}) {
  const seo = { ...resolveSiteConfig({ publicBuild, origin }), metrics: publicBuild ? metrics : undefined, includePortal };
  const out = path.resolve(rootDir, outDir);
  const isSameOrParent = (target) => {
    const rel = path.relative(out, target);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  };

  if (isSameOrParent(rootDir) || isSameOrParent(srcDir) || path.relative(out, srcDir) === "") {
    throw new Error(`Diretório de saída inseguro: ${out}`);
  }

  const templates = await listTemplateDirectories();
  validateInventory(templates);
  await validateLocalizedInventory(templates, collectTemplateFiles);
  const customizers = await loadCustomizerManifests();

  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(out, { recursive: true });

  await fs.writeFile(path.join(out, "index.html"), renderShowcasePage(templates, seo));

  await fs.mkdir(path.join(out, "en"), { recursive: true });
  await fs.writeFile(path.join(out, "en", "index.html"), renderShowcasePage(templates, { ...seo, lang: "en" }));

  for (const template of templates) {
    const dir = path.join(out, "templates", template.slug);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "index.html"), renderTemplateViewerPage(templates, template, seo));
    const manifest = customizers.get(template.slug);
    if (manifest) {
      const customizerDir = path.join(out, "personalizar", template.slug);
      await fs.mkdir(customizerDir, { recursive: true });
      await fs.writeFile(path.join(customizerDir, "index.html"), renderCustomizerPage(template, manifest, seo));
    }
    const enDir = path.join(out, "en", "templates", template.slug);
    await fs.mkdir(enDir, { recursive: true });
    await fs.writeFile(path.join(enDir, "index.html"), renderTemplateViewerPage(templates, template, { ...seo, lang: "en" }));
  }

  for (const lang of ["pt-PT", "en"]) {
    const guideDir = path.join(out, ...(lang === "en" ? ["en"] : []), ...guidePtPath.split("/").filter(Boolean));
    await fs.mkdir(guideDir, { recursive: true });
    await fs.writeFile(path.join(guideDir, "index.html"), renderDeployGuidePage(templates, { ...seo, lang }));
  }

  if (includePortal) {
    for (const lang of ["pt-PT", "en"]) {
      const portalDir = path.join(out, ...(lang === "en" ? ["en"] : []), ...portalPtPath.split("/").filter(Boolean));
      await fs.mkdir(portalDir, { recursive: true });
      await fs.writeFile(path.join(portalDir, "index.html"), renderPortalPage({ ...seo, lang, status: portalStatus(templates) }));
    }
  }

  const modulesDir = path.join(out, "customizer");
  await fs.mkdir(modulesDir, { recursive: true });
  await Promise.all(customizerModules.map(file =>
    fs.copyFile(new URL(`./customizer/${file}`, import.meta.url), path.join(modulesDir, file))));

  await fs.writeFile(path.join(out, "sitemap.xml"), renderSitemap(templates, seo));
  await fs.writeFile(path.join(out, "robots.txt"), renderRobots(seo));

  await fs.writeFile(path.join(out, "404.html"), renderNotFoundPage("Página não encontrada."));
  await fs.writeFile(path.join(out, "health.json"), JSON.stringify({ ok: true }));

  await fs.writeFile(path.join(out, "_redirects"), REDIRECTS);
  await fs.writeFile(path.join(out, "_headers"), renderHeaders(seo));

  await fs.cp(srcDir, path.join(out, "src"), {
    recursive: true,
    filter: (source) => !/\.tmp\./.test(path.basename(source)) && path.basename(source) !== ".DS_Store",
  });

  // Os ZIPs entram antes de checkAssetLimits para contarem na quota do Cloudflare.
  for (const { slug } of templates) {
    if (!contentLanguages(slug).includes("en")) continue;
    const root = path.join(out, templateVariant(slug, "en").root);
    for (const file of await collectTemplateFiles(slug)) {
      const target = path.join(root, file);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, await readVariantFile(slug, "en", file));
    }
  }
  const audits = await auditAll();
  const zipCount = await buildDownloads({ templates, outDir: path.join(out, "downloads"), audits });

  for (const template of templates) {
    if (!hasEnglishDescription(template.slug)) {
      console.warn(`[build-static] descrição EN em falta: ${template.slug}`);
    }
    if (template.thumbnail === null) {
      console.warn(`[build-static] thumbnail em falta: ${template.slug}`);
    }
  }

  const { fileCount, totalBytes } = await checkAssetLimits(out);
  console.log(`[build-static] ${templates.length} templates, ${zipCount} ZIPs, ${fileCount} ficheiros, ${totalBytes} bytes -> ${out}`);
  return { out, templates, fileCount, totalBytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outIndex = process.argv.indexOf("--out");
  const outDir = outIndex > -1 ? process.argv[outIndex + 1] : "dist";
  buildStatic({ outDir, publicBuild: process.argv.includes("--public") }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
