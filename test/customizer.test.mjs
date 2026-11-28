import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { buildStatic } from "../scripts/build-static.mjs";
import { customizerModules, loadCustomizerManifests, renderCustomizerPage } from "../scripts/customizer-page.mjs";
import { applyCustomization, exportConfig } from "../scripts/customizer/apply.mjs";
import { readConfig, validateConfig, validateImage } from "../scripts/customizer/fields.mjs";
import { listTemplateDirectories } from "../scripts/showcase-lib.mjs";
import { buildTemplateZip } from "../scripts/template-package.mjs";
import { readZip } from "../scripts/zip-lib.mjs";

const manifests = await loadCustomizerManifests();
const templates = await listTemplateDirectories();
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQsVUCAAEkAIzQr3usAAAAAElFTkSuQmCC", "base64");
const unpack = (zip, slug) => new Map(readZip(zip).map(({ name, data }) => {
  assert.ok(name.startsWith(`${slug}/`), name);
  return [name.slice(slug.length + 1), data];
}));

test("manifestos: âncoras e valores originais preservam os ficheiros empacotados", async () => {
  assert.deepEqual([...manifests.keys()].sort(), ["cafe-aurora", "estrato-startup", "farmacia-do-jardim"]);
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
        assert.ok(target.file === "index.html" || target.file === "assets/style.css");
        if (field.type === "url") assert.equal(target.replace, 'href="{{value}}"');
        if (target.cssVar) assert.equal(field.type, "color");
        if (target.find && target.file === "index.html") {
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
  await buildStatic({ outDir });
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
  assert.equal((await fetch(`${base}/personalizar/admin-dashboard/`)).status, 404);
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
});
