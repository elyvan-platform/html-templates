import { fileURLToPath } from "node:url";
import { buildStatic } from "./build-static.mjs";
import { resolveMetricsConfig } from "./metrics/config.mjs";
import { resolveSiteConfig } from "./site-config.mjs";

export function resolveBuildMode(env) {
  const { CF_BUILD_MODE, WORKERS_CI_BRANCH, PRODUCTION_BRANCH = "main" } = env;
  if (CF_BUILD_MODE !== undefined && CF_BUILD_MODE !== "preview") {
    throw new Error("CF_BUILD_MODE deve ser preview ou ficar por definir.");
  }
  if (CF_BUILD_MODE === "preview" || (WORKERS_CI_BRANCH && WORKERS_CI_BRANCH !== PRODUCTION_BRANCH)) {
    return "preview";
  }
  return "public";
}

async function main() {
  const mode = resolveBuildMode(process.env);
  const publicBuild = mode === "public";
  let seo;
  try {
    seo = resolveSiteConfig({ publicBuild });
  } catch (error) {
    throw new Error(error.message + " Defina SITE_URL nas Build variables, use CF_BUILD_MODE=preview para um preview local ou npm run build:catalogue para atualizar o catálogo.");
  }
  console.log(`Build Cloudflare (${mode}): ${seo.siteUrl}`);
  // Previews nunca medem, para não poluir os dados; em produção só com variáveis explícitas.
  const metrics = publicBuild ? resolveMetricsConfig(process.env) : { enabled: false };
  if (metrics.enabled) console.log(`Medição ativa: endpoint=${metrics.endpoint ?? "—"} cf=${metrics.cfToken ? "sim" : "não"}`);
  await buildStatic({ publicBuild, metrics });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
