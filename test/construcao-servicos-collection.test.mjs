import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { before, after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { catalog, validateManifest } from '../scripts/customizer-catalog.mjs';
import { recipeDescriptors } from '../scripts/customizer/recipe-registry.mjs';
import distribution from '../distribution/manifest.json' with { type: 'json' };
import { applyCustomization } from '../scripts/customizer/apply.mjs';
import { templateVariant } from '../scripts/localized-content.mjs';
import { listTemplateDirectories, renderShowcasePage, templateArea } from '../scripts/showcase-lib.mjs';
import { areaLabel, hasEnglishDescription } from '../scripts/showcase/i18n.mjs';
import { buildTemplateZip } from '../scripts/template-package.mjs';
import { readZip } from '../scripts/zip-lib.mjs';

const collection = [
  ['ar-sereno', 'Ar Sereno Climatização', 'area', { service: 'install', units: 1, area: 20, prepared: 'no', access: 'easy' }],
  ['beiral-caleiros', 'Beiral Caleiros', 'length', { service: 'install', length: 10, material: 'pvc', floors: 1, pipes: 0, cleanup: 'no' }],
  ['traco-remodelacoes', 'Traço Remodelações', 'width', { customer: 'Ana Silva', width: '4', length: '5', finish: 'standard' }],
];
const templates = await listTemplateDirectories();
let browser, tmp;

before(async () => {
  tmp = await mkdtemp(path.join(tmpdir(), 'construction-'));
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (tmp) await rm(tmp, { recursive: true, force: true });
});

test('manifesto oficial e composições locais correspondem aos SHA-256 registados', async () => {
  const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
  const release = 'distribution/recipes/blocks-headless-1.0.1';
  const sums = await readFile(`${release}/SHA256SUMS`, 'utf8');
  assert.equal(sha256(sums), '5cfb55a06747772dbfe80887b7d9fabf1ff6ef80f5e3ab5c75a1cbe1ab09c471');
  const manifest = await readFile(`${release}/manifest.json`);
  assert.equal(JSON.parse(manifest).version, '1.0.1');
  assert.ok(sums.includes(`${sha256(manifest)}  manifest.json\n`));
  const local = 'distribution/recipes/compositions';
  const localSums = await readFile(`${local}/SHA256SUMS`, 'utf8');
  for (const { id } of recipeDescriptors.filter(({ id }) => id !== 'construction-estimator')) {
    const file = `${id}.json`;
    assert.ok(localSums.includes(`${sha256(await readFile(`${local}/${file}`))}  ${file}\n`));
  }
});

for (const [slug, name, size, input] of collection) {
  test(`${slug}: catálogo, estimativa e ZIPs offline PT/EN`, async () => {
    const template = templates.find(item => item.slug === slug);
    assert.equal(template.name, name);
    assert.equal(templateArea(template), 'Construção e serviços');
    assert.equal(areaLabel(templateArea(template), 'en'), 'Construction and home services');
    assert.ok(template.description && hasEnglishDescription(slug));
    assert.equal(catalog.find(item => item.slug === slug).status, 'supported');

    for (const language of ['pt-PT', 'en']) {
      assert.equal(templateVariant(slug, language).language, language);
      const entries = readZip(await buildTemplateZip(template, { language }));
      const files = new Map(entries.map(({ name: file, data }) => {
        assert.ok(file.startsWith(`${slug}/`));
        return [file.slice(slug.length + 1), data];
      }));
      assert.match(files.get('LICENSE.txt').toString(), /todos os direitos reservados|all rights reserved/i);
      assert.ok(files.has('THIRD-PARTY.md'));
      const html = files.get('index.html').toString();
      assert.ok(html.includes(`<html lang="${language}">`));
      for (const [file, content] of files) {
        assert.match(file, /\.(?:html|css|js|md|txt)$/);
        if (/\.(?:html|css|js)$/.test(file)) assert.doesNotMatch(content.toString(), /https?:\/\/|@font-face/i);
      }
      for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) {
        assert.ok(html.includes(`id="${anchor}"`), anchor);
      }
      assert.doesNotMatch(html, /preço final garantido|orçamento fechado|reserva confirmada/i);
      assert.match(html, /mailto:ola@[^"]+\.example"/);
      assert.match(html, /tel:\+351210000000"/);

      const recipePilot = slug === 'traco-remodelacoes';
      {
        assert.match(files.get('THIRD-PARTY.md').toString(), /@blocks\/headless 1\.0\.1[\s\S]+Copyright \(c\) 2026 blocks contributors[\s\S]+Zod 4\.6\.7/);
        const { sha256 } = distribution.templates[slug].bundledComponents[0];
        const bundle = files.get('assets/blocks-recipes.js');
        assert.equal(createHash('sha256').update(bundle).digest('hex'), sha256);
        assert.match(bundle.toString(), /^\/\* @blocks\/headless 1\.0\.1 and Zod 4\.6\.7/);
        for (const asset of ['blocks-recipes.js', 'estimate.js']) {
          assert.deepEqual(files.get(`assets/${asset}`), await readFile(`src/traco-remodelacoes/assets/${asset}`));
        }
      }
      const descriptor = recipeDescriptors.find(item => item.slug === slug);
      const engine = runInNewContext(files.get('assets/blocks-recipes.js').toString() + '\nblocksRecipes');
      const recipe = engine.recipes[descriptor.id];
      assert.equal(engine.version, '1.0.1');
      if (recipePilot) {
        assert.equal(recipe.valid, true);
        const example = recipe.run(input);
        assert.equal(example.status, 'completed');
        for (const [key, value] of Object.entries({ area: '20.00', net: '250.00', tax: '50.00', total: '300.00' })) {
          assert.equal(example.outputs[key], value);
        }
        assert.equal(recipe.run({ ...input, finish: 'premium' }).outputs.total, '432.00');
        assert.equal(recipe.run({ ...input, width: '0.1', length: '0.1' }).outputs.total, '0.16');
        assert.equal(recipe.run({ ...input, width: '1000', length: '1000', finish: 'premium' }).outputs.total, '21600000.00');
        // References from the pinned official composition, run directly via
        // the Blocks v1 sources with the corresponding state or tax rate replaced.
        for (const [overrides, parameters, expected] of [
          [{}, { standardRate: '15.00' }, ['20.00', '300.00', '60.00', '360.00']],
          [{ finish: 'premium' }, { premiumRate: '21.00' }, ['20.00', '420.00', '84.00', '504.00']],
          [{ width: '0.1', length: '0.1' }, { vatRateBp: 1250 }, ['0.01', '0.13', '0.02', '0.15']],
          [{ width: '6', finish: 'premium' }, { premiumRate: '20.00', vatRateBp: 2300 },
            ['30.00', '600.00', '138.00', '738.00']],
          [{ width: '6.25', finish: 'premium' }, { premiumRate: '20.00', vatRateBp: 2300, globalDiscountBp: 1250 },
            ['31.25', '546.87', '125.78', '672.65']],
          [{}, { standardRate: '0.00', vatRateBp: 0, globalDiscountBp: 0 }, ['20.00', '0.00', '0.00', '0.00']],
          [{ width: '1', length: '1' }, { standardRate: '0.01', vatRateBp: 5000 }, ['1.00', '0.01', '0.01', '0.02']],
          [{}, { globalDiscountBp: 10000 }, ['20.00', '0.00', '0.00', '0.00']],
          [{ width: '1000', length: '1000' }, { standardRate: '10000000.00', vatRateBp: 10000 },
            ['1000000.00', '10000000000000.00', '10000000000000.00', '20000000000000.00']],
        ]) {
          const result = recipe.run({ ...input, ...overrides }, parameters);
          assert.equal(result.status, 'completed');
          assert.deepEqual(['area', 'net', 'tax', 'total'].map(key => result.outputs[key]), expected);
        }
        const discounted = recipe.run(input, { globalDiscountBp: 1250 });
        assert.equal(discounted.steps.quote.output.display.globalDiscount, '31.25');
        assert.equal(discounted.steps.document.output.values.fields.discount, '31.25');
        assert.equal(recipe.run(input).outputs.total, '300.00');
        assert.equal(recipe.run({ ...input, width: '1001' }, { standardRate: '15.00' }).status, 'failed');
        for (const parameters of [
          { premiumRate: '-5.00' }, { standardRate: '10000000.01' }, { vatRateBp: 10001 }, { vatRateBp: -1 },
          { globalDiscountBp: -1 }, { globalDiscountBp: 10001 }, { globalDiscountBp: 0.1 }, { globalDiscountBp: '500' },
          { unit: 'm' }, { marginBp: 1500 }, { terms: 'Example' }, JSON.parse('{"__proto__":8}'),
        ]) {
          assert.throws(() => recipe.run(input, parameters), /Invalid Construction Estimator parameters/);
        }
        for (const overrides of [{ width: '' }, { width: '-1' }, { width: '1001' }, { finish: 'constructor' }]) {
          assert.equal(recipe.run({ ...input, ...overrides }).status, 'failed');
        }
      } else {
        const example = { customer: 'Ana Silva', ...Object.fromEntries(
          Object.entries(input).map(([key, value]) => [key, String(value)])) };
        const hvac = slug === 'ar-sereno';
        const vectors = hvac ? [
          [{}, {}, '639.60'],
          [{ service: 'replace', units: '2', access: 'limited' }, { globalDiscountBp: 1250 }, '844.85'],
          [{ service: 'maintain' }, { vatRateBp: 0 }, '45.00'],
          [{ service: 'repair' }, { repairRate: '0.00' }, '0.00'],
          [{ service: 'repair', units: '20' }, { repairRate: '10000000.00', vatRateBp: 10000 }, '400000000.00'],
          [{ prepared: 'yes' }, {}, '510.45'],
        ] : [
          [{}, {}, '221.40'],
          [{ material: 'aluminium', floors: '2', pipes: '2', cleanup: 'yes' }, { globalDiscountBp: 1250 }, '445.57'],
          [{ service: 'clean' }, { vatRateBp: 0 }, '90.00'],
          [{ service: 'repair' }, { repairRate: '0.00', callOutFee: '0.00' }, '0.00'],
          [{ service: 'drain', length: '300' }, { drainRate: '10000000.00', callOutFee: '0.00', vatRateBp: 10000 }, '6000000000.00'],
          [{ material: 'zinc' }, {}, '467.40'],
        ];
        for (const [fields, parameters, total] of vectors) {
          const result = engine.run(descriptor.id, { ...example, ...fields }, parameters);
          assert.equal(result.status, 'completed', JSON.stringify(result.steps));
          assert.equal(result.outputs.total, total);
          assert.equal(result.steps.document.output.values.fields.grandTotal, total);
        }
        for (const [key, spec] of Object.entries(descriptor.fields)) {
          if (spec.min !== undefined) {
            for (const value of [spec.min, spec.max]) {
              assert.equal(recipe.run({ ...example, [key]: String(value) }).status, 'completed');
            }
            for (const value of ['', spec.min - 1, spec.max + 1, spec.min + 0.5]) {
              assert.equal(recipe.run({ ...example, [key]: String(value) }).status, 'failed');
            }
          }
          if (spec.options) assert.equal(recipe.run({ ...example, [key]: 'constructor' }).status, 'failed');
        }
      }

      const suffix = language === 'en' ? '.en' : '';
      const { default: source } = await import(`../distribution/customizer/${slug}${suffix}.json`, { with: { type: 'json' } });
      const manifest = validateManifest(source, slug);
      const customize = language === 'en' && !recipePilot;
      const email = customize ? 'custom@example.test' : `ola@${slug}.example`;
      const variantFiles = customize ? applyCustomization({ manifest, files, values: { email } }) : files;
      const dir = path.join(tmp, language, slug);
      for (const [file, content] of variantFiles) {
        await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
        await writeFile(path.join(dir, file), content);
      }

      const context = await browser.newContext({ viewport: { width: 320, height: 800 }, offline: true });
      const page = await context.newPage();
      const remote = [];
      const errors = [];
      page.on('request', request => {
        if (!request.url().startsWith('file:')) remote.push(request.url());
      });
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(pathToFileURL(path.join(dir, 'index.html')).href);
        for (const width of [320, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 800 });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        }
        assert.equal(await page.locator('input, select, textarea').evaluateAll(fields =>
          fields.every(field => field.labels.length > 0)), true);
        await page.setViewportSize({ width: 320, height: 800 });
        const toggle = page.locator('.menu-toggle');
        await toggle.focus();
        await page.keyboard.press('Enter');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('#navegacao a').first().evaluate(link => link === document.activeElement), true);
        await page.keyboard.press('Escape');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
        assert.equal(await toggle.evaluate(button => button === document.activeElement), true);

        await page.locator('#estimate-form button').click();
        if (recipePilot) {
          const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
          const output = page.locator('#estimate-output');
          assert.equal(await output.textContent(), money.format(300));
          assert.equal(await output.getAttribute('aria-live'), 'polite');
          await page.locator('#estimate-finish').selectOption('premium');
          assert.equal(await output.textContent(), '');
          await page.locator('#estimate-form button').click();
          assert.equal(await output.textContent(), money.format(432));
          const { violations } = await new AxeBuilder({ page }).include('#estimativa').analyze();
          assert.deepEqual(violations.map(({ id }) => id), []);
          await page.locator('#estimate-width').fill('');
          await page.locator('#estimate-form button').click();
          assert.equal(await page.locator(':focus').getAttribute('id'), 'estimate-width');
          assert.equal(await page.locator('#estimate-width').getAttribute('aria-invalid'), 'true');
          assert.match(await page.locator('#estimate-error').textContent(), /Verifique|Check/);
        } else {
          const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
          assert.equal(await page.locator('#estimate-output').textContent(), money.format(slug === 'ar-sereno' ? 651.90 : 260.76));
          assert.match(await page.locator('#estimate-breakdown').textContent(), /IVA|VAT/);
          await page.locator(`#estimate-${size}`).fill('');
          await page.locator('#estimate-form button').click();
          assert.equal(await page.locator(`#estimate-${size}`).getAttribute('aria-invalid'), 'true');
          assert.match(await page.locator('#estimate-error').textContent(), /Verifique|Check/);
        }
        assert.match(await page.locator('#estimate-note').textContent(), /não vinculativa|non-binding/);
        const submit = page.locator('#request-form button');
        await submit.click();
        assert.equal(await page.locator(':focus').getAttribute('id'), 'request-name');
        assert.equal(await page.locator('#request-name').getAttribute('aria-invalid'), 'true');
        await page.locator('#request-name').fill('Nome de Teste');
        await page.locator('#request-area').fill('Concelho de Teste');
        await submit.click();
        assert.equal(await page.locator(':focus').getAttribute('id'), 'request-phone');
        await page.locator('#request-email').fill('reply@example.test');
        await page.locator('#request-message').fill('A & B?');
        await submit.click();
        assert.match(await page.locator('#request-status').textContent(), /ainda não enviado|awaiting sending/);
        const draft = new URL(await page.locator('#email-draft').getAttribute('href'));
        assert.equal(draft.protocol, 'mailto:');
        assert.equal(draft.pathname, email);
        assert.match(draft.searchParams.get('body'), /A & B\?/);
        await page.locator('#request-message').fill('Edited');
        assert.equal(await page.locator('#email-draft').isVisible(), false);
        if (recipePilot) {
          await writeFile(path.join(dir, 'incompatible.html'), html.replace('"schemaVersion":1', '"schemaVersion":2'));
          await page.goto(pathToFileURL(path.join(dir, 'incompatible.html')).href);
          assert.equal(await page.locator('#estimate-form button').isDisabled(), true);
          assert.match(await page.locator('#estimate-error').textContent(), /indisponível|unavailable/);
          assert.equal(await page.locator('#estimate-form a[href="#contactos"]').isVisible(), true);
          assert.equal(await page.locator('#request-form button').isEnabled(), true);
          for (const [name, invalid] of [
            ['missing', html.replace('"length":"length",', '')],
            ['duplicate', html.replace('"length":"length"', '"length":"width"')],
          ]) {
            await writeFile(path.join(dir, `${name}.html`), invalid);
            await page.goto(pathToFileURL(path.join(dir, `${name}.html`)).href);
            assert.equal(await page.locator('#estimate-form button').isDisabled(), true);
            assert.match(await page.locator('#estimate-error').textContent(), /indisponível|unavailable/);
          }

        }
        assert.deepEqual(errors, []);
        assert.deepEqual(remote, []);
      } finally {
        await context.close();
      }

      const noScript = await browser.newPage({ viewport: { width: 320, height: 800 }, javaScriptEnabled: false, offline: true });
      try {
        await noScript.goto(pathToFileURL(path.join(dir, 'index.html')).href);
        assert.equal(await noScript.locator('#navegacao').isVisible(), true);
        assert.equal(await noScript.locator('#request-form button').isDisabled(), true);
        assert.equal(await noScript.locator('#estimate-form button').isDisabled(), true);
      } finally {
        await noScript.close();
      }
    }
  });
}

test('a coleção aparece nos filtros desktop e mobile da montra PT/EN', async () => {
  for (const [lang, label] of [['pt-PT', 'Construção e serviços'], ['en', 'Construction and home services']]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
    try {
      await page.setContent(renderShowcasePage(templates, { lang }));
      await page.getByRole('button', { name: label, exact: true }).click();
      const cards = page.locator('.template-card:visible');
      assert.equal(await cards.count(), collection.length);
      for (const [, name] of collection) assert.equal(await cards.getByRole('heading', { name, exact: true }).count(), 1);
      await page.setViewportSize({ width: 390, height: 800 });
      const mobileFilter = page.locator('#area-select');
      await mobileFilter.selectOption('all');
      assert.equal(await cards.count(), templates.length);
      await mobileFilter.selectOption({ label });
      assert.equal(await cards.count(), collection.length);
    } finally {
      await page.close();
    }
  }
});
