import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CODE_EXTENSIONS = new Set([".html", ".css", ".js", ".md", ".svg"]);
const URL_SCANNED = new Set([".html", ".css", ".js", ".svg"]);
const GRANT_TERMS = /uso comercial permitido|\bMIT\b|\blivre\b/i;

export const isExcluded = (name) => /\.tmp\./.test(name) || name === ".DS_Store";

export async function loadManifest(file = path.join(process.cwd(), "distribution", "manifest.json")) {
  return JSON.parse(await fs.readFile(file, "utf8"));
}

export async function listFiles(dir, base = dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (isExcluded(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(full, base)));
    else files.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return files.sort();
}

// Returns { slug, files, assetHosts: [{host,name,licenseUrl,note}], fonts: [family] }; throws on any violation.
export async function auditTemplate(slug, { srcDir, manifest }) {
  const problems = [];
  const entry = manifest.templates?.[slug];
  if (!entry?.codeLicense) problems.push("sem codeLicense no manifesto");
  else if (!manifest.licenses?.[entry.codeLicense]) problems.push(`licença desconhecida: ${entry.codeLicense}`);

  const root = path.join(srcDir, slug);
  const files = await listFiles(root);
  const assetHosts = new Map();
  const fonts = new Set();

  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (!CODE_EXTENSIONS.has(ext)) {
      const declared = entry?.assets?.[file];
      if (!declared || !declared.source || !declared.license || declared.redistributable !== true) {
        problems.push(`asset não declarado/redistribuível: ${file}`);
      }
      continue;
    }
    const text = await fs.readFile(path.join(root, file), "utf8");
    const declared = entry?.assets?.[file]?.redistributable === true;

    if (ext === ".md" && /licen/i.test(text) && GRANT_TERMS.test(text) && !entry?.licenseClaimReviewed) {
      problems.push(`README com declaração de licença não revista: ${file}`);
    }
    if (ext === ".svg" && !declared) {
      if (/<image\b[^>]*(href|src)=["'](https?:|data:)/i.test(text)) problems.push(`SVG com imagem externa/embebida: ${file}`);
      if (/@font-face/i.test(text)) problems.push(`SVG com @font-face: ${file}`);
    }
    if (!URL_SCANNED.has(ext)) continue;

    for (const match of text.matchAll(/https?:\/\/([^/"'\s)>`\\?#:]+)([^\s"'`)>]*)/gi)) {
      const host = match[1].toLowerCase();
      const info = manifest.remoteHosts?.[host];
      if (!info) {
        problems.push(`host desconhecido ${host} em ${file}`);
        continue;
      }
      if (info.category === "asset") assetHosts.set(host, { host, ...info });
      if (/^fonts\.googleapis\.com$/.test(host)) {
        for (const fam of match[2].matchAll(/[?&;]family=([^&:;@"']+)/g)) {
          fonts.add(decodeURIComponent(fam[1].replace(/\+/g, " ")));
        }
      }
    }
  }

  if (problems.length) throw new Error(`Auditoria de licenças falhou para ${slug}:\n- ${problems.join("\n- ")}`);
  return { slug, files, assetHosts: [...assetHosts.values()], fonts: [...fonts].sort() };
}

export async function auditAll({ srcDir = path.join(process.cwd(), "src"), manifest } = {}) {
  manifest ??= await loadManifest();
  const results = new Map();
  const errors = [];
  for (const entry of await fs.readdir(srcDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    try {
      await fs.access(path.join(srcDir, entry.name, "index.html"));
    } catch {
      continue;
    }
    try {
      results.set(entry.name, await auditTemplate(entry.name, { srcDir, manifest }));
    } catch (error) {
      errors.push(error.message);
    }
  }
  if (errors.length) throw new Error(errors.join("\n"));
  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  auditAll().then((r) => console.log(`[license-audit] ${r.size} templates OK`), (e) => {
    console.error(e.message);
    process.exit(1);
  });
}
