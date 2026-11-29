import { createHash } from "node:crypto";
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

const licensesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "distribution", "licenses");

// Problems that stop a license from being applied to a slug (MIT needs documented confirmation from the rights holder).
export function licenseProblems(entry, manifest) {
  const problems = [];
  const license = manifest.licenses?.[entry?.codeLicense];
  if (!license) return problems;
  if (license.requiresConfirmation) {
    if (!entry.rightsHolder) problems.push("licença permissiva sem rightsHolder");
    if (!/^\d{4}(-\d{4})?$/.test(entry.copyrightYear ?? "")) problems.push("licença permissiva sem copyrightYear");
    if (!entry.confirmation?.reference || !entry.confirmation?.scope) problems.push("licença permissiva sem confirmação documental (confirmation.reference e scope)");
  }
  return problems;
}

// Effective license for a slug: { id, label, labelEn, text, permissive }. Throws when the legal text is missing or incomplete.
export async function resolveLicense(manifest, slug, dir = licensesDir) {
  const entry = manifest.templates?.[slug];
  const license = manifest.licenses?.[entry?.codeLicense];
  if (!license) throw new Error(`Licença não definida para ${slug}`);
  const problems = licenseProblems(entry, manifest);
  if (problems.length) throw new Error(`${slug}: ${problems.join("; ")}`);
  let text;
  try {
    text = await fs.readFile(path.join(dir, license.file ?? license.draft), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") throw new Error(`${slug}: texto legal em falta (${license.file ?? license.draft})`);
    throw error;
  }
  if (license.requiresConfirmation) {
    text = text.replaceAll("{{holder}}", entry.rightsHolder).replaceAll("{{year}}", entry.copyrightYear);
  }
  return {
    id: entry.codeLicense,
    label: license.label,
    labelEn: license.labelEn ?? license.label,
    text,
    permissive: Boolean(license.requiresConfirmation),
    confirmation: entry.confirmation,
  };
}

// Returns { slug, files, assetHosts: [{host,name,licenseUrl,note}], fonts: [family] }; throws on any violation.
export async function auditTemplate(slug, { srcDir, manifest }) {
  const problems = [];
  const entry = manifest.templates?.[slug];
  if (!entry?.codeLicense) problems.push("sem codeLicense no manifesto");
  else if (!manifest.licenses?.[entry.codeLicense]) problems.push(`licença desconhecida: ${entry.codeLicense}`);
  else problems.push(...licenseProblems(entry, manifest));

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

  const bundled = [];
  for (const { file, sha256, credits } of entry?.bundledComponents ?? []) {
    const digest = files.includes(file)
      ? createHash("sha256").update(await fs.readFile(path.join(root, file))).digest("hex")
      : null;
    if (!digest || digest !== sha256 || !credits?.length) {
      problems.push(`componente incluído sem integridade ou créditos: ${file}`);
      continue;
    }
    for (const credit of credits) {
      const { name, source, license, licenseFile, noticeFile } = credit;
      if (!name || !source || !license || !licenseFile ||
          [licenseFile, noticeFile].some(value => value && path.basename(value) !== value)) {
        problems.push(`créditos incompletos: ${file}`);
        continue;
      }
      const read = filename => fs.readFile(new URL(`../distribution/recipes/${filename}`, import.meta.url), "utf8");
      bundled.push({
        file, name, source, license, legalText: await read(licenseFile),
        notice: noticeFile ? await read(noticeFile) : "",
      });
    }
  }

  if (problems.length) throw new Error(`Auditoria de licenças falhou para ${slug}:\n- ${problems.join("\n- ")}`);
  return { slug, files, bundled, assetHosts: [...assetHosts.values()], fonts: [...fonts].sort() };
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
  for (const slug of Object.keys(manifest.templates ?? {})) {
    if (!results.has(slug)) errors.push(`manifesto refere template inexistente: ${slug}`);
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
