import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { before, after, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { chromium } from 'playwright';
import { catalog, validateManifest } from '../scripts/customizer-catalog.mjs';
import { applyCustomization } from '../scripts/customizer/apply.mjs';
import { templateVariant } from '../scripts/localized-content.mjs';
import { listTemplateDirectories, renderShowcasePage, templateArea } from '../scripts/showcase-lib.mjs';
import { areaLabel, hasEnglishDescription } from '../scripts/showcase/i18n.mjs';
import { buildTemplateZip } from '../scripts/template-package.mjs';
import { readZip } from '../scripts/zip-lib.mjs';

const collection = [
  ['ar-sereno', 'Ar Sereno Climatização', 'area', { service: 'install', units: 1, area: 20, prepared: 'no', access: 'easy' }],
  ['beiral-caleiros', 'Beiral Caleiros', 'length', { service: 'install', length: 10, material: 'pvc', floors: 1, pipes: 0, cleanup: 'no' }],
  ['traco-remodelacoes', 'Traço Remodelações', 'area', { service: 'kitchen', area: 12, finish: 'base', demolition: 'no' }],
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

      const estimate = runInNewContext(files.get('assets/estimate.js').toString() + '\nestimateRange');
      const range = estimate(input);
      assert.ok(range.min > 0 && range.min < range.max);
      assert.ok(estimate({ ...input, [size]: input[size] + 10 }).min >= range.min);
      assert.equal(estimate({ ...input, [size]: '' }), null);
      assert.equal(estimate({ ...input, [size]: -1 }), null);
      assert.equal(estimate({ ...input, service: 'constructor' }), null);

      const suffix = language === 'en' ? '.en' : '';
      const { default: source } = await import(`../distribution/customizer/${slug}${suffix}.json`, { with: { type: 'json' } });
      const manifest = validateManifest(source, slug);
      const email = language === 'en' ? 'custom@example.test' : `ola@${slug}.example`;
      const variantFiles = language === 'en' ? applyCustomization({ manifest, files, values: { email } }) : files;
      const dir = path.join(tmp, language, slug);
      for (const [file, content] of variantFiles) {
        await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
        await writeFile(path.join(dir, file), content);
      }

      const page = await browser.newPage({ viewport: { width: 320, height: 800 }, offline: true });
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
        assert.match(await page.locator('output').textContent(), /€.*–.*€/);
        assert.match(await page.locator('#estimate-note').textContent(), /Valores fictícios|Fictional figures/);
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
        assert.deepEqual(errors, []);
        assert.deepEqual(remote, []);
      } finally {
        await page.close();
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
