import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { loadCustomizerManifests } from "../scripts/customizer-page.mjs";
import { exportConfig } from "../scripts/customizer/apply.mjs";
import { validateConfig } from "../scripts/customizer/fields.mjs";
import {
  PROJECT_FORMAT, createProject, duplicateProject, fromBase64, inspectProject, migrateProject, normalizeName,
  parseProjectFile, projectState, serializeProject, toBase64, validateProject,
} from "../scripts/customizer/projects.mjs";
import { readZip } from "../scripts/zip-lib.mjs";

const manifests = await loadCustomizerManifests();
const manifest = manifests.get("cafe-aurora");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQsVUCAAEkAIzQr3usAAAAAElFTkSuQmCC", "base64");
const pngBytes = new Uint8Array(png);

function sample(extra = {}) {
  return createProject(manifest, { name: "Meu café", values: { name: "Café X" }, assets: { logo: { type: "image/png", bytes: pngBytes } }, ...extra });
}

test("projetos: normalizeName, base64 e duplicação", () => {
  assert.equal(normalizeName("   "), "Projeto sem nome");
  assert.equal(normalizeName(undefined), "Projeto sem nome");
  assert.equal(normalizeName("a\u0000b\n c"), "a b c");
  assert.equal([...normalizeName("x".repeat(200))].length, 80);
  for (const length of [0, 1, 2, 3, 4, 100000]) {
    const bytes = Uint8Array.from({ length }, (_, i) => (i * 7) % 256);
    assert.equal(toBase64(bytes), Buffer.from(bytes).toString("base64"));
    assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
  }
  const original = sample();
  const copy = duplicateProject(manifest, original);
  assert.notEqual(copy.id, original.id);
  assert.equal(copy.name, "Cópia de Meu café");
  assert.deepEqual(copy.values, original.values);
  assert.deepEqual(copy.assets.logo.bytes, pngBytes);
  assert.equal(copy.revision, 1);
});

test("projetos: serialização, import e rejeições", () => {
  const text = serializeProject(manifest, sample());
  const parsed = parseProjectFile(manifest, text);
  assert.deepEqual(parsed.assets.logo.bytes, pngBytes);
  assert.equal(parsed.name, "Meu café");
  assert.ok(!("file" in parsed.assets.logo));
  const data = JSON.parse(text);
  const bad = patch => JSON.stringify({ ...data, ...patch });
  const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>").toString("base64");
  const big = Buffer.concat([png, Buffer.alloc(2_000_000)]).toString("base64");
  for (const text of [
    bad({ template: "outro" }), bad({ schemaVersion: 2 }), bad({ format: "x" }),
    bad({ assets: { logo: { type: "image/png", data: svg } } }),
    bad({ assets: { logo: { type: "image/png", data: big } } }),
    bad({ values: { name: 5 } }), "{não é json", "x".repeat(8 * 1024 * 1024 + 1),
  ]) assert.throws(() => parseProjectFile(manifest, text));
  const polluted = parseProjectFile(manifest, '{"format":"' + PROJECT_FORMAT + '","schemaVersion":1,"template":"cafe-aurora","name":"a","values":{"__proto__":{"x":1},"name":"b"},"assets":{"__proto__":{"data":"AAAA"}}}');
  assert.deepEqual(polluted.values, { name: "b" });
  assert.equal({}.x, undefined);
  assert.deepEqual(polluted.assets, {});
});

test("projetos: personalizacao.json legado converte-se num projeto sem imagens", () => {
  const { values } = validateConfig(manifest, { name: "Legado" });
  const parsed = parseProjectFile(manifest, exportConfig(manifest, values, new Map()));
  assert.equal(parsed.values.name, "Legado");
  assert.deepEqual(parsed.assets, {});
});

test("projetos: migrações em cadeia, falhas e versões futuras", () => {
  const migrations = { 1: r => ({ ...r, a: 1 }), 2: r => ({ ...r, b: r.a + 1 }) };
  const original = { schemaVersion: 1, values: {} };
  const { record, migrated } = migrateProject(original, migrations, 3);
  assert.deepEqual([record.schemaVersion, record.a, record.b, migrated], [3, 1, 2, true]);
  assert.deepEqual(original, { schemaVersion: 1, values: {} });
  assert.throws(() => migrateProject(original, { 1: r => r, 2: () => { throw new Error("falha"); } }, 3), /falha/);
  assert.deepEqual(original, { schemaVersion: 1, values: {} });
  assert.equal(migrateProject({ schemaVersion: 99 }).readOnly, true);
  assert.equal(inspectProject(manifest, { ...sample(), schemaVersion: 99 }).status, "future");
});

test("projetos: validateProject marca registos danificados sem lançar", () => {
  assert.equal(validateProject(manifest, sample()).valid, true);
  for (const value of [null, 5, { ...sample(), values: { name: 1 } }, { ...sample(), template: "x" },
    { ...sample(), assets: { logo: { type: "image/png", bytes: new Uint8Array([1, 2, 3]) } } },
    { ...sample(), assets: { logo: { type: "image/png", bytes: new Uint8Array(2_000_000) } } }]) {
    assert.equal(validateProject(manifest, value).valid, false);
    assert.equal(inspectProject(manifest, value).status, "damaged");
  }
});

test("projetos: Recipe em registos novos, legados e ficheiros portáteis", () => {
  const traco = manifests.get("traco-remodelacoes");
  const recipe = { id: "construction-estimator", version: 1, enabled: false,
    fields: { width: 7.25, customer: "Ana" }, parameters: { vatRateBp: 2300, globalDiscountBp: 0 },
    labels: { "pt-PT": { action: "Calcular agora" }, en: { action: "Calculate now" } } };
  const old = createProject(traco);
  assert.equal(projectState(traco, old).recipe, undefined);
  const original = createProject(traco, { recipe });
  const copy = duplicateProject(traco, original);
  assert.deepEqual(copy.recipe, recipe);
  assert.notEqual(copy.recipe.fields, original.recipe.fields);
  assert.deepEqual(projectState(traco, original).recipe, recipe);
  const file = serializeProject(traco, original);
  assert.deepEqual(parseProjectFile(traco, file).recipe, recipe);
  assert.deepEqual(parseProjectFile(traco, exportConfig(traco, {}, new Map(), undefined, undefined, recipe)).recipe, recipe);
  const invalid = { ...original, recipe: { ...recipe, version: 2 } };
  assert.equal(inspectProject(traco, invalid).status, "damaged");
  assert.equal(inspectProject(traco, { ...invalid, schemaVersion: 2 }).status, "future");
  assert.throws(() => parseProjectFile(traco, file.replace('"version": 1', '"version": 2')), /Recipe/);
});

test("projetos: browser (guardar, retomar, gerir, falhas e privacidade)", { timeout: 240000 }, async t => {
  const server = spawn(process.execPath, ["scripts/showcase-server.mjs"], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => server.kill());
  const base = await new Promise((resolve, reject) => {
    server.stdout.on("data", data => { const url = String(data).match(/http:\/\/\S+/); if (url) resolve(url[0]); });
    server.once("exit", code => reject(new Error(`Servidor terminou com o código ${code}.`)));
  });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const route = `${base}/personalizar/cafe-aurora/`;
  const requests = [];
  const newContext = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    await context.route("**/*", r => {
      const url = new URL(r.request().url());
      requests.push({ method: r.request().method(), url: r.request().url() });
      return url.origin === base ? r.continue() : r.abort();
    });
    return context;
  };
  const open = async context => {
    const page = await context.newPage();
    page.on("dialog", dialog => dialog.accept());
    await page.goto(route);
    await page.locator("#projects-status").waitFor({ state: "attached" });
    await page.getByRole("button", { name: "Guardar projeto" }).waitFor();
    await page.waitForFunction(() => !document.querySelector("#project-save").disabled || document.querySelector("#projects-status").textContent);
    return page;
  };
  const upload = { name: "foto.png", mimeType: "image/png", buffer: png };
  const items = page => page.locator("#project-list li");
  const idb = (page, fn, arg) => page.evaluate(async ([source, arg]) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("template-space-personalizador");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("projects", "readwrite");
    const result = await new Promise((resolve, reject) => {
      const out = new Function("store", "arg", `return (${source})(store, arg)`)(tx.objectStore("projects"), arg);
      out.onsuccess = () => resolve(out.result);
      out.onerror = () => reject(out.error);
    });
    db.close();
    return result;
  }, [fn.toString(), arg]);

  const context = await newContext();
  const page = await open(context);
  const name = page.getByLabel("Nome", { exact: true });
  const projectName = page.getByLabel("Nome do projeto");

  // 1. Guardar e retomar
  await name.fill("Café Guardado");
  await page.getByLabel("Logótipo", { exact: true }).setInputFiles(upload);
  await page.getByLabel("Texto alternativo da fotografia").fill("x");
  await projectName.fill("Primeiro");
  await page.getByRole("button", { name: "Guardar projeto" }).click();
  await page.getByRole("button", { name: "Abrir Primeiro" }).waitFor();
  assert.ok(await page.locator("#project-list img").count() === 1);
  await page.reload();
  await page.getByRole("button", { name: "Abrir Primeiro" }).click();
  await page.waitForFunction(() => document.querySelector("#field-name").value === "Café Guardado" &&
    !document.querySelector('[data-remove="logo"]').hidden);
  await page.frameLocator("#device-frame").getByRole("link", { name: "Café Guardado, início" }).waitFor();
  assert.equal(await page.locator("#image-rights").isChecked(), false);
  assert.equal(await page.locator("#customizer-rights").isVisible(), true);

  // 4. ZIP a partir do projeto aberto, sem metadados do projeto
  await page.locator("#field-about-alt").evaluate(() => {});
  await page.getByLabel("Tenho direitos sobre as imagens carregadas").check();
  const [zip] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descarregar ZIP personalizado" }).click()]);
  const entries = readZip(await readFile(await zip.path()));
  const config = entries.find(entry => entry.name.endsWith("personalizacao.json")).data.toString();
  const [json] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar configuração (.json)" }).click()]);
  assert.equal(config, (await readFile(await json.path())).toString());
  const projectId = await idb(page, store => store.getAllKeys());
  for (const entry of entries) {
    const text = entry.data.toString("latin1");
    assert.ok(!text.includes(projectId[0]) && !text.includes("Primeiro"), entry.name);
  }

  // 2. Múltiplos projetos
  await page.getByRole("button", { name: "Novo projeto" }).click();
  await projectName.fill("Segundo");
  await page.getByRole("button", { name: "Guardar projeto" }).click();
  await page.getByRole("button", { name: "Abrir Segundo" }).waitFor();
  await page.getByRole("button", { name: "Duplicar Primeiro" }).click();
  await page.getByRole("button", { name: "Abrir Cópia de Primeiro" }).waitFor();
  await page.getByRole("button", { name: "Apagar Segundo" }).click();
  await page.waitForFunction(() => document.querySelectorAll("#project-list li").length === 2);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll("#project-list li").length === 2);
  assert.equal(await page.getByRole("button", { name: "Abrir Segundo" }).count(), 0);

  // 3. Export e import
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar Primeiro" }).click()]);
  assert.equal(file.suggestedFilename(), "cafe-aurora-projeto-primeiro.json");
  const exported = await readFile(await file.path());
  await page.getByRole("button", { name: "Apagar Primeiro" }).click();
  await page.waitForFunction(() => document.querySelectorAll("#project-list li").length === 1);
  await page.getByLabel("Importar projeto (.json)").setInputFiles({ name: "p.json", mimeType: "application/json", buffer: exported });
  await page.getByRole("button", { name: "Abrir Primeiro" }).click();
  await page.waitForFunction(() => document.querySelector("#field-name").value === "Café Guardado" &&
    !document.querySelector('[data-remove="logo"]').hidden);

  // 10. axe
  for (const theme of ["light", "dark"]) {
    await page.locator("#theme").selectOption(theme);
    const required = ["region", "landmark-one-main", "page-has-heading-one", "heading-order", "label", "image-alt", "button-name", "link-name", "color-contrast"];
    const { violations } = await new AxeBuilder({ page }).exclude("iframe").analyze();
    assert.deepEqual(violations.filter(item => required.includes(item.id) || ["serious", "critical"].includes(item.impact))
      .map(({ id, nodes }) => [id, nodes.map(node => node.target)]), [], theme);
  }

  // 7. Recuperação
  await idb(page, store => store.put({ id: "ruim", template: "cafe-aurora", name: "Estragado", values: 5, assets: null }));
  const future = { id: "futuro", template: "cafe-aurora", schemaVersion: 99, name: "Do futuro", revision: 3, createdAt: "x", updatedAt: "x", values: {}, assets: {}, extra: new Uint8Array([1, 2, 3]) };
  await idb(page, (store, value) => store.put(value), future);
  await page.reload();
  await page.getByRole("button", { name: "Abrir Primeiro" }).waitFor();
  assert.match(await items(page).filter({ hasText: "Estragado" }).textContent(), /danificado/);
  assert.match(await items(page).filter({ hasText: "Do futuro" }).textContent(), /versão mais recente/);
  assert.equal(await page.getByRole("button", { name: "Abrir Estragado" }).count(), 0);
  await page.getByRole("button", { name: "Abrir Primeiro" }).click();
  await page.waitForFunction(() => document.querySelector("#field-name").value === "Café Guardado");
  await page.getByRole("button", { name: "Apagar Estragado" }).click();
  await page.waitForFunction(() => document.querySelectorAll("#project-list li").length === 3);
  assert.deepEqual(await idb(page, store => store.get("futuro")), future);

  // 5. Quota
  await name.fill("Valor intacto");
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = function () { throw new DOMException("cheio", "QuotaExceededError"); };
  });
  await page.getByRole("button", { name: "Guardar projeto" }).click();
  await page.waitForFunction(() => /Sem espaço/.test(document.querySelector("#projects-status").textContent));
  assert.equal(await name.inputValue(), "Valor intacto");
  assert.equal(await page.locator('[data-remove="logo"]').isHidden(), false);

  // 8. Conflito entre separadores
  const other = await open(context);
  await other.getByRole("button", { name: "Abrir Primeiro" }).click();
  await other.waitForFunction(() => document.querySelector("#field-name").value === "Café Guardado");
  await other.getByLabel("Nome", { exact: true }).fill("Outro separador");
  await other.getByRole("button", { name: "Guardar projeto" }).click();
  await other.waitForFunction(() => /guardado/.test(document.querySelector("#projects-status").textContent));
  const page2 = await open(context);
  assert.ok(page2);
  await page.reload();
  await page.getByRole("button", { name: "Abrir Primeiro" }).click();
  await page.waitForFunction(() => document.querySelector("#field-name").value === "Outro separador");
  await other.getByLabel("Nome", { exact: true }).fill("Terceira versão");
  await other.getByRole("button", { name: "Guardar projeto" }).click();
  await other.waitForFunction(() => /guardado/.test(document.querySelector("#projects-status").textContent));
  await page.getByLabel("Nome", { exact: true }).fill("Conflito");
  await page.getByRole("button", { name: "Guardar projeto" }).click();
  await page.waitForFunction(() => /alterado noutro separador/.test(document.querySelector("#projects-status").textContent));
  assert.equal(await page.locator("#project-conflict").isVisible(), true);
  const stored = await idb(other, store => store.getAll());
  assert.equal(stored.find(item => item.name === "Primeiro")?.values.name, "Terceira versão");

  // 9. Privacidade
  const frame = page.frames().find(item => item.url() === "about:srcdoc");
  assert.equal(await frame.evaluate(() => {
    try { indexedDB.open("template-space-personalizador"); return "acessível"; } catch (error) { return error.name; }
  }), "SecurityError");
  const ids = await idb(other, store => store.getAllKeys());
  assert.ok(requests.every(item => item.method === "GET"));
  assert.ok(requests.every(item => !ids.some(id => item.url.includes(id)) && !/Primeiro|Conflito/.test(decodeURIComponent(item.url))));
  await other.getByRole("button", { name: "Apagar todos os projetos deste browser" }).click();
  await other.waitForFunction(() => document.querySelectorAll("#project-list li").length === 0);
  assert.deepEqual(await idb(other, store => store.getAll()), []);

  // A Recipe acompanha o projeto ao alternar idiomas, guardar e reabrir.
  await other.goto(`${base}/personalizar/traco-remodelacoes/`);
  await other.locator("#recipe-width").fill("6");
  await other.locator("#recipe-premiumRate").fill("20.00");
  await other.locator("#recipe-vatRateBp").fill("2300");
  await other.locator("#recipe-globalDiscountBp").fill("1250");
  await other.locator("#recipe-finish").selectOption("premium");
  await other.locator("#recipe-label-pt-PT-action").fill("Calcular o projeto");
  await other.locator("#content-language").selectOption("en");
  await other.locator("#recipe-label-en-action").fill("Calculate the project");
  await other.locator("#recipe-enabled").uncheck();
  await other.locator("#project-name").fill("Obra");
  await other.locator("#project-save").click();
  await other.getByRole("button", { name: "Abrir Obra" }).waitFor();
  await other.reload();
  await other.getByRole("button", { name: "Abrir Obra" }).click();
  await other.waitForFunction(() => document.getElementById("recipe-width")?.value === "6");
  assert.equal(await other.locator("#recipe-label-en-action").inputValue(), "Calculate the project");
  assert.equal(await other.locator("#recipe-enabled").isChecked(), false);
  assert.equal(await other.locator("#recipe-globalDiscountBp").inputValue(), "1250");
  await other.locator("#recipe-enabled").check();
  const estimator = other.frameLocator("#device-frame");
  await estimator.getByRole("button", { name: "Calculate the project" }).click();
  assert.equal(await estimator.locator("#estimate-output").textContent(),
    new Intl.NumberFormat("en", { style: "currency", currency: "EUR" }).format(645.75));
  await other.locator("#content-language").selectOption("pt-PT");
  await estimator.getByRole("button", { name: "Calcular o projeto" }).click();
  await other.locator("#recipe-width").fill("0");
  await other.locator("#project-save").click();
  await other.locator("#projects-status").filter({ hasText: /1000 m/ }).waitFor();
  assert.equal((await idb(other, store => store.getAll())).find(item => item.name === "Obra").recipe.fields.width, 6);

  // 6. Armazenamento indisponível
  const bare = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await bare.addInitScript(() => { Object.defineProperty(window, "indexedDB", { value: undefined }); });
  const nostore = await bare.newPage();
  await nostore.goto(route);
  await nostore.waitForFunction(() => /não está disponível/.test(document.querySelector("#projects-status").textContent));
  assert.equal(await nostore.locator("#project-save").isDisabled(), true);
  await nostore.getByLabel("Nome", { exact: true }).fill("Sem projetos");
  await nostore.frameLocator("#device-frame").getByRole("link", { name: "Sem projetos, início" }).waitFor();
  await nostore.waitForFunction(() => !document.querySelector("#export-zip").disabled);
});

for (const [slug, fields, parameters] of [
  ["ar-sereno", { service: "repair", units: 20 }, { repairRate: "0.00", vatRateBp: 0 }],
  ["beiral-caleiros", { material: "zinc", pipes: 0 }, { zincRate: "34.50", globalDiscountBp: 1250 }],
]) {
  test(`projetos: Recipe ${slug} sobrevive à exportação e reabertura`, () => {
    const service = manifests.get(slug);
    const recipe = { ...service.recipe, enabled: false, fields, parameters,
      labels: { "pt-PT": { action: "Estimar agora" }, en: { action: "Estimate now" } } };
    const project = createProject(service, { recipe });
    const parsed = parseProjectFile(service, serializeProject(service, project));
    assert.deepEqual(projectState(service, parsed).recipe, recipe);
    assert.deepEqual(duplicateProject(service, parsed).recipe, recipe);
    assert.equal(projectState(service, createProject(service)).recipe, undefined);
    const traco = manifests.get("traco-remodelacoes");
    assert.throws(() => createProject(service, { recipe: { ...recipe, ...traco.recipe } }), /Recipe/);
  });
}
