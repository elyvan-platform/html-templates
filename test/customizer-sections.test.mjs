import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { loadCustomizerManifests } from "../scripts/customizer-page.mjs";
import { applyCustomization, exportConfig, packageCustomization } from "../scripts/customizer/apply.mjs";
import { readConfig, validateConfig } from "../scripts/customizer/fields.mjs";
import { createHistory } from "../scripts/customizer/history.mjs";
import { createProject, parseProjectFile, projectState, serializeProject, validateProject } from "../scripts/customizer/projects.mjs";
import { defaultLayout, isDefaultLayout, locateSections, validateLayout, variantCss } from "../scripts/customizer/sections.mjs";
import { listTemplateDirectories } from "../scripts/showcase-lib.mjs";
import { buildTemplateZip } from "../scripts/template-package.mjs";
import { readZip } from "../scripts/zip-lib.mjs";

const manifests = await loadCustomizerManifests();
const templates = await listTemplateDirectories();
const unpack = (zip, slug) => new Map(readZip(zip).map(({ name, data }) => [name.slice(slug.length + 1), data]));
const filesOf = async slug => unpack(await buildTemplateZip(templates.find(item => item.slug === slug)), slug);
const text = bytes => Buffer.from(bytes).toString("utf8");
const extreme = manifest => validateLayout(manifest, {
  order: [...defaultLayout(manifest).order].reverse(),
  hidden: manifest.sections.filter(section => section.optional).map(section => section.id),
  variants: Object.fromEntries(manifest.sections.filter(section => section.variants).map(section => [section.id, section.variants[0].id])),
}).layout;
const allVariants = manifest => validateLayout(manifest, {
  order: [...defaultLayout(manifest).order].reverse(),
  variants: Object.fromEntries(manifest.sections.filter(section => section.variants).map(section => [section.id, section.variants[0].id])),
}).layout;

test("secções: manifestos cumprem o contrato em cada template", async () => {
  for (const [slug, manifest] of manifests) {
    const files = await filesOf(slug);
    const html = text(files.get("index.html"));
    const located = locateSections(html, manifest);
    if (manifest.layout === "fixed") {
      assert.deepEqual(located, [], slug);
      assert.deepEqual(validateLayout(manifest, { hidden: ["inicio"] }), { layout: defaultLayout(manifest), errors: [], unknown: true }, slug);
      continue;
    }
    assert.ok(located.length >= 4, slug);
    assert.equal(new Set(manifest.sections.map(section => section.id)).size, manifest.sections.length);
    assert.ok(manifest.sections.some(section => section.locked && html.includes("<h1")), "o hero é fixo");
    const { values } = validateConfig(manifest, {});
    assert.deepEqual(applyCustomization({ manifest, files, values, layout: defaultLayout(manifest) }), files, slug);
    for (const { section, start, end, tagRange } of located) {
      assert.match(section.id, /^[a-z][a-z0-9-]*$/);
      assert.ok(!(section.locked && section.optional));
      assert.ok(section.start.includes('class="'));
      // nenhum alvo de campo toca na etiqueta de abertura
      for (const field of manifest.fields) for (const target of field.targets.filter(item => item.find && item.file === "index.html")) {
        let at = html.indexOf(target.find);
        while (at !== -1) {
          const to = at + target.find.length;
          assert.ok(to <= tagRange[0] || at >= tagRange[1], `${field.id} toca em ${section.id}`);
          assert.ok(to <= start || at >= end || (at >= start && to <= end), `${field.id} cruza ${section.id}`);
          at = html.indexOf(target.find, at + 1);
        }
      }
      // navegação preservada: as referências fora da secção estão declaradas em nav/links
      const declared = [section.nav, ...(section.links ?? [])].filter(Boolean);
      const outside = html.slice(0, start) + " ".repeat(end - start) + html.slice(end);
      const covered = declared.reduce((rest, literal) => rest.replaceAll(literal, ""), outside);
      if (section.optional) {
        assert.ok(!covered.includes(`href="#${section.id}"`), `${slug}: ${section.id} tem ligações não declaradas`);
      }
      for (const variant of section.variants ?? []) {
        assert.match(variant.class, /^[a-z][a-z0-9-]*$/);
        assert.ok(!/url\(|@import|<\/|expression|!important/i.test(variant.css), variant.css);
        assert.equal([...variant.css].filter(c => c === "{").length, [...variant.css].filter(c => c === "}").length);
        const flat = variant.css.replace(/@media\([^)]*\)\{/g, "").replace(/\}\}$/, "}");
        for (const rule of flat.split("}").filter(Boolean)) {
          for (const selector of rule.split("{")[0].split(",")) assert.ok(selector.trim().startsWith(`.${variant.class}`), selector);
        }
      }
    }
    // layout extremo: ordem invertida, opcionais ocultas, variantes ativas
    const layout = extreme(manifest);
    const result = applyCustomization({ manifest, files, values, layout });
    const out = text(result.get("index.html"));
    assert.equal((out.match(/<section\b/g) ?? []).length, (out.match(/<\/section>/g) ?? []).length);
    assert.equal((out.match(/<h1\b/g) ?? []).length, 1);
    const ids = [...out.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const [, target] of out.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target), `${slug}: #${target} sem destino`);
    for (const id of layout.hidden) assert.ok(!out.includes(`id="${id}"`));
    // o CSS das variantes só acrescenta ao fim do original
    const withVariants = applyCustomization({ manifest, files, values, layout: allVariants(manifest) });
    const css = text(withVariants.get("assets/style.css"));
    assert.ok(css.startsWith(text(files.get("assets/style.css"))));
    assert.ok(css.includes("Variantes de secção"));
    // a ordem do menu segue a das secções visíveis
    const visible = allVariants(manifest);
    const outVisible = text(applyCustomization({ manifest, files, values, layout: visible }).get("index.html"));
    const navOrder = [...new Set([...outVisible.match(/<nav[\s\S]*?<\/nav>/)[0].matchAll(/<a href="#([^"]+)"/g)].map(match => match[1]))];
    const sectionOrder = [...outVisible.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map(match => match[1]);
    const expected = sectionOrder.filter(id => navOrder.includes(id));
    assert.deepEqual(navOrder.filter(id => expected.includes(id)), expected, slug);
    assert.equal(sectionOrder[0], "inicio");
  }
});

test("secções: layout inválido, edição de campos e README", async () => {
  const cafe = manifests.get("cafe-aurora");
  assert.deepEqual(validateLayout(cafe, undefined).layout, defaultLayout(cafe));
  assert.ok(isDefaultLayout(cafe, validateLayout(cafe, {}).layout));
  assert.ok(validateLayout(cafe, { order: ["sobre", "sobre"] }).errors.length);
  assert.ok(validateLayout(cafe, { hidden: ["visita"] }).errors.length);
  assert.deepEqual(validateLayout(cafe, { hidden: ["inicio"] }).layout.hidden, []);
  assert.ok(validateLayout(cafe, { variants: { sobre: "nao-existe" } }).errors.length);
  const unknown = validateLayout(cafe, { order: ["x", "visita"], hidden: ["y"] });
  assert.ok(unknown.unknown);
  assert.deepEqual(unknown.layout.order, ["inicio", "visita", "sobre", "ementa"]);
  assert.deepEqual(validateLayout(cafe, { order: ["ementa", "inicio"] }).layout.order, ["inicio", "ementa", "sobre", "visita"]);

  const files = await filesOf("cafe-aurora");
  const { values } = validateConfig(cafe, { name: "Café Novo", email: "novo@example.com" });
  const layout = validateLayout(cafe, { order: ["ementa", "sobre"], hidden: ["sobre"], variants: { ementa: "two" } }).layout;
  const html = text(applyCustomization({ manifest: cafe, files, values, layout }).get("index.html"));
  assert.ok(html.indexOf("Café Novo") > 0 && html.includes("novo@example.com"));
  assert.ok(html.includes('class="menu-section section menu-two" id="ementa"'));
  assert.ok(!html.includes('id="sobre"') && !html.includes('href="#sobre"'));
  assert.equal(variantCss(cafe, defaultLayout(cafe)), "");

  const entries = packageCustomization({ manifest: cafe, files, values, assets: new Map(), layout });
  const readme = text(entries.find(entry => entry.name.endsWith("/README.md")).data);
  assert.match(readme, /Ordem das secções alterada/);
  assert.match(readme, /Secção oculta: A nossa casa/);
  assert.match(readme, /Variante de Ementa: Duas colunas/);
  const exported = JSON.parse(text(entries.find(entry => entry.name.endsWith("personalizacao.json")).data));
  assert.deepEqual(exported.layout, layout);
  assert.deepEqual(readConfig(cafe, exported).layout, layout);
  assert.equal(exportConfig(cafe, values, new Map()), exportConfig(cafe, values, new Map(), defaultLayout(cafe)));
  assert.ok(!("layout" in JSON.parse(exportConfig(cafe, values, new Map(), defaultLayout(cafe)))));
  assert.throws(() => readConfig(cafe, { ...exported, layout: { order: ["sobre", "sobre"] } }));

  const broken = structuredClone(cafe);
  broken.fields.find(field => field.id === "about-alt").targets[0] = { file: "index.html", find: "A nossa casa</a><a", replace: "{{value}}" };
  assert.throws(() => applyCustomization({ manifest: broken, files, values: { ...values, "about-alt": "x" } }), /Âncora|sobrepost/);
});

test("secções: projetos guardam o layout e aceitam registos antigos", async () => {
  const cafe = manifests.get("cafe-aurora");
  const layout = validateLayout(cafe, { order: ["ementa", "sobre"], hidden: ["sobre"] }).layout;
  const project = createProject(cafe, { name: "Teste", layout });
  assert.deepEqual(project.layout, layout);
  assert.ok(validateProject(cafe, project).valid);
  assert.deepEqual(projectState(cafe, project).layout, layout);
  const parsed = parseProjectFile(cafe, serializeProject(cafe, project));
  assert.deepEqual(parsed.layout, layout);
  const plain = createProject(cafe, { name: "Simples", layout: defaultLayout(cafe) });
  assert.ok(!("layout" in plain));
  assert.ok(!serializeProject(cafe, plain).includes('"layout"'));
  assert.deepEqual(projectState(cafe, plain).layout, defaultLayout(cafe));
  assert.ok(!validateProject(cafe, { ...project, layout: { order: ["a", "a"] } }).valid);
  assert.throws(() => parseProjectFile(cafe, serializeProject(cafe, project).replace('"sobre"', '"ementa"')));
});

test("histórico: agrupa escritas, limita e descarta o refazer", () => {
  let clock = 0;
  const history = createHistory({ limit: 3, now: () => clock });
  history.reset("a");
  assert.ok(!history.canUndo);
  history.push("b", { key: "x" });
  clock = 100;
  history.push("c", { key: "x" });
  assert.equal(history.undo(), "a");
  assert.equal(history.redo(), "c");
  clock = 5000;
  history.push("d", { key: "x" });
  assert.equal(history.undo(), "c");
  history.push("e");
  assert.ok(!history.canRedo);
  history.push("f");
  history.push("g");
  assert.equal(history.undo(), "f");
  assert.equal(history.undo(), "e");
  assert.equal(history.undo(), null);
  history.reset("z");
  assert.ok(!history.canUndo && !history.canRedo && history.current === "z");
});

async function startServer(t) {
  const server = spawn(process.execPath, ["scripts/showcase-server.mjs"], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => server.kill());
  return new Promise((resolve, reject) => {
    server.stdout.on("data", data => {
      const url = String(data).match(/http:\/\/\S+/);
      if (url) resolve(url[0]);
    });
    server.once("exit", code => reject(new Error(`Servidor terminou com o código ${code}.`)));
  });
}

test("editor de secções: fluxo no browser e exportação fiel", { timeout: 150000 }, async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "sections-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const base = await startServer(t);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", request => {
    const url = new URL(request.request().url());
    return url.origin === base || url.protocol === "file:" ? request.continue() : request.abort();
  });
  await page.goto(`${base}/personalizar/cafe-aurora/`);
  const preview = page.frameLocator("#device-frame");
  await preview.getByRole("link", { name: "Visitar", exact: true }).waitFor();
  const order = () => page.locator("#section-list li").evaluateAll(items => items.map(item => item.dataset.section));
  const status = page.locator("#customizer-status");
  assert.deepEqual(await order(), ["inicio", "sobre", "ementa", "visita"]);
  assert.ok(await page.getByRole("checkbox", { name: "Mostrar «Capa»" }).isDisabled());

  // mover «Ementa» para cima só com o teclado
  const up = page.getByRole("button", { name: "Mover «Ementa» para cima" });
  await up.focus();
  await page.keyboard.press("Enter");
  assert.deepEqual(await order(), ["inicio", "ementa", "sobre", "visita"]);
  assert.match(await status.textContent(), /«Ementa» passou para a posição 2 de 4/);
  assert.ok(await page.locator('[data-section="ementa"]').evaluate(item => item.contains(document.activeElement)), "o foco fica na secção movida");
  await page.getByRole("checkbox", { name: "Mostrar «A nossa casa»" }).focus();
  await page.keyboard.press("Space");
  await page.getByLabel("Variante de «Ementa»").selectOption("two");
  const sectionIds = () => preview.locator("main section").evaluateAll(nodes => nodes.map(node => node.id));
  await preview.locator("#ementa.menu-two ~ #visita").waitFor({ state: "attached" });
  assert.deepEqual(await sectionIds(), ["inicio", "ementa", "visita"]);
  assert.equal(await preview.locator("#ementa").getAttribute("class"), "menu-section section menu-two");
  for (const width of [390, 768, 1440]) {
    await page.locator(`[data-device="${width === 390 ? "mobile" : width === 768 ? "tablet" : "desktop"}"]`).click();
    assert.equal(await page.locator("#device-frame").evaluate(node => node.offsetWidth), width);
  }

  // anular, refazer, repor
  const undo = page.getByRole("button", { name: "Anular" });
  const redo = page.getByRole("button", { name: "Refazer" });
  await undo.click();
  await undo.click();
  await preview.locator("#sobre ~ #visita").waitFor({ state: "attached" });
  assert.deepEqual(await sectionIds(), ["inicio", "ementa", "sobre", "visita"]);
  assert.equal(await page.getByLabel("Variante de «Ementa»").inputValue(), "default");
  await redo.click();
  await redo.click();
  await preview.locator("#ementa.menu-two").waitFor({ state: "attached" });
  await page.getByLabel("Nome", { exact: true }).fill("Aurora Nova");
  await preview.getByRole("link", { name: "Aurora Nova, início" }).waitFor();
  await page.getByRole("button", { name: "Repor tudo" }).click();
  assert.equal(await page.getByLabel("Nome", { exact: true }).inputValue(), "Café Aurora");
  assert.deepEqual(await order(), ["inicio", "sobre", "ementa", "visita"]);
  await undo.click();
  assert.equal(await page.getByLabel("Nome", { exact: true }).inputValue(), "Aurora Nova");
  assert.deepEqual(await order(), ["inicio", "ementa", "sobre", "visita"]);
  assert.ok(!await page.getByRole("checkbox", { name: "Mostrar «A nossa casa»" }).isChecked());

  for (const theme of ["light", "dark"]) {
    await page.locator("#theme").selectOption(theme);
    const required = ["region", "landmark-one-main", "page-has-heading-one", "heading-order", "label", "image-alt", "button-name", "link-name", "color-contrast"];
    const { violations } = await new AxeBuilder({ page }).exclude("iframe").analyze();
    assert.deepEqual(violations.filter(item => required.includes(item.id) || ["serious", "critical"].includes(item.impact))
      .map(({ id, nodes }) => [id, nodes.map(node => node.target)]), [], theme);
  }

  // exportação fiel: ZIP em file://
  await page.locator('[data-device="desktop"]').click();
  const [zip] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descarregar ZIP personalizado" }).click()]);
  const files = unpack(await readFile(await zip.path()), "cafe-aurora");
  assert.ok(text(files.get("personalizacao.json")).includes('"layout"'));
  const html = text(files.get("index.html"));
  assert.deepEqual([...html.matchAll(/<section[^>]*\bid="([^"]+)"/g)].map(match => match[1]), ["inicio", "ementa", "visita"]);
  const extracted = path.join(dir, "cafe-aurora");
  for (const [file, data] of files) {
    await mkdir(path.dirname(path.join(extracted, file)), { recursive: true });
    await writeFile(path.join(extracted, file), data);
  }
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(pathToFileURL(path.join(extracted, "index.html")).href);
  assert.deepEqual(await page.locator("main section").evaluateAll(nodes => nodes.map(node => node.id)), ["inicio", "ementa", "visita"]);
  assert.deepEqual(await page.locator("nav a:not(.nav-cta)").evaluateAll(nodes => nodes.map(node => node.textContent)), ["Ementa", "Visitar"]);
  await page.getByRole("button", { name: /menu/i }).click();
  await page.getByRole("link", { name: "Visitar", exact: true }).click();
  await page.waitForURL(/#visita$/);
  assert.deepEqual(errors, []);
});

test("secções: layout extremo carrega sem erros nos três templates", { timeout: 150000 }, async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "sections-all-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", request => new URL(request.request().url()).protocol === "file:" ? request.continue() : request.abort());
  for (const [slug, manifest] of manifests) {
    if (manifest.layout === "fixed") continue;
    for (const [name, layout] of [["extremo", extreme(manifest)], ["invertido", allVariants(manifest)]]) {
      const files = await filesOf(slug);
      const { values } = validateConfig(manifest, {});
      const result = applyCustomization({ manifest, files, values, layout });
      for (const [file, data] of result) {
        const target = path.join(dir, slug, name, file);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, data);
      }
      await page.goto(pathToFileURL(path.join(dir, slug, name, "index.html")).href);
      await page.waitForLoadState("load");
      const toggle = page.locator(".menu-toggle");
      if (await toggle.count()) {
        await page.setViewportSize({ width: 390, height: 800 });
        await toggle.click();
      }
      assert.equal(await page.locator("h1").count(), 1, `${slug} ${name}`);
    }
  }
  assert.deepEqual(errors, []);
});
