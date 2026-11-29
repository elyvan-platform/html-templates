import assert from "node:assert/strict";
import test from "node:test";
import { listTemplateDirectories, renderShowcasePage, renderTemplateViewerPage } from "../scripts/showcase-lib.mjs";

import { contentLanguages } from "../scripts/localized-content.mjs";

const options = { siteUrl: "https://example.test" };
const FREE_REUSE = /gr[aá]tis|gratuit|free to (use|reuse)|royalty|uso comercial|livre de direitos/i;

test("a homepage explica a proposta de valor em PT e EN", async () => {
  const templates = await listTemplateDirectories();
  const pt = renderShowcasePage(templates, { ...options, lang: "pt-PT" });
  const en = renderShowcasePage(templates, { ...options, lang: "en" });
  for (const text of ["sem criar conta", "Personaliz", "ZIP", 'href="#catalogue"', 'id="catalogue"', "customizable-filter"]) assert.ok(pt.includes(text), text);
  for (const text of ["no account", "customis", "ZIP", 'href="#catalogue"', 'id="catalogue"']) assert.ok(en.toLowerCase().includes(text.toLowerCase()), text);
  for (const text of ["Pesquisar templates", "Todas as áreas", "Descarregar ZIP", "Saltar para o conteúdo", "Voltar à montra"]) assert.ok(!en.includes(text), text);
});

test("a reutilização gratuita só é anunciada com licença aprovada", async () => {
  const templates = await listTemplateDirectories();
  assert.ok(templates.every(template => template.reuseApproved === false));
  for (const lang of ["pt-PT", "en"]) {
    const html = renderShowcasePage(templates, { ...options, lang });
    assert.doesNotMatch(html.replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ""), FREE_REUSE);
    assert.ok(!html.includes("MIT"));
  }
  const approved = templates.map((template, index) => (index === 0 ? { ...template, reuseApproved: true } : template));
  assert.ok(renderShowcasePage(approved, { ...options, lang: "pt-PT" }).includes("licença MIT confirmada"));
  assert.ok(renderShowcasePage(approved, { ...options, lang: "en" }).includes("MIT reuse"));
});

test("cada cartão liga à página individual e os personalizáveis ao editor", async () => {
  const templates = await listTemplateDirectories();
  const pt = renderShowcasePage(templates, { ...options, lang: "pt-PT" });
  const en = renderShowcasePage(templates, { ...options, lang: "en" });
  for (const template of templates) {
    assert.ok(pt.includes(`href="/templates/${template.slug}/"`));
    assert.ok(en.includes(`href="/en/templates/${template.slug}/"`));
    assert.equal(pt.split(`data-slug="${template.slug}"`).length, 2);
    const editor = `href="/personalizar/${template.slug}/"`;
    assert.equal(pt.includes(editor), template.customizable);
    const query = contentLanguages(template.slug).includes("en") ? "?lang=en" : "";
    assert.equal(en.includes(`href="/personalizar/${template.slug}/${query}"`), template.customizable);
  }
  assert.ok(pt.includes('<div class="card-actions"><a href="/src/'));
  assert.ok(pt.includes('data-customizable="true"'));
  const cafe = templates.find(template => template.slug === "cafe-aurora");
  const viewer = renderTemplateViewerPage(templates, cafe, { ...options, lang: "en" });
  assert.match(viewer, /href="\/personalizar\/cafe-aurora\/\?lang=en" hreflang="pt-PT"/);
});

test("a homepage vazia continua a renderizar", () => {
  const html = renderShowcasePage([], { ...options });
  assert.ok(!html.includes(`id="customizable-filter"`));
});
