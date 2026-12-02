import { templateVariant } from "../scripts/localized-content.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { catalog, supportedSlugs, validateManifest } from "../scripts/customizer-catalog.mjs";
import { verifyCatalog } from "../scripts/generate-customizer.mjs";
import { buildStatic } from "../scripts/build-static.mjs";
import { customizerModules, loadCustomizerManifests, renderCustomizerPage } from "../scripts/customizer-page.mjs";
import { applyCustomization, exportConfig, packageCustomization } from "../scripts/customizer/apply.mjs";
import { readConfig, validateConfig, validateImage } from "../scripts/customizer/fields.mjs";
import { listTemplateDirectories } from "../scripts/showcase-lib.mjs";
import { buildTemplateZip } from "../scripts/template-package.mjs";
import { readZip } from "../scripts/zip-lib.mjs";

const manifests = await loadCustomizerManifests();
const templates = await listTemplateDirectories();

test("o inventário e os manifestos gerados correspondem aos ZIPs originais", async () => {
  assert.equal((await verifyCatalog()).length, 49);
  assert.throws(() => validateManifest({ slug: "invalid", schemaVersion: 1 }, "invalid"), /Manifesto inválido/);
  const manifest = manifests.get("cafe-aurora");
  const files = unpack(await buildTemplateZip(templates.find(item => item.slug === manifest.slug)), manifest.slug);
  const ambiguous = new Map(files).set("index.html", Buffer.concat([files.get("index.html"), files.get("index.html")]));
  assert.throws(() => applyCustomization({ manifest, files: ambiguous, values: {} }), /Âncora inválida/);
  files.delete("assets/style.css");
  assert.throws(() => applyCustomization({ manifest, files, values: {} }), /Ficheiro em falta/);
});
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQsVUCAAEkAIzQr3usAAAAAElFTkSuQmCC", "base64");
const unpack = (zip, slug) => new Map(readZip(zip).map(({ name, data }) => {
  assert.ok(name.startsWith(`${slug}/`), name);
  return [name.slice(slug.length + 1), data];
}));

test("manifestos: âncoras e valores originais preservam os ficheiros empacotados", async () => {
  assert.deepEqual(new Set(manifests.keys()), supportedSlugs);
  for (const [slug, manifest] of manifests) {
    const template = templates.find(item => item.slug === slug);
    assert.ok(template?.customizable);
    assert.equal(manifest.schemaVersion, 1);
    const files = unpack(await buildTemplateZip(template), slug);
    const ids = new Set(manifest.fields.map(field => field.id));
    assert.equal(ids.size, manifest.fields.length);
    for (const field of manifest.fields) {
      assert.match(field.id, /^[a-z][a-z0-9-]*$/);
      assert.ok(["text", "tel", "url", "email", "color", "image"].includes(field.type));
      assert.equal(typeof field.label, "string");
      assert.equal(typeof field.default, "string");
      assert.ok(field.targets.length);
      if (field.altField) assert.ok(ids.has(field.altField));
      if (field.type === "image") assert.ok(field.maxBytes > 0);
      for (const target of field.targets) {
        assert.ok((manifest.pages ?? ["index.html"]).includes(target.file) || target.file.endsWith(".css"));
        if (field.type === "url") assert.equal(target.replace, 'href="{{value}}"');
        if (target.cssVar) assert.equal(field.type, "color");
        if (target.find && target.file.endsWith(".html")) {
          const html = files.get(target.file).toString();
          const excluded = [...html.matchAll(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi)];
          let start = html.indexOf(target.find);
          while (start !== -1) {
            assert.ok(excluded.every(match => start + target.find.length <= match.index ||
              start >= match.index + match[0].length), target.find);
            start = html.indexOf(target.find, start + 1);
          }
        }
      }
    }
    for (const { fg, bg, min } of manifest.contrast) {
      for (const color of [fg, bg]) {
        assert.ok(/^#[a-f0-9]{6}$/i.test(color) || manifest.fields.some(field => field.id === color && field.type === "color"));
      }
      assert.ok(min >= 3);
    }
    const { values, errors } = validateConfig(manifest, {});
    assert.deepEqual(errors, [], slug);
    assert.deepEqual(applyCustomization({ manifest, files, values }), files, slug);
  }
});

test("validação rejeita dados inválidos e normaliza valores válidos", () => {
  const cafe = manifests.get("cafe-aurora");
  const farm = manifests.get("farmacia-do-jardim");
  for (const [manifest, field, value] of [
    [cafe, "email", "sem-arroba"],
    [farm, "phone", "123abc"],
    [farm, "phone", "1-2 .."],
    [cafe, "map", "javascript:alert(1)"],
    [cafe, "map", "data:text/html,ola"],
    [cafe, "ink", "red"],
    [cafe, "ink", "#fff;}"],
    [cafe, "ink", "#f6f2e8"],
    [cafe, "name", "a".repeat(61)],
    [cafe, "name", "Nome\n"],
    [cafe, "name", "\u0000Nome"],
    [cafe, "name", "\uD800"],
    [cafe, "name", 123],
  ]) {
    assert.ok(validateConfig(manifest, { [field]: value }).errors.some(error => error.field === field), field);
  }
  assert.match(validateConfig(cafe, { ink: "#f6f2e8" }).errors[0].message, /1\.00:1/);
  assert.equal(validateConfig(cafe, { name: "  Cafe\u0301\tNovo ", ink: "#223344" }).values.name, "Café Novo");
  const imageField = cafe.fields.find(field => field.id === "about-image");
  assert.throws(() => validateImage(imageField, Buffer.from("<svg/>")), /PNG, JPEG ou WebP/);
  assert.throws(() => validateImage(imageField, Buffer.alloc(imageField.maxBytes + 1)), /limite/);
  const assets = new Map([[imageField.id, validateImage(imageField, png)]]);
  assert.equal(validateConfig(cafe, { "about-alt": "" }, assets).errors[0].field, "about-alt");
  assert.equal(validateConfig(cafe, {}, assets).errors[0].field, "about-alt");
  assert.deepEqual(validateConfig(cafe, { "about-alt": "" }).errors, []);
  assert.deepEqual(validateConfig(cafe, { "about-alt": "Uma chávena" }, assets).errors, []);
  assert.throws(() => readConfig(cafe, { schemaVersion: 0, template: cafe.slug }), /incompatível/);
  assert.throws(() => readConfig(cafe, { schemaVersion: 1, template: farm.slug }), /incompatível/);
  const config = JSON.parse(exportConfig(cafe, { name: "Novo", unknown: true }, assets));
  assert.deepEqual(readConfig(cafe, config), { values: { name: "Novo" }, images: ["about-image"], unknown: true });
});

test("Recipe: versão, capacidade e chaves permitidas no roundtrip JSON", () => {
  const manifest = manifests.get("traco-remodelacoes");
  const recipe = { id: "construction-estimator", version: 1, enabled: false,
    fields: { width: 7.25, customer: '"</script>' }, parameters: { standardRate: "12.55" },
    labels: { "pt-PT": { action: 'Calcular "</script>"' }, en: { action: "Calculate now" } } };
  const config = JSON.parse(exportConfig(manifest, {}, new Map(), undefined, undefined, recipe));
  assert.deepEqual(readConfig(manifest, config).recipe, recipe);
  const old = JSON.parse(exportConfig(manifest, {}, new Map()));
  assert.equal(Object.hasOwn(readConfig(manifest, old), "recipe"), false);
  for (const invalid of [
    null, undefined, { ...recipe, version: 2 }, { ...recipe, enabled: "false" },
    { ...recipe, fields: { width: 1001 } }, { ...recipe, fields: { length: 1.001 } },
    { ...recipe, fields: { finish: "constructor" } }, { ...recipe, fields: { customer: "" } },
    { ...recipe, fields: { width: 4, extra: 5 } },
    { ...recipe, parameters: { standardRate: 12.55 } }, { ...recipe, parameters: { vatRateBp: -1 } },
    { ...recipe, parameters: { standardRate: "12.55\n" } }, { ...recipe, parameters: { unit: "m" } },
    { ...recipe, parameters: { globalDiscountBp: 10001 } }, { ...recipe, parameters: { globalDiscountBp: null } },
    { ...recipe, labels: { en: { action: "a".repeat(121) } } },
    { ...recipe, labels: JSON.parse('{"en":{"__proto__":"bad"}}') },
    { ...recipe, fields: { source: "return 7" } },
  ]) assert.throws(() => readConfig(manifest, { ...config, recipe: invalid }), /Recipe|Use/);
  const other = manifests.get("beiral-caleiros");
  assert.throws(() => readConfig(other, { ...config, template: other.slug }), /Recipe/);
});

test("Recipe desativada mantém o contacto, a configuração e as licenças no ZIP", async () => {
  const manifest = manifests.get("traco-remodelacoes");
  const files = unpack(await buildTemplateZip(templates.find(item => item.slug === manifest.slug)), manifest.slug);
  const recipe = { id: "construction-estimator", version: 1, enabled: false,
    fields: { customer: '"</script>' }, parameters: { standardRate: "12.55" }, labels: {} };
  const assets = new Map();
  const { values } = validateConfig(manifest, {});
  const entries = packageCustomization({ manifest, files, values, assets, recipe });
  const result = new Map(entries.map(({ name, data }) => [name.slice(manifest.slug.length + 1), Buffer.from(data)]));
  const html = result.get("index.html").toString();
  assert.match(html, /id="estimativa"/);
  assert.match(html, /<fieldset disabled hidden>/);
  assert.match(html, /<a href="#contactos">Contactar para pedir orçamento<\/a>/);
  const mapping = html.match(/id="estimate-config">([^<]+)<\/script>/)?.[1];
  assert.ok(mapping?.includes(String.raw`\u003c/script>`));
  assert.equal(JSON.parse(mapping).constants.customer, recipe.fields.customer);
  assert.deepEqual(JSON.parse(result.get("personalizacao.json")).recipe, recipe);
  for (const name of ["LICENSE.txt", "THIRD-PARTY.md", "assets/blocks-recipes.js"]) {
    assert.deepEqual(result.get(name), files.get(name));
  }

  // The shipped Traço uses a fixed layout. Exercise the same anchors with
  // a section manifest so recipe edits stay inside their section when moved.
  const movable = { ...manifest, sections: [
    { id: "servicos", label: "Serviços", start: '<section class="wrap" id="servicos" tabindex="-1">' },
    { id: "estimativa", label: "Estimativa", start: '<section class="wrap split" id="estimativa" tabindex="-1">',
      optional: true, nav: '<a href="#estimativa">Estimativa</a>' },
  ] };
  const layout = { order: ["estimativa", "servicos"], hidden: ["estimativa"], variants: {} };
  const apply = (enabled, layout) => Buffer.from(applyCustomization({
    manifest: movable, files, values, recipe: { ...recipe, enabled }, layout,
  }).get("index.html")).toString();
  const hidden = apply(true, layout);
  assert.ok(!hidden.includes('id="estimate-form"') && !hidden.includes('href="#estimativa"'));
  const restored = apply(true, { ...layout, hidden: [] });
  assert.ok(restored.indexOf('id="estimate-form"') < restored.indexOf('id="servicos"'));
  assert.ok(!restored.includes("<fieldset disabled hidden>"));
});

test("substituições são escapadas e não voltam a ser pesquisadas", async () => {
  const manifest = manifests.get("cafe-aurora");
  const files = unpack(await buildTemplateZip(templates.find(item => item.slug === manifest.slug)), manifest.slug);
  const { values, errors } = validateConfig(manifest, {
    name: '"><script>alert(1)</script>$&$1 ola@cafeaurora.pt',
    email: "novo?teste@example.com",
    map: "https://example.com/?a=1&b=2",
  });
  assert.deepEqual(errors, []);
  const html = Buffer.from(applyCustomization({ manifest, files, values }).get("index.html")).toString();
  assert.ok(html.includes("&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;$&amp;$1 ola@cafeaurora.pt"));
  assert.ok(html.includes('href="mailto:novo%3Fteste@example.com"'));
  assert.ok(html.includes('href="https://example.com/?a=1&amp;b=2"'));
  assert.equal(html.match(/<script\b/g).length, files.get("index.html").toString().match(/<script\b/g).length);
  assert.ok(!html.includes("<script>alert"));
});

test("contactos mantêm ligações funcionais na Farmácia e na Estrato", async () => {
  for (const [slug, edits, href, count] of [
    ["farmacia-do-jardim", { phone: "+351 (210) 123-456" }, 'href="tel:+351210123456"', 3],
    ["estrato-startup", { email: "contacto@example.com" }, 'href="mailto:contacto@example.com"', 1],
  ]) {
    const manifest = manifests.get(slug);
    const files = unpack(await buildTemplateZip(templates.find(template => template.slug === slug)), slug);
    const { values, errors } = validateConfig(manifest, edits);
    assert.deepEqual(errors, []);
    const result = new TextDecoder().decode(applyCustomization({ manifest, files, values }).get("index.html"));
    assert.equal(result.split(href).length - 1, count);
  }
});

test("o build estático e o servidor entregam o mesmo editor", { timeout: 150000 }, async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "customizer-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const outDir = path.join(dir, "dist");
  const staleRoute = path.join(outDir, "personalizar", catalog.find(item => item.status === "pending").slug);
  await mkdir(staleRoute, { recursive: true });
  await writeFile(path.join(staleRoute, "index.html"), "Editor retirado");
  await buildStatic({ outDir });
  assert.deepEqual(new Set(await readdir(path.join(outDir, "personalizar"))), supportedSlugs);
  for (const prefix of ["", "en"]) {
    const home = await readFile(path.join(outDir, prefix, "index.html"), "utf8");
    assert.equal((home.match(/data-customizable="true"/g) ?? []).length, supportedSlugs.size);
    for (const template of templates) {
      const viewer = await readFile(path.join(outDir, prefix, "templates", template.slug, "index.html"), "utf8");
      const variant = templateVariant(template.slug, prefix || "pt-PT");
      const route = `href="${variant.customizer}"`;
      assert.equal(home.includes(route), supportedSlugs.has(template.slug), template.slug);
      assert.equal(viewer.includes(route), supportedSlugs.has(template.slug), template.slug);
      assert.ok(viewer.includes(`href="${variant.download}"`), template.slug);
    }
  }
  for (const [slug, manifest] of manifests) {
    const expected = renderCustomizerPage(templates.find(template => template.slug === slug), manifest);
    assert.equal(await readFile(path.join(outDir, "personalizar", slug, "index.html"), "utf8"), expected);
  }
  for (const file of customizerModules) {
    assert.deepEqual(await readFile(path.join(outDir, "customizer", file)), await readFile(path.join("scripts/customizer", file)));
  }

  const server = spawn(process.execPath, ["scripts/showcase-server.mjs"], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => server.kill());
  const base = await new Promise((resolve, reject) => {
    server.stdout.on("data", data => {
      const url = String(data).match(/http:\/\/\S+/);
      if (url) resolve(url[0]);
    });
    server.once("error", reject);
    server.once("exit", code => reject(new Error(`Servidor terminou com o código ${code}.`)));
  });
  const slug = "cafe-aurora";
  const route = `${base}/personalizar/${slug}`;
  for (const { slug, status } of catalog) {
    assert.equal((await fetch(`${base}/personalizar/${slug}/`)).status, status === "supported" ? 200 : 404, slug);
  }
  assert.equal((await fetch(`${base}/customizer/customizer-page.mjs`)).status, 404);
  assert.match((await fetch(`${base}/customizer/editor.mjs`)).headers.get("content-type"), /^text\/javascript/);
  assert.equal(await (await fetch(route)).text(), await readFile(path.join(outDir, "personalizar", slug, "index.html"), "utf8"));

  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.route("**/*", request => {
    const url = new URL(request.request().url());
    return url.origin === base || url.protocol === "file:" ? request.continue() : request.abort();
  });
  for (const prefix of ["", "en/"]) {
    await page.goto(`${base}/${prefix}`);
    await page.locator("#customizable-filter").click();
    const visible = await page.locator(".template-card:visible").evaluateAll(cards => cards.map(card => card.dataset.slug));
    assert.deepEqual(new Set(visible), supportedSlugs, prefix);
  }

  await page.goto(`${base}/templates/${slug}`);
  await page.getByRole("link", { name: "Personalizar", exact: true }).click();
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex");
  assert.equal(await page.locator("link[hreflang]").count(), 0);
  const iframe = page.locator("#device-frame");
  const preview = page.frameLocator("#device-frame");
  const name = page.getByLabel("Nome", { exact: true });
  await name.fill("Café do Bairro");
  await preview.getByRole("link", { name: "Café do Bairro, início" }).waitFor();
  assert.equal(await iframe.getAttribute("sandbox"), "allow-scripts");
  assert.equal(await iframe.evaluate(el => el.contentDocument), null);
  for (const [mode, width] of [["mobile", 390], ["tablet", 768], ["desktop", 1440]]) {
    const button = page.locator(`[data-device="${mode}"]`);
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.equal(await iframe.evaluate(node => node.offsetWidth), width);
  }

  const mobileButton = page.locator('[data-device="mobile"]');
  await mobileButton.click();
  await preview.getByRole("button", { name: /menu/i }).click();
  const previewFrame = page.frames().find(frame => frame.url() === "about:srcdoc");
  await Promise.all([previewFrame.waitForURL("about:srcdoc#visita"), preview.getByRole("link", { name: "Visitar", exact: true }).click()]);
  await page.locator('[data-device="desktop"]').click();

  const email = page.getByLabel("E-mail", { exact: true });
  const zipButton = page.getByRole("button", { name: "Descarregar ZIP personalizado" });
  await email.fill("inválido");
  await zipButton.click();
  assert.equal(await email.getAttribute("aria-invalid"), "true");
  assert.equal(await email.evaluate(node => node === document.activeElement), true);
  assert.match(await page.getByRole("alert").textContent(), /Corrija/);
  await preview.getByRole("link", { name: "Café do Bairro, início" }).waitFor();
  await email.fill("ola@example.com");
  await page.getByLabel("Cor do texto e dos botões").fill("#223344");
  const upload = { name: "foto.png", mimeType: "image/png", buffer: png };
  await page.getByLabel("Logótipo", { exact: true }).setInputFiles(upload);
  await page.getByLabel("Fotografia de fundo da capa").setInputFiles(upload);
  await page.getByLabel("Fotografia da secção de apresentação", { exact: true }).setInputFiles(upload);
  await page.waitForFunction(() => document.querySelector("#field-about-alt").getAttribute("aria-invalid") === "true");
  await page.getByLabel("Texto alternativo da fotografia").fill("Chávena de café");
  await preview.getByRole("img", { name: "Chávena de café" }).waitFor();
  await zipButton.click();
  assert.match(await page.locator("#image-rights-error").textContent(), /Confirme/);
  await page.getByLabel("Tenho direitos sobre as imagens carregadas").check();

  const [zip] = await Promise.all([page.waitForEvent("download"), zipButton.click()]);
  assert.equal(zip.suggestedFilename(), `${slug}-personalizado.zip`);
  const files = unpack(await readFile(await zip.path()), slug);
  const original = unpack(await readFile(path.join(outDir, "downloads", `${slug}.zip`)), slug);
  assert.deepEqual(files.get("LICENSE.txt"), original.get("LICENSE.txt"));
  assert.ok(files.get("THIRD-PARTY.md").toString().startsWith(original.get("THIRD-PARTY.md").toString()));
  assert.match(files.get("THIRD-PARTY.md").toString(), /## Conteúdo fornecido por si/);
  assert.match(files.get("README.md").toString(), /## Personalização/);
  assert.deepEqual(files.get("assets/custom/logo.png"), png);
  assert.equal(JSON.parse(files.get("personalizacao.json")).values.name, "Café do Bairro");

  const [json] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar configuração (.json)" }).click(),
  ]);
  assert.deepEqual(await readFile(await json.path()), files.get("personalizacao.json"));
  await name.fill("Outro nome");
  await page.getByLabel("Importar configuração (.json)").setInputFiles({
    name: "config.json", mimeType: "application/json", buffer: await readFile(await json.path()),
  });
  await page.waitForFunction(() => document.querySelector("#field-name").value === "Café do Bairro");
  assert.match(await page.locator("#customizer-status").textContent(), /Volte a carregar/);
  assert.equal(await page.getByLabel("Logótipo", { exact: true }).inputValue(), "");

  for (const theme of ["light", "dark"]) {
    await page.locator("#theme").selectOption(theme);
    const required = ["region", "landmark-one-main", "page-has-heading-one", "heading-order", "label", "image-alt", "button-name", "link-name", "color-contrast"];
    const { violations } = await new AxeBuilder({ page }).exclude("iframe").analyze();
    assert.deepEqual(violations.filter(item => required.includes(item.id) || ["serious", "critical"].includes(item.impact))
      .map(({ id, nodes }) => [id, nodes.map(node => node.target)]), [], theme);
  }

  const extracted = path.join(dir, slug);
  for (const [file, data] of files) {
    const target = path.join(extracted, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }
  await page.goto(pathToFileURL(path.join(extracted, "index.html")).href);
  const brand = page.getByRole("link", { name: "Café do Bairro, início" });
  await brand.waitFor();
  await brand.locator("img").evaluate(image => image.decode());
  assert.ok(await brand.locator("img").evaluate(image => image.naturalWidth > 0));
  assert.equal(await page.locator("body").evaluate(node => getComputedStyle(node).color), "rgb(34, 51, 68)");
  const background = await page.locator(".hero-image").evaluate(node => getComputedStyle(node).backgroundImage);
  assert.ok(background.includes(pathToFileURL(path.join(extracted, "assets/custom/hero-image.png")).href), background);

  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  for (const [slug, manifest] of manifests) {
    if (manifest.layout !== "fixed") continue;
    await page.goto(`${base}/personalizar/${slug}/`);
    assert.match(await page.locator("#section-panel").textContent(), /layout fixo/);
    await page.locator("#field-highlight").fill("Texto personalizado");
    try {
      const role = manifest.fields.find(field => field.id === "highlight").label === "Marca" ? "link" : "heading";
      await preview.getByRole(role, { name: /Texto personalizado/i }).waitFor({ timeout: 5000 });
    } catch (error) {
      throw new Error(`${slug}: ${await page.locator("#customizer-status").textContent()}`, { cause: error });
    }
    assert.deepEqual(errors, [], slug);
  }

  await page.goto(`${base}/personalizar/admin-dashboard/`);
  await page.locator("#field-highlight").fill("Painel personalizado");
  const dashboardTitle = preview.getByRole("heading", { name: "Painel personalizado" });
  await dashboardTitle.waitFor();
  await preview.getByRole("link", { name: "Utilizadores", exact: true }).click();
  await preview.getByRole("link", { name: "Visão geral", exact: true }).click();
  await dashboardTitle.waitFor();

  await page.goto(`${base}/personalizar/learning-platform/`);
  await page.locator("#field-highlight").fill("Aprendizagem");
  const learningBrand = preview.getByRole("link", { name: /Aprendizagem/ });
  await learningBrand.waitFor();
  await preview.getByRole("link", { name: "O meu progresso" }).click();
  await preview.getByRole("heading", { name: "O meu progresso" }).waitFor();
  await learningBrand.waitFor();

  await page.goto(`${base}/personalizar/ai-chat-interface/`);
  await page.locator("#field-highlight").fill("Conversa");
  const chatBrand = preview.getByRole("link", { name: "Conversa Chat" });
  await chatBrand.waitFor();
  await preview.getByRole("button", { name: /Nova conversa/ }).click();
  await chatBrand.waitFor();

  await page.goto(`${base}/personalizar/music-player/`);
  await preview.locator("#now-cover").evaluate(image => image.decode());

  await page.goto(`${base}/personalizar/automotive-showcase/`);
  await page.locator("#field-highlight").fill("Destaque automóvel");
  const automotiveTitle = preview.getByRole("heading", { name: /Destaque automóvel/ });
  await automotiveTitle.waitFor();
  const swatch = preview.locator("#swatches button").nth(1);
  await swatch.click();
  assert.equal(await swatch.getAttribute("aria-pressed"), "true");
  await automotiveTitle.waitFor();

  await page.goto(`${base}/personalizar/weather-app/`);
  await page.locator("#field-highlight").fill("Previsão personalizada");
  await preview.getByRole("heading", { name: "Previsão personalizada" }).waitFor();
  await preview.locator('[data-unit="F"]').click();
  assert.equal(await preview.locator('[data-unit="F"]').getAttribute("aria-pressed"), "true");
  await preview.getByRole("heading", { name: "Previsão personalizada" }).waitFor();

  await page.goto(`${base}/personalizar/forma-norte/`);
  await page.locator("#field-page-name").fill("Atelier de exemplo");
  await preview.locator("h1").waitFor();
  const studio = page.frames().find(item => item.url() === "about:srcdoc");
  await studio.waitForFunction(() => document.title.startsWith("Atelier de exemplo"), null, { timeout: 5000 });
  await preview.locator('nav a[href="projects.html"]').first().click();
  await studio.waitForFunction(() => document.title.includes("Projetos") && document.title.includes("Atelier de exemplo"), null, { timeout: 5000 });
  assert.equal(await page.locator("#preview-page").inputValue(), "projects.html");
  assert.equal(await preview.locator('link[href$="/tokens.css"]').evaluate(link => link.href), `${base}/src/forma-norte/assets/css/tokens.css`);
  const [studioZip] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descarregar ZIP personalizado" }).click(),
  ]);
  const studioFiles = unpack(await readFile(await studioZip.path()), "forma-norte");
  for (const [name, data] of studioFiles) {
    const target = path.join(dir, "forma-norte", name);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }
  await page.goto(pathToFileURL(path.join(dir, "forma-norte", "projects.html")).href);
  assert.match(await page.title(), /Atelier de exemplo/);

  const recipeSlug = "traco-remodelacoes";
  for (const [prefix, lang] of [["", "pt-PT"], ["en/", "en"]]) {
    const money = new Intl.NumberFormat(lang, { style: "currency", currency: "EUR" });
    await page.goto(`${base}/${prefix}templates/${recipeSlug}/`);
    await preview.locator("#estimate-form button").click();
    assert.equal(await preview.locator("#estimate-output").textContent(), money.format(300));

    await page.goto(base + templateVariant(recipeSlug, lang).customizer);
    await page.locator("#field-name").fill("Traço <em> & Oficina");
    await page.locator("#field-email").fill("oficina@example.test");
    await preview.getByText("Traço <em> & Oficina", { exact: true }).first().waitFor();
    assert.equal(await preview.locator('a[href="mailto:oficina@example.test"]').count(), 1);
    assert.equal(await iframe.getAttribute("sandbox"), "allow-scripts");
    const width = preview.locator("#estimate-width:enabled");
    await width.waitFor();
    await width.press("Enter");
    assert.equal(await preview.locator("#estimate-output").textContent(), money.format(300));

    const action = `Calcular "${lang}" </script><script>window.injected = true</script>`;
    await page.locator("#recipe-width").fill("6");
    await page.locator("#recipe-finish").selectOption("premium");
    await page.locator("#recipe-customer").fill('Ana "</script>');
    await page.locator("#recipe-premiumRate").fill(lang === "pt-PT" ? "20,00" : "20.00");
    await page.locator("#recipe-vatRateBp").fill("2300");
    await page.locator(`#recipe-label-${lang}-action`).fill(action);
    const calculate = preview.getByRole("button", { name: action, exact: true });
    await calculate.click();
    assert.equal(await preview.locator("#estimate-output").textContent(), money.format(738));
    const recipeFrame = page.frames().find(frame => frame.url() === "about:srcdoc");
    assert.equal(await recipeFrame.evaluate(() => window.injected), undefined);

    const total = preview.locator("#estimate-output");
    const breakdown = preview.locator("#estimate-breakdown");
    const discount = page.locator("#recipe-globalDiscountBp");
    await discount.fill("1250");
    await total.filter({ hasText: money.format(645.75) }).waitFor();
    assert.ok((await breakdown.textContent()).includes(money.format(75)));
    await page.locator("#history-undo").click();
    await total.filter({ hasText: money.format(738) }).waitFor();
    await page.locator("#history-redo").click();
    await total.filter({ hasText: money.format(645.75) }).waitFor();
    await discount.fill("");
    await page.locator("#recipe-globalDiscountBp-error").filter({ hasText: /10000/ }).waitFor();
    await preview.locator("#estimate-error").filter({ hasText: /editor/ }).waitFor();
    assert.equal(await total.textContent(), "");
    assert.equal(await breakdown.isVisible(), false);
    await discount.fill("1250");
    await total.filter({ hasText: money.format(645.75) }).waitFor();

    await page.locator("#recipe-enabled").uncheck();
    await calculate.waitFor({ state: "hidden" });
    await preview.locator('#estimate-form a[href="#contactos"]').waitFor();
    await page.locator("#history-undo").click();
    await calculate.waitFor();
    await page.locator("#history-redo").click();
    await calculate.waitFor({ state: "hidden" });
    await page.locator("#recipe-enabled").check();
    await calculate.waitFor();
    await page.locator("#recipe-width").fill("1001");
    await page.locator("#recipe-width-error").filter({ hasText: /1000 m/ }).waitFor();
    await page.locator("#export-json").click();
    assert.equal(await page.locator("#recipe-width").getAttribute("aria-invalid"), "true");
    assert.equal(await preview.locator("#estimate-width").inputValue(), "6");
    await page.locator("#recipe-width").fill("6");
    await page.locator("#recipe-width-error").filter({ hasText: /1000 m/ }).waitFor({ state: "hidden" });

    await context.setOffline(true);
    const [recipeJson] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#export-json").click(),
    ]);
    const jsonBytes = await readFile(await recipeJson.path());
    const config = JSON.parse(jsonBytes);
    assert.deepEqual(config.recipe.fields, { width: 6, finish: "premium", customer: 'Ana "</script>' });
    assert.equal(config.recipe.labels[lang].action, action);
    assert.deepEqual(config.recipe.parameters, { premiumRate: "20.00", vatRateBp: 2300, globalDiscountBp: 1250 });
    const [recipeZip] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("#export-zip").click(),
    ]);
    await context.setOffline(false);
    const contents = unpack(await readFile(await recipeZip.path()), recipeSlug);
    assert.deepEqual(JSON.parse(contents.get("personalizacao.json")), config);
    assert.match(contents.get("LICENSE.txt").toString(), /todos os direitos reservados|all rights reserved/i);
    assert.match(contents.get("THIRD-PARTY.md").toString(), /blocks contributors/);
    await page.locator("#reset-all").click();
    await preview.locator("#estimate-width").waitFor();
    assert.equal(await page.locator("#recipe-width").inputValue(), "4");
    const importRecipe = buffer => page.locator("#import-json").setInputFiles({
      name: "recipe.json", mimeType: "application/json", buffer,
    });
    await importRecipe(jsonBytes);
    await calculate.waitFor();
    await total.filter({ hasText: money.format(645.75) }).waitFor();
    await importRecipe(Buffer.from(JSON.stringify({ ...config, recipe: { ...config.recipe, version: 2 } })));
    await page.locator("#customizer-status").filter({ hasText: /Recipe.*(incompatível|configuration)/i }).waitFor();
    assert.equal(await page.locator("#recipe-width").inputValue(), "6");
    await importRecipe(Buffer.from(JSON.stringify({
      ...config, recipe: { ...config.recipe, parameters: { ...config.recipe.parameters, globalDiscountBp: 10001 } },
    })));
    await page.locator("#customizer-status").filter({ hasText: /10000/ }).waitFor();
    assert.equal(await discount.inputValue(), "1250");
    assert.equal(await total.textContent(), money.format(645.75));

    const zipDir = path.join(dir, lang, recipeSlug);
    for (const [name, data] of contents) {
      const target = path.join(zipDir, name);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data);
    }
    const offlineContext = await browser.newContext({ offline: true });
    try {
      const offline = await offlineContext.newPage();
      const remote = [];
      offline.on("request", request => { if (!request.url().startsWith("file:")) remote.push(request.url()); });
      await offline.goto(pathToFileURL(path.join(zipDir, "index.html")).href);
      await offline.getByRole("button", { name: action, exact: true }).click();
      assert.equal(await offline.locator("#estimate-output").textContent(), money.format(645.75));
      assert.ok((await offline.locator("#estimate-breakdown").textContent()).includes(money.format(75)));
      assert.match(await offline.locator("#estimate-note").textContent(), /não vinculativa|non-binding/);
      assert.equal(await offline.evaluate(() => window.injected), undefined);
      assert.deepEqual(remote, []);
      await offline.locator("#request-name").fill("Teste");
      await offline.locator("#request-area").fill("Lisboa");
      await offline.locator("#request-email").fill("teste@example.test");
      await offline.locator("#request-form button").click();
      const draft = new URL(await offline.locator("#email-draft").getAttribute("href"));
      assert.equal(draft.protocol, "mailto:");
      assert.equal(draft.pathname, "oficina@example.test");
    } finally {
      await offlineContext.close();
    }
  }

  await page.addInitScript(() => { globalThis.DecompressionStream = undefined; });
  await page.goto(`${base}/personalizar/forma-norte/`);
  await page.locator("#field-page-name").fill("Atelier sem descompressão");
  await page.locator("#preview-page").selectOption("projects.html");
  await preview.locator("h1").waitFor();
  const fallback = page.frames().find(item => item.url() === "about:srcdoc");
  await fallback.waitForFunction(() => document.title.includes("Atelier sem descompressão"), null, { timeout: 5000 });
  assert.equal(await page.locator("#export-zip").isDisabled(), true);
  assert.equal(await page.locator("#export-json").isEnabled(), true);
  assert.deepEqual(errors, []);
});

test("Recipes de serviços: preview PT/EN, histórico e ZIP personalizado offline", { timeout: 90000 }, async t => {
  const server = spawn(process.execPath, ["scripts/showcase-server.mjs"], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => server.kill());
  const base = await new Promise((resolve, reject) => {
    server.stdout.on("data", data => {
      const match = String(data).match(/http:\/\/\S+/);
      if (match) resolve(match[0]);
    });
    server.once("exit", code => reject(new Error(`Servidor terminou com o código ${code}.`)));
  });
  const dir = await mkdtemp(path.join(os.tmpdir(), "service-recipes-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const preview = page.frameLocator("#device-frame");
  const download = async id => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator(id).click()]);
    return readFile(await file.path());
  };

  for (const [slug, rate, original, changed] of [
    ["ar-sereno", "installRate", 651.90, 191.27],
    ["beiral-caleiros", "pvcRate", 260.76, 94.71],
  ]) {
    for (const lang of ["pt-PT", "en"]) {
      await page.goto(base + templateVariant(slug, lang).customizer);
      const money = new Intl.NumberFormat(lang, { style: "currency", currency: "EUR" });
      const total = preview.locator("#estimate-output");
      const expectPreview = value => total.filter({ hasText: money.format(value) }).waitFor();
      await expectPreview(original);
      await page.locator(`#recipe-${rate}`).fill(lang === "pt-PT" ? "0,50" : "0.50");
      await expectPreview(changed);
      await page.locator("#history-undo").click();
      await expectPreview(original);
      await page.locator("#history-redo").click();
      await expectPreview(changed);
      const json = await download("#export-json");
      const config = JSON.parse(json);
      assert.deepEqual(config.recipe.parameters, { [rate]: "0.50" });
      await page.locator("#reset-all").click();
      await expectPreview(original);
      await page.locator("#import-json").setInputFiles({ name: "recipe.json", mimeType: "application/json", buffer: json });
      await expectPreview(changed);
      assert.deepEqual(await download("#export-json"), json);
      await context.setOffline(true);
      try {
        const files = unpack(await download("#export-zip"), slug);
        assert.deepEqual(JSON.parse(files.get("personalizacao.json")), config);
        assert.match(files.get("THIRD-PARTY.md").toString(), /@blocks\/headless 1\.0\.1/);
        const extracted = path.join(dir, slug, lang);
        for (const [name, data] of files) {
          const file = path.join(extracted, name);
          await mkdir(path.dirname(file), { recursive: true });
          await writeFile(file, data);
        }
        const local = await context.newPage();
        try {
          await local.goto(pathToFileURL(path.join(extracted, "index.html")).href);
          await local.locator("#estimate-form button").click();
          assert.equal(await local.locator("#estimate-output").textContent(), money.format(changed));
        } finally {
          await local.close();
        }
      } finally {
        await context.setOffline(false);
      }
    }
  }
});

test("Ar Sereno e Beiral: Recipe desativada preserva contactos e licenças", async () => {
  for (const slug of ["ar-sereno", "beiral-caleiros"]) {
    const manifest = manifests.get(slug);
    const files = unpack(await buildTemplateZip(templates.find(item => item.slug === slug)), slug);
    const { values } = validateConfig(manifest, {});
    const recipe = { ...manifest.recipe, enabled: false, fields: {}, parameters: {}, labels: {} };
    const entries = packageCustomization({ manifest, files, values, assets: new Map(), recipe });
    const output = new Map(entries.map(({ name, data }) => [name.slice(slug.length + 1), Buffer.from(data)]));
    const html = output.get("index.html").toString();
    assert.match(html, /<form id="estimate-form"[^>]*>\s*<fieldset disabled hidden>/);
    assert.match(html, /href="#contactos"/);
    assert.match(html, /<form id="request-form"/);
    assert.deepEqual(readConfig(manifest, JSON.parse(output.get("personalizacao.json"))).recipe, recipe);
    for (const file of ["LICENSE.txt", "THIRD-PARTY.md", "assets/blocks-recipes.js"]) {
      assert.deepEqual(output.get(file), files.get(file));
    }
  }
});
