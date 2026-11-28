import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const distributionDir = new URL("../distribution/", import.meta.url);
const scannedExtensions = new Set([".html", ".css", ".js", ".svg"]);
const evaluation = "todos-os-direitos-reservados";
export const isExcluded = (name) => /\.tmp\./.test(name) || name === ".DS_Store";

export async function loadManifest(file = new URL("manifest.json", distributionDir)) {
  return JSON.parse(await fs.readFile(file, "utf8"));
}

export async function listFiles(dir, base = dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (isExcluded(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(full, base)));
    else if (entry.isFile()) files.push(path.relative(base, full).split(path.sep).join("/"));
    else throw new Error(`Tipo de ficheiro inesperado: ${full}`);
  }
  return files.sort();
}

async function checkInventory(dir, inventory, context) {
  const files = await listFiles(dir);
  const actual = new Set(files);
  for (const file of Object.keys(inventory ?? {})) {
    if (!actual.has(file)) throw new Error(`Ficha órfã: ${context}/${file}`);
  }
  const contents = new Map(await Promise.all(files.map(async (file) => {
    const data = await fs.readFile(path.join(dir, file));
    if (!inventory?.[file]) throw new Error(`Ficheiro não declarado: ${context}/${file}`);
    if (createHash("sha256").update(data).digest("hex") !== inventory[file]) {
      throw new Error(`Revisão de proveniência necessária: ${context}/${file}`);
    }
    return [file, data];
  })));
  return contents;
}

async function legalText(licensesDir, file) {
  if (!file || path.basename(file) !== file) throw new Error("Caminho de texto legal inválido");
  const text = await fs.readFile(path.join(licensesDir, file), "utf8");
  if (!text.trim()) throw new Error(`Texto legal vazio: ${file}`);
  return text;
}

export async function auditTemplate(slug, { srcDir, manifest, licensesDir = fileURLToPath(new URL("licenses/", distributionDir)) }) {
  const entry = manifest.templates?.[slug];
  const license = manifest.licenses?.[entry?.codeLicense];
  if (!license) throw new Error(`codeLicense desconhecida para ${slug}`);
  if (typeof entry.suspended !== "boolean") throw new Error(`Estado de distribuição em falta: ${slug}`);
  if (entry.suspended) return { slug, suspended: true };

  const contents = await checkInventory(path.join(srcDir, slug), entry.files, slug);
  const files = [...contents.keys()];
  const thirdParty = [];
  for (const [file, asset] of Object.entries(entry.assets ?? {})) {
    if (!contents.has(file)) throw new Error(`Ficha de asset órfã: ${slug}/${file}`);
    if (!asset.source || !asset.holder || !asset.license || !asset.proof || !asset.credit || asset.redistributable !== true) {
      throw new Error(`Asset sem prova de redistribuição: ${slug}/${file}`);
    }
    thirdParty.push({ file, ...asset, text: await legalText(licensesDir, asset.notice) });
  }

  let licenseText = await legalText(licensesDir, license.file);
  if (entry.codeLicense === "MIT") {
    const grant = entry.grant;
    const scope = new Set(grant?.files);
    if (!grant?.holder?.trim() || !grant?.copyright?.trim() || !grant?.proof?.trim() ||
        !scope.size || scope.size !== grant.files.length ||
        [...scope].some(file => !contents.has(file) || entry.assets?.[file] || !/\.(html|css|js)$/.test(file))) {
      throw new Error(`MIT sem confirmação e âmbito válidos: ${slug}`);
    }
    if (!licenseText.includes("[COPYRIGHT]")) throw new Error("Minuta MIT sem campo de copyright");
    licenseText = `MIT — ${grant.holder}\nÂmbito confirmado (${grant.proof}):\n${[...scope].map(file => `- ${file}`).join("\n")}\n\n` +
      licenseText.replace("[COPYRIGHT]", () => grant.copyright) +
      "\nPara os restantes ficheiros próprios aplica-se o aviso de avaliação:\n\n" +
      await legalText(licensesDir, manifest.licenses[evaluation]?.file);
  } else if (entry.codeLicense !== evaluation || entry.grant) {
    throw new Error(`Decisão de licença incoerente: ${slug}`);
  }

  for (const [file, data] of contents) {
    const ext = path.extname(file).toLowerCase();
    if (!scannedExtensions.has(ext) && ext !== ".md" && !entry.assets?.[file]) {
      throw new Error(`Asset não declarado: ${slug}/${file}`);
    }
    const text = data.toString("utf8");
    if (ext === ".md" && /licen[çcs]/i.test(text) && /uso comercial permitido|\bMIT\b|\blivre\b/i.test(text) &&
        entry.licenseClaimReviewed !== true) {
      throw new Error(`Declaração de licença não revista: ${slug}/${file}`);
    }
    if (!scannedExtensions.has(ext)) continue;
    // The inventory pins embedded and dynamic content. This separate check keeps
    // network resources out even if a changed file has already been inventoried.
    const references = text.replace(/<(?:a|area)\b[^>]*\shref\s*=\s*(["'])(https?:\/\/[^"']+)\1/gi, (tag, _, href) => {
      const host = new URL(href).hostname;
      return manifest.remoteHosts?.[host]?.category === "link" ? tag.replace(href, "#") : tag;
    }).replace(/(["'])http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink)\1/g, '""');
    if (/(?:https?:\/\/|(?:["'`=(]|url\(\s*)\/\/[^/\s])/i.test(references)) {
      throw new Error(`Referência de rede não autorizada (host desconhecido ou recurso carregado): ${slug}/${file}`);
    }
  }

  return { slug, files, license: license.label, licenseText, thirdParty };
}

export async function auditAll({ srcDir = path.join(process.cwd(), "src"), manifest } = {}) {
  manifest ??= await loadManifest();
  const results = new Map();
  const srcFolders = await fs.readdir(srcDir, { withFileTypes: true });
  for (const folder of srcFolders) {
    if (folder.name === "_thumbnails" || isExcluded(folder.name)) continue;
    if (!folder.isDirectory() || !Object.hasOwn(manifest.templates, folder.name)) {
      throw new Error(`Entrada de src sem ficha: ${folder.name}`);
    }
  }
  for (const slug of Object.keys(manifest.templates)) {
    if (!srcFolders.some(folder => folder.isDirectory() && folder.name === slug)) throw new Error(`Template órfão: ${slug}`);
    const audit = await auditTemplate(slug, { srcDir, manifest });
    if (!audit.suspended && !audit.files.includes("index.html")) throw new Error(`Template sem index.html: ${slug}`);
    results.set(slug, audit);
  }
  const thumbnails = await checkInventory(path.join(srcDir, "_thumbnails"), manifest.thumbnails, "_thumbnails");
  for (const file of thumbnails.keys()) {
    const slug = file.match(/^(.+)-(?:480|960)\.(?:avif|jpg|webp)$/)?.[1];
    if (file !== "manifest.json" && !results.has(slug)) throw new Error(`Miniatura órfã: ${file}`);
  }
  const customizers = await checkInventory(fileURLToPath(new URL("customizer/", distributionDir)), manifest.customizers, "customizer");
  for (const [file, content] of customizers) {
    const { slug } = JSON.parse(content);
    if (file !== `${slug}.json` || !results.has(slug)) throw new Error(`Personalizador órfão: ${file}`);
  }
  return results;
}

export function isPublicSource(relative, manifest) {
  const segments = relative.split(path.sep);
  if (segments.some(isExcluded)) return false;
  const [directory, file] = segments;
  if (directory !== "_thumbnails") return manifest.templates[directory]?.suspended === false;
  if (segments.length === 2 && file === "manifest.json") return true;
  const slug = file?.match(/^(.+)-(?:480|960)\.(?:avif|jpg|webp)$/)?.[1];
  return Boolean(segments.length === 2 && slug && manifest.templates[slug]?.suspended === false);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  auditAll().then((r) => console.log(`[license-audit] ${r.size} templates OK`), (e) => {
    console.error(e.message);
    process.exit(1);
  });
}
