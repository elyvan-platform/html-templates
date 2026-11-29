import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkAssetLimits } from "./build-static.mjs";
import { renderRobots, rootDir } from "./showcase-lib.mjs";
import { resolveSiteConfig } from "./site-config.mjs";

const configPath = path.join(rootDir, "wrangler.jsonc");

export async function readWranglerConfig() {
  return JSON.parse(await fs.readFile(configPath, "utf8"));
}

export function effectiveConfig(config, { env } = {}) {
  if (!env) return config;
  const target = config.env?.[env];
  if (!target) throw new Error(`Ambiente Wrangler em falta: ${env}.`);
  return {
    assets: config.assets,
    compatibility_date: config.compatibility_date,
    ...target,
  };
}

export function validateDeployTarget(config, siteUrl) {
  const { hostname } = new URL(siteUrl);
  if (hostname.endsWith(".workers.dev")) {
    const [worker, subdomain, ...suffix] = hostname.split(".");
    if (worker !== config.name || !/^[a-z0-9-]+$/.test(subdomain) || suffix.join(".") !== "workers.dev"
        || config.workers_dev !== true || config.preview_urls !== false) {
      throw new Error(`${hostname}: a configuração deve apontar para o Worker ${config.name}, com workers_dev ativo e preview_urls desativado.`);
    }
  } else if (!config.routes?.some((route) => route.custom_domain === true && route.pattern === hostname)) {
    throw new Error(`${hostname}: falta uma rota custom_domain no wrangler.jsonc.`);
  }
}

export function validatePreviewTarget(config) {
  const preview = effectiveConfig(config, { env: "preview" });
  if (!preview.name || preview.name === config.name || preview.workers_dev !== true || preview.preview_urls !== true) {
    throw new Error("O ambiente preview exige um Worker separado com workers_dev e preview_urls ativos.");
  }
}

export async function verifyArtifact(dir, { mode, siteUrl }) {
  const allowIndexing = mode === "public";
  const read = (file) => fs.readFile(path.join(dir, file), "utf8");

  try {
    const [robots, html, sitemap, downloads, customizer] = await Promise.all([
      read("robots.txt"), read("index.html"), read("sitemap.xml"),
      fs.readdir(path.join(dir, "downloads"), { withFileTypes: true }),
      fs.stat(path.join(dir, "personalizar")),
      ...["health.json", "_headers", "_redirects", "404.html"].map(read),
    ]);
    if (robots !== renderRobots({ siteUrl, allowIndexing })
        || (allowIndexing && (!html.includes(`rel="canonical" href="${siteUrl}/"`)
          || !html.includes('<meta name="robots" content="index,follow">')
          || !sitemap.includes(`<loc>${siteUrl}/</loc>`)))
        || (!allowIndexing && !html.includes('<meta name="robots" content="noindex">'))
        || !downloads.some((entry) => entry.isFile() && entry.name.endsWith(".zip"))
        || !customizer.isDirectory()) {
      throw new Error("Metadados ou assets incompatíveis com o destino.");
    }
    await checkAssetLimits(dir);
  } catch (error) {
    throw new Error(`Artefacto inválido para ${mode} em ${dir}. Execute npm run build no modo correto. ${error.message}`, { cause: error });
  }
}

async function main(args) {
  if (args.some((arg) => !["--preview", "--dry-run"].includes(arg))) {
    throw new Error("Uso: node scripts/deploy-cloudflare.mjs [--preview] [--dry-run]");
  }
  const preview = args.includes("--preview");
  const dryRun = args.includes("--dry-run");
  const config = await readWranglerConfig();
  const target = effectiveConfig(config, { env: preview ? "preview" : undefined });
  let siteUrl;
  if (preview) {
    validatePreviewTarget(config);
  } else {
    if (!process.env.SITE_URL?.trim()) throw new Error("Defina SITE_URL nas Build variables do Workers Builds ou no ambiente local.");
    ({ siteUrl } = resolveSiteConfig({ publicBuild: true }));
    validateDeployTarget(target, siteUrl);
  }
  await verifyArtifact(path.resolve(rootDir, target.assets.directory), { mode: preview ? "preview" : "public", siteUrl });
  if (preview && dryRun) {
    console.log("Configuração e artefacto de preview validados.");
    return;
  }
  const command = preview ? ["versions", "upload", "--env", "preview"] : ["deploy", "--env", ""];
  if (dryRun) command.push("--dry-run");
  const result = spawnSync("npx", ["--yes", "wrangler@4", ...command, "--config", configPath], {
    cwd: rootDir,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
