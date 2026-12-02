import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { runInNewContext } from "node:vm";
import { chromium } from "playwright";
import { templateVariant } from "../scripts/localized-content.mjs";
import { readZip } from "../scripts/zip-lib.mjs";
import { verifyReleaseDir } from "../scripts/verify-blocks-release.mjs";

const slug = "traco-remodelacoes";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const distribution = JSON.parse(await readFile("distribution/manifest.json"));
const { codeLicense, bundledComponents: [bundle] } = distribution.templates[slug];
const standard = { width: 4, length: 5, finish: "standard" };
const premium = { width: 6, length: 5, finish: "premium" };
const commercial = { premiumRate: "20.00", vatRateBp: 2300 };
// Independent references from docs/personalizador.md and the collection suite.
const vectors = [
  ["demo", standard, {}, ["20.00", "250.00", "50.00", "300.00"]],
  ["manual", premium, { ...commercial, globalDiscountBp: 1250 }, ["30.00", "525.00", "120.75", "645.75"], "75.00"],
  ["undiscounted", premium, commercial, ["30.00", "600.00", "138.00", "738.00"]],
  ["zero", premium, { ...commercial, globalDiscountBp: 0 }, ["30.00", "600.00", "138.00", "738.00"]],
  ["rounding", { ...standard, width: 1, length: 1 }, { standardRate: "0.01", vatRateBp: 5000 }, ["1.00", "0.01", "0.01", "0.02"]],
  ["full-discount", standard, { globalDiscountBp: 10000 }, ["20.00", "0.00", "0.00", "0.00"]],
];

function checkForSecrets(bytes, label) {
  // Report only the surface. Keep matching values out of the TAP log.
  const signature = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-(?:proj-)?)[\w-]{20,}|\bAKIA[A-Z0-9]{16}\b|\b(?:api[_-]?key|access[_-]?token|password|client[_-]?secret)["']?\s*[:=]\s*["'][^"'\s]{12,}/i;
  assert.ok(!signature.test(bytes.toString()), `Possível segredo em ${label}`);
}

async function download(page, selector) {
  const button = page.locator(selector);
  await button.focus();
  const [file] = await Promise.all([page.waitForEvent("download"), button.press("Enter")]);
  return readFile(await file.path());
}

async function calculate(surface, money, expected) {
  await surface.locator("#estimate-width").press("Enter");
  await surface.locator("#estimate-output").filter({ hasText: money.format(Number(expected)) }).waitFor();
  assert.equal(await surface.locator("#estimate-output").textContent(), money.format(Number(expected)));
}

async function checkBreakdown(surface, language, money, [area, net, tax], discount) {
  const values = await surface.locator("#estimate-breakdown dd").allTextContents();
  assert.equal(values.length, 5);
  assert.equal(values[0], `${new Intl.NumberFormat(language).format(Number(area))} m²`);
  if (discount) assert.equal(values[2], money.format(Number(discount)));
  assert.equal(values[3], money.format(Number(net)));
  assert.equal(values[4], money.format(Number(tax)));
}

test("Traço PT/EN: importação versionada → Blocks → pré-visualização → ZIP offline", { timeout: 120_000 }, async t => {
  const evidenceFile = process.env.TRACO_STUDIO_EXPORTS;
  const strict = process.env.TRACO_REQUIRE_REAL_RELEASE === "1" || process.env.TRACO_REQUIRE_STUDIO_EXPORTS === "1";
  if (strict) {
    const releaseDir = process.env.BLOCKS_RELEASE_DIR;
    assert.ok(releaseDir, "BLOQUEADO: BLOCKS_RELEASE_DIR deve indicar os artefactos descarregados de https://blocks.elyvan-platform.workers.dev/downloads/headless/1.0.1/. Ação: libertar o proxy ou descarregar noutra máquina (npm run verify:blocks-release).");
    assert.ok(evidenceFile, "BLOQUEADO: TRACO_STUDIO_EXPORTS deve indicar o índice v2 dos exports reais PT/EN do Decision Studio (#423/#424). Ação: concluir #423/#424 com exports reais.");
    console.log("# release", JSON.stringify(await verifyReleaseDir(releaseDir)));
  }
  const evidence = evidenceFile && JSON.parse(await readFile(evidenceFile));
  if (evidenceFile) assert.ok(evidence && typeof evidence === "object", "Índice de exports inválido");
  if (strict) {
    assert.equal(evidence.schemaVersion, 2, "Índice de evidência deve ter schemaVersion 2");
    const { provenance = {} } = evidence;
    for (const key of ["studioRevision", "customizerRevision", "blocksRevision"]) {
      assert.match(provenance[key] ?? "", /^[a-f0-9]{40}$/, `BLOQUEADO: provenance.${key} deve ser uma revisão de 40 hexadecimais`);
    }
    assert.ok(!Number.isNaN(Date.parse(provenance.capturedAt)), "provenance.capturedAt deve ser uma data ISO");
  }
  const source = await readFile(`src/${slug}/${bundle.file}`);
  assert.equal(sha256(source), bundle.sha256);

  const dir = await mkdtemp(path.join(tmpdir(), "traco-handoff-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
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
    server.once("exit", code => reject(new Error(`Servidor terminou com o código ${code}`)));
  });
  const browser = await chromium.launch();
  t.after(() => browser.close());

  for (const language of ["pt-PT", "en"]) {
    for (const [name, fields, parameters, expected, discount] of vectors) {
      const external = Boolean(evidenceFile) && (name === "demo" || name === "manual");
      if (strict && (name === "demo" || name === "manual")) assert.ok(external);
      await t.test(`${language}/${name} (${external ? "export fornecido" : "vetor local"})`, async t => {
        const fixture = {
          schemaVersion: 1, template: slug, language, values: {}, assets: {},
          recipe: { id: "construction-estimator", version: 1, enabled: true, fields, parameters, labels: {} },
        };
        let bytes = Buffer.from(JSON.stringify(fixture));
        if (external) {
          const record = evidence[language]?.[name];
          assert.ok(record && typeof record.file === "string" && /^[a-f0-9]{64}$/.test(record.sha256),
            `BLOQUEADO: falta ficheiro ou SHA-256 de ${language}/${name}`);
          const root = path.dirname(path.resolve(evidenceFile));
          const target = path.resolve(root, record.file);
          assert.ok(!path.isAbsolute(record.file) && target.startsWith(root + path.sep), "Caminho do export fora do diretório do índice");
          const synthetic = Buffer.from(JSON.stringify(fixture));
          bytes = await readFile(target);
          if (strict) {
            assert.notEqual(sha256(bytes), sha256(synthetic), "Export igual à fixture sintética não é evidência real");
            const origin = [...JSON.stringify(JSON.parse(bytes)).matchAll(/"(?:source|origin|mode)":"(replay|fixture|synthetic|demo-replay)"/g)];
            assert.equal(origin.length, 0, "Export com origem replay/fixture não é validação transversal");
          }
          assert.equal(sha256(bytes), record.sha256, "SHA-256 do export do Studio");
        }
        checkForSecrets(bytes, "importação");
        const config = JSON.parse(bytes);
        assert.equal(config.schemaVersion, 1);
        assert.equal(config.template, slug);
        assert.equal(config.language, language);
        assert.equal(config.recipe.id, "construction-estimator");
        assert.equal(config.recipe.version, 1);
        assert.equal(config.recipe.enabled, true);
        for (const [key, value] of Object.entries(fields)) assert.ok(config.recipe.fields[key] === value, `Decisão ${key}`);
        for (const [key, value] of Object.entries(parameters)) assert.ok(config.recipe.parameters?.[key] === value, `Decisão ${key}`);

        const money = new Intl.NumberFormat(language, { style: "currency", currency: "EUR" });
        const context = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" });
        try {
          await context.route("**/*", route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
          const page = await context.newPage();
          page.setDefaultTimeout(10_000);
          await page.goto(base + templateVariant(slug, language).customizer);
          const preview = page.frameLocator("#device-frame");
          const status = page.locator("#customizer-status[role=status]");
          const importer = page.locator("#import-json");
          await preview.locator("#estimate-width").waitFor();
          await importer.focus();
          assert.ok(await importer.evaluate(input => input.matches(":focus-visible")));
          const importBytes = buffer => importer.setInputFiles({ name: "personalizacao.json", mimeType: "application/json", buffer });
          const importConfig = value => importBytes(Buffer.from(JSON.stringify(value)));
          const imported = () => status.filter({ hasText: /Configuração importada|Configuration imported/i }).waitFor();
          await importBytes(bytes);
          await imported();
          await calculate(preview, money, expected[3]);
          await checkBreakdown(preview, language, money, expected, discount);

          if (name === "manual") {
            for (const [invalid, error] of [
              [{ ...config, language: "fr" }, /idioma/i],
              [{ ...config, recipe: { ...config.recipe, version: 2 } }, /Recipe/i],
              [{ ...config, recipe: { ...config.recipe, parameters: { ...config.recipe.parameters, vatRateBp: 10001 } } }, /10000/],
              [{ ...config, recipe: { ...config.recipe, parameters: { ...config.recipe.parameters, marginBp: 1500 } } }, /marginBp|Recipe/i],
            ]) {
              await importConfig(invalid);
              await status.filter({ hasText: error }).waitFor();
              assert.equal(await preview.locator("#estimate-output").textContent(), money.format(645.75));
            }
          }
          await context.setOffline(true);
          const json = await download(page, "#export-json");
          checkForSecrets(json, "exportação JSON");
          const exported = JSON.parse(json);
          assert.equal(exported.language, language);
          assert.deepEqual(exported.recipe, config.recipe);
          await importBytes(json);
          await imported();
          await calculate(preview, money, expected[3]);
          const zip = await download(page, "#export-zip");
          const files = new Map();
          const zipDir = path.join(dir, language, name);
          for (const entry of readZip(zip)) {
            assert.match(entry.name, /^traco-remodelacoes\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:html|css|js|json|txt|md)$/i);
            const file = entry.name.slice(slug.length + 1);
            assert.ok(!files.has(file), "Entrada duplicada no ZIP");
            checkForSecrets(entry.data, file);
            files.set(file, entry.data);
            const target = path.join(zipDir, file);
            await mkdir(path.dirname(target), { recursive: true });
            await writeFile(target, entry.data);
          }
          assert.deepEqual(JSON.parse(files.get("personalizacao.json")), exported);
          assert.equal(sha256(files.get(bundle.file)), bundle.sha256);
          const legalText = await readFile(`distribution/licenses/${distribution.licenses[codeLicense].file}`, "utf8");
          assert.equal(files.get("LICENSE.txt").toString().split("\n\n").slice(1).join("\n\n"), legalText);
          const notices = files.get("THIRD-PARTY.md").toString();
          for (const credit of bundle.credits) {
            assert.ok(notices.includes(credit.name) && notices.includes(credit.source));
            for (const file of [credit.licenseFile, credit.noticeFile].filter(Boolean)) {
              assert.ok(notices.includes((await readFile(`distribution/recipes/${file}`, "utf8")).trim()), file);
            }
          }

          const offline = await browser.newContext({ offline: true, viewport: { width: 320, height: 800 } });
          try {
            const local = await offline.newPage();
            local.setDefaultTimeout(10_000);
            const remote = [];
            const errors = [];
            local.on("request", request => { if (!request.url().startsWith("file:")) remote.push("pedido externo"); });
            local.on("pageerror", () => errors.push("erro JavaScript"));
            await local.goto(pathToFileURL(path.join(zipDir, "index.html")).href);
            assert.equal(await local.locator("html").getAttribute("lang"), language);
            const mapping = JSON.parse(await local.locator("#estimate-config").textContent());
            assert.deepEqual(mapping.parameters ?? {}, config.recipe.parameters);
            const engine = runInNewContext(files.get(bundle.file).toString() + "\nblocksRecipes");
            const result = engine.run("construction-estimator", { ...mapping.constants, width: String(fields.width), length: String(fields.length), finish: fields.finish }, mapping.parameters);
            assert.equal(result.status, "completed");
            assert.deepEqual(["area", "net", "tax", "total"].map(key => result.outputs[key]), expected);
            if (discount) assert.equal(result.steps.quote.output.display.globalDiscount, discount);

            for (const width of [320, 390]) {
              await local.setViewportSize({ width, height: 800 });
              assert.ok(await local.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            }
            await calculate(local, money, expected[3]);
            assert.equal(await local.locator("#estimate-output").getAttribute("aria-live"), "polite");
            await checkBreakdown(local, language, money, expected, discount);
            if (discount) {
              await local.locator("#estimate-width").fill("3");
              await calculate(local, money, "322.88");
              await local.locator("#estimate-width").fill("1001");
              await local.locator("#estimate-width").press("Enter");
              assert.equal(await local.locator("#estimate-width").getAttribute("aria-invalid"), "true");
              assert.match(await local.locator("#estimate-error[role=status]").textContent(), /Verifique|Check/);
              assert.equal(await local.locator("#estimate-output").textContent(), "");
            }
            assert.deepEqual(errors, []);
            assert.deepEqual(remote, []);
          } finally {
            await offline.close();
          }
          t.diagnostic(`import SHA-256=${sha256(bytes)}; Blocks SHA-256=${bundle.sha256}; motor/preview/ZIP: área=${expected[0]}, líquido=${expected[1]}, IVA=${expected[2]}, total=${expected[3]} EUR`);
        } finally {
          await context.close();
        }
      });
    }
  }
});
