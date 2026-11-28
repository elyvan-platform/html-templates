import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  listTemplateDirectories,
  renderNotFoundPage,
  renderShowcasePage,
  renderTemplateViewerPage,
  rootDir,
  srcDir,
} from "./showcase-lib.mjs";

export async function buildStatic({ outDir = "dist" } = {}) {
  const out = path.resolve(rootDir, outDir);
  const isSameOrParent = (target) => {
    const rel = path.relative(out, target);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  };

  if (isSameOrParent(rootDir) || isSameOrParent(srcDir) || path.relative(out, srcDir) === "") {
    throw new Error(`Diretório de saída inseguro: ${out}`);
  }

  await fs.rm(out, { recursive: true, force: true });
  await fs.mkdir(out, { recursive: true });

  const templates = await listTemplateDirectories();

  await fs.writeFile(path.join(out, "index.html"), renderShowcasePage(templates));

  for (const template of templates) {
    const dir = path.join(out, "templates", template.slug);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "index.html"), renderTemplateViewerPage(templates, template));
  }

  await fs.writeFile(path.join(out, "404.html"), renderNotFoundPage("Página não encontrada."));
  await fs.writeFile(path.join(out, "health.json"), JSON.stringify({ ok: true }));

  await fs.cp(srcDir, path.join(out, "src"), {
    recursive: true,
    filter: (source) => !/\.tmp\./.test(path.basename(source)) && path.basename(source) !== ".DS_Store",
  });

  for (const template of templates) {
    if (template.thumbnail === null) {
      console.warn(`[build-static] thumbnail em falta: ${template.slug}`);
    }
  }

  console.log(`[build-static] ${templates.length} templates -> ${out}`);
  return { out, templates };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outIndex = process.argv.indexOf("--out");
  const outDir = outIndex > -1 ? process.argv[outIndex + 1] : "dist";
  buildStatic({ outDir }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
