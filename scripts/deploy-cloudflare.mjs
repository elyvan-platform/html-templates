import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildStatic } from "./build-static.mjs";
import { resolveSiteConfig } from "./site-config.mjs";

const { siteUrl } = resolveSiteConfig({ publicBuild: true });
const { hostname } = new URL(siteUrl);
const { env, ...config } = JSON.parse(await fs.readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
const workersDev = hostname.endsWith(".workers.dev");
if (workersDev && !new RegExp(`^${config.name}\\.[a-z0-9-]+\\.workers\\.dev$`).test(hostname)) {
  throw new Error(`SITE_URL deve apontar para o URL principal workers.dev de ${config.name}.`);
}

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "cf-production-"));
try {
  await buildStatic({ outDir: path.join(tmp, "dist"), publicBuild: true, origin: siteUrl });
  const configPath = path.join(tmp, "wrangler.json");
  await fs.writeFile(configPath, JSON.stringify({
    ...config,
    workers_dev: workersDev,
    routes: workersDev ? [] : [{ pattern: hostname, custom_domain: true }],
  }));
  const result = spawnSync("npx", ["--yes", "wrangler@4", "deploy", "--config", configPath], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await fs.rm(tmp, { recursive: true, force: true });
}
