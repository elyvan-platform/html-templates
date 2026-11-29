import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditTemplate, listFiles, loadManifest, resolveLicense } from "./license-audit.mjs";
import { listTemplateDirectories, rootDir, srcDir } from "./showcase-lib.mjs";
import { contentLanguages, defaultContentLanguage, readVariantFile } from "./localized-content.mjs";
import { templateDescription } from "./showcase/i18n.mjs";
import { createZip } from "./zip-lib.mjs";

// Links de volta ao catálogo (../../index.html) não existem fora do repositório; no pacote apontam para o index do template.
export const CATALOG_LINK = 'href="../../index.html"';
export const packageFileContent = (file, data) =>
  file.endsWith(".html") && data.includes(CATALOG_LINK)
    ? Buffer.from(data.toString("utf8").replaceAll(CATALOG_LINK, 'href="index.html"'))
    : data;

export const collectTemplateFiles = (slug) => listFiles(path.join(srcDir, slug));

export function renderPackageReadme(template, originalReadme, license, audit) {
  const parts = [
    `# ${template.name}`,
    template.description,
    `## Como abrir

- Duplo clique em \`index.html\`; ou
- servir a pasta com \`python3 -m http.server\` ou \`npx serve\` e abrir o endereço indicado.

${audit?.assetHosts.length === 0 ? "Os recursos incluídos funcionam offline." : "Os recursos remotos precisam de ligação à rede."}

## Licença e terceiros

- \`LICENSE.txt\`: ${
      license?.permissive
        ? "licença MIT do código próprio deste template (não abrange fotografias, fontes nem outros componentes de terceiros)"
        : "todos os direitos reservados; é permitido descarregar e abrir localmente para avaliação, sem direito de redistribuição ou uso comercial"
    }.
- \`THIRD-PARTY.md\`: conteúdo de terceiros usado e respetivas licenças.`,
  ].filter(Boolean);
  if (originalReadme) parts.push(`## Notas do template\n\n${originalReadme.trim()}`);
  return parts.join("\n\n") + "\n";
}

export function renderThirdParty(template, audit, license) {
  const lines = [
    `# Conteúdo de terceiros — ${template.name}`,
    "",
    ...(license?.permissive ? [`A licença MIT (\`LICENSE.txt\`) cobre apenas o código próprio. Confirmação do titular: ${license.confirmation.reference} (${license.confirmation.scope}).`, ""] : []),
    ...(audit.assetHosts.length ? ["Os recursos remotos abaixo são carregados por URL. Substitua-os por conteúdo com licença adequada antes de publicar.", ""] : []),
  ];
  if (!audit.assetHosts.length) lines.push("Este template não carrega fotografias nem fontes de terceiros.", "");
  for (const host of audit.assetHosts) {
    lines.push(`## ${host.name} (${host.host})`, "", `Licença: ${host.licenseUrl}`, "");
    if (host.host === "images.unsplash.com") {
      lines.push(
        "As fotografias são do Unsplash. Segundo a licença do Unsplash, não pode vender a foto sem a modificar nem montar um serviço concorrente. Recomenda-se substituir as fotografias pelas suas.",
        "",
      );
    } else if (host.note) lines.push(host.note, "");
  }
  if (audit.fonts.length) {
    lines.push("## Famílias Google Fonts usadas", "");
    for (const family of audit.fonts) {
      lines.push(`- ${family}: consultar a licença em https://fonts.google.com/specimen/${encodeURIComponent(family).replace(/%20/g, "+")}/license`);
    }
    lines.push("");
  }
  for (const { file, name, source, license, legalText, notice } of audit.bundled ?? []) {
    lines.push(`## ${name}`, "", `Incluído em \`${file}\` · ${license}`, "", source, "", legalText.trim(), "");
    if (notice) lines.push(notice.trim(), "");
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

export async function buildTemplateZip(template, { manifest, audit, language = defaultContentLanguage } = {}) {
  manifest ??= await loadManifest();
  const slug = template.slug;
  audit ??= await auditTemplate(slug, { srcDir, manifest });
  const license = await resolveLicense(manifest, slug, path.join(rootDir, "distribution", "licenses"));

  const generated = new Set(["README.md", "LICENSE.txt", "THIRD-PARTY.md"]);
  const entries = [];
  for (const file of audit.files) {
    if (generated.has(file) && file !== "README.md") throw new Error(`Conflito com ficheiro gerado: ${slug}/${file}`);
    if (file === "README.md") continue;
    entries.push({ name: `${slug}/${file}`, data: await readVariantFile(slug, language, file, { packaged: true }) });
  }
  const originalReadme = await readIfExists(path.join(srcDir, slug, "README.md"));
  entries.push(
    { name: `${slug}/README.md`, data: language === "en" ? renderEnglishReadme(template, license, audit) : renderPackageReadme(template, originalReadme, license, audit) },
    { name: `${slug}/LICENSE.txt`, data: `Template: ${template.name} (${slug})\n\n${license.text}` },
    { name: `${slug}/THIRD-PARTY.md`, data: renderThirdParty(template, audit, license) },
  );
  return createZip(entries);
}

function renderEnglishReadme(template, license, audit) {
  const rights = license.permissive
    ? "The MIT licence covers the template's own code. See THIRD-PARTY.md for asset credits and licences."
    : "The template is available for local evaluation. See LICENSE.txt for the terms and THIRD-PARTY.md for asset credits and licences.";
  return `# ${template.name}

${templateDescription(template, "en").text}

## Open the template

Double-click \`index.html\`, or serve this directory with \`python3 -m http.server\` or \`npx serve\` and open the address shown.

${audit.assetHosts.length ? "Remote resources require an internet connection." : "The included resources work offline."}

## Licence and credits

${rights}
`;
}

export async function buildDownloads({ templates, outDir, manifest, audits }) {
  manifest ??= await loadManifest();
  await fs.mkdir(outDir, { recursive: true });
  let count = 0;
  for (const template of templates) {
    for (const language of contentLanguages(template.slug)) {
      const zip = await buildTemplateZip(template, { manifest, audit: audits?.get(template.slug), language });
      const dir = language === "en" ? path.join(outDir, "en") : outDir;
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, `${template.slug}.zip`), zip);
      count++;
    }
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
