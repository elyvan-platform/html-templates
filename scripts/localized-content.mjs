import { createHash } from "node:crypto";
import { Script } from "node:vm";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const defaultContentLanguage = "pt-PT";
const distribution = new URL("../distribution/localized/", import.meta.url);
const src = new URL("../src/", import.meta.url);
const readJson = file => JSON.parse(readFileSync(new URL(file, distribution), "utf8"));
const inventory = readJson("inventory.json");
function messageIndex(slug, file, entries) {
  const index = new Map();
  for (const [id, message] of Object.entries(entries)) {
    const source = message?.[defaultContentLanguage];
    if (typeof source !== "string" || !source.trim() || index.has(source) ||
        typeof message.en !== "string" || !message.en.trim()) {
      fail(slug, file, `invalid or duplicate message ${id}`);
    }
    index.set(source, { id, ...message });
  }
  return index;
}

const translations = new Map(Object.entries(inventory).map(([slug]) => {
  const data = readJson(`${slug}.json`);
  return [slug, {
    html: messageIndex(slug, "HTML", data.html),
    scripts: new Map(Object.entries(data.scripts).map(([file, { sha256, messages }]) =>
      [file, { sha256, messages: messageIndex(slug, file, messages) }])),
    customizer: data.customizer,
  }];
}));

export function contentLanguages(slug) {
  return Object.hasOwn(inventory, slug) ? inventory[slug].languages : [defaultContentLanguage];
}

export function templateVariant(slug, requested = defaultContentLanguage) {
  const language = contentLanguages(slug).includes(requested) ? requested : defaultContentLanguage;
  const english = language === "en";
  const root = english ? `/src/_localized/en/${slug}/` : `/src/${slug}/`;
  return {
    language, root,
    href: root + "index.html",
    download: `/downloads/${english ? "en/" : ""}${slug}.zip`,
    customizer: `/personalizar/${slug}/${english ? "?lang=en" : ""}`,
  };
}

const htmlTokens = /<!--[\s\S]*?-->|<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>|<(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+/gi;
const textAttribute = /(\b(?:alt|aria-label|placeholder|title|aria-valuetext)=")([^"]*)"/g;
const metadata = /(?:name="description"|property="og:(?:title|description)"|name="twitter:(?:title|description)")/;
const translatable = /[A-Za-zÀ-ÿ]|^0,00$/;

function visitHtml(html, visit) {
  if (/^(?:alt|aria-label|placeholder|title|aria-valuetext)="/.test(html)) {
    return html.replace(textAttribute, (_, start, value) => start + visit(value) + '"');
  }
  return html.replace(htmlTokens, token => {
    if (!token.startsWith("<")) return token.replace(/\S(?:[\s\S]*\S)?/, visit);
    if (/^<(?:!--|script\b|style\b)/i.test(token)) return token;
    const attribute = (_, start, value) => start + visit(value) + '"';
    const localized = token.replace(textAttribute, attribute);
    return metadata.test(token) ? localized.replace(/(\bcontent=")([^"]*)"/, attribute) : localized;
  });
}

function fail(slug, file, key) {
  throw new Error(`${slug} / en / ${file}: ${key}`);
}

function englishHtml(slug, file, html, visit) {
  const messages = translations.get(slug).html;
  if (!/<html\s+lang="pt-PT"/.test(html)) fail(slug, file, "missing pt-PT document language");
  return visitHtml(html, key => {
    if (!translatable.test(key)) return key;
    if (!messages.has(key)) {
      fail(slug, file, `missing or invalid content key ${JSON.stringify(key)}`);
    }
    visit?.(key);
    return messages.get(key).en;
  }).replace(/(<html\s+lang=")pt-PT"/, '$1en"');
}

function englishScript(slug, file, data, { sha256, messages }) {
  if (createHash("sha256").update(data).digest("hex") !== sha256) {
    fail(slug, file, "script changed since its localisation review");
  }
  if (!messages.size) return data;
  const text = data.toString();
  const parameters = value => (value.match(/\$\{[^{}]*\}/g) ?? []).sort().join("\n");
  for (const [key, rule] of messages) {
    if (parameters(key) !== parameters(rule.en) ||
        text.split(key).length - 1 !== rule.count || !(rule.count > 0)) {
      fail(slug, file, `invalid script translation ${rule.id}`);
    }
  }
  const keys = [...messages.keys()].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(keys.map(key => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  return Buffer.from(text.replace(pattern, key => messages.get(key).en));
}

export async function readVariantFile(slug, language, file, { packaged = false } = {}) {
  if (!contentLanguages(slug).includes(language) || !/^[a-z0-9][a-z0-9-]*$/.test(slug) ||
      !file || file.split("/").some(part => !part || part === "." || part === "..") || /[\\%?#\x00-\x1f]/.test(file)) {
    throw Object.assign(new Error("Invalid template variant or path"), { code: "ENOENT" });
  }
  const data = await readFile(new URL(`${slug}/${file.split("/").map(encodeURIComponent).join("/")}`, src));
  if (!packaged && language === defaultContentLanguage) return data;
  const messages = translations.get(slug);
  if (file.endsWith(".html")) {
    const html = language === "en" ? englishHtml(slug, file, data.toString()) : data.toString();
    const back = packaged ? path.posix.relative(path.posix.dirname(file), "index.html") : "/en/";
    return Buffer.from(html.replaceAll('href="../../index.html"', `href="${back}"`));
  }
  if (language !== "en" || !file.endsWith(".js")) return data;
  const script = messages.scripts.get(file);
  if (!script) fail(slug, file, "missing script review");
  return englishScript(slug, file, data, script);
}

export async function validateLocalizedInventory(templates, filesFor) {
  for (const [slug, entry] of Object.entries(inventory)) {
    if (!templates.some(template => template.slug === slug) || entry.defaultLanguage !== defaultContentLanguage ||
        JSON.stringify(entry.languages) !== JSON.stringify([defaultContentLanguage, "en"])) {
      fail(slug, "inventory.json", "invalid slug or published languages");
    }
    const files = await filesFor(slug);
    const pages = files.filter(file => file.endsWith(".html")).sort();
    if (JSON.stringify(pages) !== JSON.stringify([...entry.pages].sort())) fail(slug, "inventory.json", "page coverage differs");
    const used = new Set();
    for (const file of pages) {
      const html = await readVariantFile(slug, defaultContentLanguage, file);
      englishHtml(slug, file, html.toString(), key => used.add(key));
    }
    const messages = translations.get(slug);
    for (const [key, { id }] of messages.html) {
      if (!used.has(key)) fail(slug, "HTML", `unused content key ${id}`);
    }
    const scripts = files.filter(file => file.endsWith(".js"));
    const mismatch = [...scripts, ...messages.scripts.keys()]
      .find(file => scripts.includes(file) !== messages.scripts.has(file));
    if (mismatch) fail(slug, mismatch, "script coverage differs");
    for (const file of scripts) {
      const bytes = await readVariantFile(slug, "en", file);
      new Script(bytes.toString(), { filename: `${slug} / en / ${file}` });
    }
  }
}

export function localizeCustomizerManifest(manifest) {
  const { slug } = manifest;
  const messages = translations.get(slug);
  const translate = key => messages.html.get(key)?.en ?? key;
  const localized = structuredClone(manifest);
  const extras = messages.customizer ?? {};
  localized.language = "en";
  for (const field of localized.fields) {
    field.default = extras.defaults?.[field.id] ?? translate(field.default);
    for (const target of field.targets) {
      if (!target.file.endsWith(".html") || !target.find) continue;
      target.find = extras.targets?.[target.find] ?? visitHtml(target.find, translate);
      if (!target.replace) continue;
      // Translate the surrounding copy independently of the editable placeholder.
      target.replace = extras.targets?.[target.replace] ?? visitHtml(target.replace, key => {
        if (key.startsWith("{{value}}") && field.id === "page-name") {
          return translate(key.replace("{{value}}", manifest.title)).replace(manifest.title, "{{value}}");
        }
        return translate(key);
      });
    }
  }
  for (const section of localized.sections ?? []) {
    if (section.nav) section.nav = visitHtml(section.nav, translate);
    if (section.links) section.links = section.links.map(link => visitHtml(link, translate));
  }
  return localized;
}
