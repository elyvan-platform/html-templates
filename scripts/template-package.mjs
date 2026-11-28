import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditTemplate, listFiles, loadManifest } from "./license-audit.mjs";
import { listTemplateDirectories, srcDir } from "./showcase-lib.mjs";
import { createZip } from "./zip-lib.mjs";

// Links de volta ao catálogo (../../index.html) não existem fora do repositório; no pacote apontam para o index do template.
export const CATALOG_LINK = 'href="../../index.html"';
export const packageFileContent = (file, data) =>
  file.endsWith(".html") && data.includes(CATALOG_LINK)
    ? Buffer.from(data.toString("utf8").replaceAll(CATALOG_LINK, 'href="index.html"'))
    : data;

export const collectTemplateFiles = (slug) => listFiles(path.join(srcDir, slug));

export function renderPackageReadme(template, originalReadme, audit) {
  const parts = [
    `# ${template.name}`,
    template.description,
    `## Como abrir

- Duplo clique em \`index.html\`; ou
- servir a pasta com \`python3 -m http.server\` ou \`npx serve\` e abrir o endereço indicado.

Os recursos da demonstração são locais. As ligações para serviços externos exigem rede quando abertas.

## Licença e terceiros

- Código: ${audit.license}. Consulte o âmbito e as condições em \`LICENSE.txt\`.
- \`THIRD-PARTY.md\` identifica os componentes de terceiros e os avisos que devem acompanhar as cópias autorizadas.`,
  ].filter(Boolean);
  if (originalReadme) parts.push(`## Notas do template\n\n${originalReadme.trim()}`);
  return parts.join("\n\n") + "\n";
}

export function renderThirdParty(template, audit) {
  const lines = [`# Conteúdo de terceiros — ${template.name}`, ""];
  if (!audit.thirdParty.length) lines.push("A auditoria não identificou componentes de terceiros em distribuição.", "");
  for (const { file, holder, source, license, credit, text } of audit.thirdParty) {
    lines.push(`## ${file}`, "", credit, "", `Titular: ${holder}`, `Origem: ${source}`,
      `Licença: ${license}`, "", text.trimEnd(), "");
  }
  return lines.join("\n");
}

async function readIfExists(file) {
  try {
    return await fs.readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function buildTemplateZip(template, { manifest, audit } = {}) {
  manifest ??= await loadManifest();
  const slug = template.slug;
  audit ??= await auditTemplate(slug, { srcDir, manifest });
  if (audit.suspended) throw new Error(`Distribuição suspensa: ${slug}`);

  const generated = new Set(["README.md", "LICENSE.txt", "THIRD-PARTY.md"]);
  const entries = [];
  for (const file of audit.files) {
    if (generated.has(file) && file !== "README.md") throw new Error(`Conflito com ficheiro gerado: ${slug}/${file}`);
    if (file === "README.md") continue;
    entries.push({ name: `${slug}/${file}`, data: packageFileContent(file, await fs.readFile(path.join(srcDir, slug, file))) });
  }
  const originalReadme = await readIfExists(path.join(srcDir, slug, "README.md"));
  entries.push(
    { name: `${slug}/README.md`, data: renderPackageReadme(template, originalReadme, audit) },
    { name: `${slug}/LICENSE.txt`, data: `Template: ${template.name} (${slug})\n\n${audit.licenseText}` },
    { name: `${slug}/THIRD-PARTY.md`, data: renderThirdParty(template, audit) },
  );
  return createZip(entries);
}

export async function buildDownloads({ templates, outDir, manifest, audits }) {
  manifest ??= await loadManifest();
  await fs.mkdir(outDir, { recursive: true });
  let count = 0;
  for (const template of templates) {
    if (manifest.templates[template.slug]?.suspended) continue;
    const zip = await buildTemplateZip(template, { manifest, audit: audits?.get(template.slug) });
    await fs.writeFile(path.join(outDir, `${template.slug}.zip`), zip);
    count += 1;
  }
  return count;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const slug = process.argv[2];
  const outIndex = process.argv.indexOf("--out");
  const outDir = path.resolve(outIndex > -1 ? process.argv[outIndex + 1] : "dist/downloads");
  const templates = (await listTemplateDirectories()).filter((t) => !slug || slug.startsWith("--") || t.slug === slug);
  await buildDownloads({ templates, outDir });
  console.log(`[package] ${templates.length} ZIP(s) -> ${outDir}`);
}
