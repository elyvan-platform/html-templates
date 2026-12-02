import { contentLanguages, defaultContentLanguage, readVariantFile } from "./localized-content.mjs";
import { createReadStream, realpathSync } from "node:fs";
import { promises as fs } from "node:fs";
import http from "node:http";
import path from "node:path";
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
import { resolveMetricsConfig } from "./metrics/config.mjs";
import { createMetricsCollector } from "./metrics/collector.mjs";
import { buildTemplateZip } from "./template-package.mjs";
import { renderDeployGuidePage } from "./deploy-guide.mjs";
import { portalStatus, renderPortalPage } from "./portal/render.mjs";
import { customizerModules, loadCustomizerManifest, renderCustomizerPage } from "./customizer-page.mjs";

const port = Number(process.env.PORT || 4321);
const host = process.env.HOST || "0.0.0.0";

const siteConfig = resolveSiteConfig();

const metricsStore = process.env.METRICS_STORE?.trim();
const metricsConfig = resolveMetricsConfig({ METRICS_FEEDBACK: process.env.METRICS_FEEDBACK }, {
  localCollector: Boolean(metricsStore),
});
const seo = { ...siteConfig, metrics: metricsConfig, includePortal: true };
const metricsOrigins = [siteConfig.siteUrl];
if (process.env.METRICS_ORIGIN) metricsOrigins.push(process.env.METRICS_ORIGIN);
const collector = metricsStore ? createMetricsCollector({
  storeFile: privateStorePath(metricsStore),
  slugs: (await listTemplateDirectories()).map(template => template.slug),
  allowedOrigins: metricsOrigins,
}) : null;
if (collector) await collector.ready;

function privateStorePath(file) {
  const resolved = path.resolve(file);
  // Resolve existing ancestors, including symlinks, before accepting a new path.
  function canonical(target) {
    try { return realpathSync(target); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      return path.join(canonical(path.dirname(target)), path.basename(target));
    }
  }
  const store = canonical(resolved);
  for (const publicDir of [srcDir, path.join(rootDir, "dist")]) {
    const rel = path.relative(canonical(publicDir), store);
    if (!rel || (!rel.startsWith(`..${path.sep}`) && rel !== ".." && !path.isAbsolute(rel))) {
      throw new Error("METRICS_STORE deve ficar fora das raízes públicas.");
    }
  }
  return store;
}

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".avif", "image/avif"],
  [".gif", "image/gif"],
  [".ico", "image/x-icon"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
]);

const server = http.createServer(async (request, response) => {
  response.setHeader("X-Robots-Tag", "noindex");
  try {
    const requestUrl = new URL(request.url || "/", `http://${request.headers.host || `${host}:${port}`}`);
    const pathname = decodeURIComponent(requestUrl.pathname);

    if (collector && pathname === "/metrics") return collector.handle(request, response);

    if (pathname === "/") {
      const templates = await listTemplateDirectories();
      return sendHtml(response, 200, renderShowcasePage(templates, seo));
    }

    if (pathname === "/en" || pathname === "/en/") {
      const templates = await listTemplateDirectories();
      return sendHtml(response, 200, renderShowcasePage(templates, { ...seo, lang: "en" }));
    }

    const guide = pathname.match(/^(\/en)?\/guia\/publicar\/?$/);
    if (guide) {
      const templates = await listTemplateDirectories();
      return sendHtml(response, 200, renderDeployGuidePage(templates, { ...seo, lang: guide[1] ? "en" : "pt-PT" }));
    }

    const portal = pathname.match(/^(\/en)?\/projetos\/?$/);
    if (portal) {
      const templates = await listTemplateDirectories();
      return sendHtml(response, 200, renderPortalPage({ ...seo, lang: portal[1] ? "en" : "pt-PT", status: portalStatus(templates) }));
    }

    if (pathname.startsWith("/en/templates/")) {
      const slug = pathname.replace(/^\/en\/templates\//, "").replace(/\/+$/, "");
      const templates = await listTemplateDirectories();
      const currentTemplate = templates.find((template) => template.slug === slug);

      if (!currentTemplate) {
        return sendHtml(response, 404, renderNotFoundPage("Template not found.", { lang: "en" }));
      }

      return sendHtml(response, 200, renderTemplateViewerPage(templates, currentTemplate, { ...seo, lang: "en" }));
    }

    if (pathname === "/robots.txt") {
      return sendText(response, "text/plain; charset=utf-8", renderRobots(seo));
    }

    if (pathname === "/sitemap.xml") {
      return sendText(response, "application/xml; charset=utf-8", renderSitemap(await listTemplateDirectories(), seo));
    }

    if (pathname.startsWith("/templates/")) {
      const slug = pathname.replace(/^\/templates\//, "").replace(/\/+$/, "");
      const templates = await listTemplateDirectories();
      const currentTemplate = templates.find((template) => template.slug === slug);

      if (!currentTemplate) {
        return sendHtml(response, 404, renderNotFoundPage("Template não encontrado."));
      }

      return sendHtml(response, 200, renderTemplateViewerPage(templates, currentTemplate, seo));
    }

    const customizer = pathname.match(/^\/personalizar\/([a-z0-9-]+)\/?$/);
    if (customizer) {
      const manifest = await loadCustomizerManifest(customizer[1]);
      const template = manifest && (await listTemplateDirectories()).find(item => item.slug === manifest.slug);
      if (template) return sendHtml(response, 200, renderCustomizerPage(template, manifest, seo));
      return sendHtml(response, 404, renderNotFoundPage("Personalizador não encontrado."));
    }

    const moduleName = pathname.slice("/customizer/".length);
    if (pathname.startsWith("/customizer/") && customizerModules.includes(moduleName)) {
      return sendText(response, "text/javascript; charset=utf-8",
        await fs.readFile(new URL(`./customizer/${moduleName}`, import.meta.url)));
    }

    if (pathname.startsWith("/downloads/")) {
      const match = pathname.match(/^\/downloads\/(?:(en)\/)?([a-z0-9][a-z0-9-]*)\.zip$/);
      const templates = await listTemplateDirectories();
      const template = match && templates.find((item) => item.slug === match[2]);
      const language = match?.[1] ?? defaultContentLanguage;

      if (!template || !contentLanguages(template.slug).includes(language)) {
        return sendHtml(response, 404, renderNotFoundPage("Download não encontrado."));
      }

      const zip = await buildTemplateZip(template, { language });
      response.writeHead(200, {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${template.slug}.zip"`,
        "content-length": zip.length,
      });
      response.end(zip);
      return;
    }

    if (pathname === "/health") {
      response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ ok: true }));
      return;
    }

    if (pathname.startsWith("/src/_localized/")) {
      const match = pathname.match(/^\/src\/_localized\/(en)\/([a-z0-9-]+)\/(.+)$/);
      if (match) {
        const [, language, slug, file] = match;
        try {
          const bytes = await readVariantFile(slug, language, file);
          return sendText(response, mimeTypes.get(path.extname(file)) ?? "application/octet-stream", bytes);
        } catch (error) {
          if (error.code !== "ENOENT" && error.code !== "EISDIR") throw error;
        }
      }
      return sendHtml(response, 404, renderNotFoundPage("Template file not found.", { lang: "en" }));
    }

    if (pathname.startsWith("/src/")) {
      return serveStaticFile(pathname, response);
    }

    sendHtml(response, 404, renderNotFoundPage("Página não encontrada."));
  } catch (error) {
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end(`Internal server error\n${error?.message || error}`);
  }
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close(async () => {
      try { if (collector) await collector.flush(); }
      catch { process.exitCode = 1; }
    });
  });
}

server.listen(port, host, () => {
  const address = server.address();
  const localHost = host.includes(":") ? `[${host}]` : host;
  metricsOrigins.push(`http://${localHost}:${address.port}`);
  console.log(`[showcase] server running at http://${host}:${server.address().port}`);
});

function sendText(response, contentType, body) {
  response.writeHead(200, { "content-type": contentType });
  response.end(body);
}

function sendHtml(response, statusCode, html) {
  response.writeHead(statusCode, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
}

async function serveStaticFile(pathname, response) {
  const absolutePath = path.resolve(rootDir, `.${pathname}`);
  const relativeToSrc = path.relative(srcDir, absolutePath);

  if (relativeToSrc.startsWith("..") || path.isAbsolute(relativeToSrc)) {
    sendHtml(response, 403, renderNotFoundPage("Acesso negado."));
    return;
  }

  let fileStat;

  try {
    fileStat = await fs.stat(absolutePath);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      sendHtml(response, 404, renderNotFoundPage("Ficheiro não encontrado."));
      return;
    }

    throw error;
  }

  if (fileStat.isDirectory()) {
    sendHtml(response, 403, renderNotFoundPage("Diretório não pode ser servido diretamente."));
    return;
  }

  const extension = path.extname(absolutePath).toLowerCase();
  const contentType = mimeTypes.get(extension) || "application/octet-stream";

  response.writeHead(200, {
    "content-type": contentType,
    "content-length": fileStat.size,
    "x-robots-tag": "noindex",
  });

  createReadStream(absolutePath).pipe(response);
}
