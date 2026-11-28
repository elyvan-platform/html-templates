import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright";
import { CF_MAX_FILES, CF_MAX_FILE_BYTES, buildStatic } from "../scripts/build-static.mjs";
import { auditAll, auditTemplate, loadManifest } from "../scripts/license-audit.mjs";
import {
  listTemplateDirectories,
  renderShowcasePage,
  renderTemplateViewerPage,
  srcDir,
} from "../scripts/showcase-lib.mjs";
import { packageFileContent, renderThirdParty } from "../scripts/template-package.mjs";
import { createZip, readZip } from "../scripts/zip-lib.mjs";

let tmp, out, templates, manifest;

before(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), "downloads-"));
  out = path.join(tmp, "dist");
  await buildStatic({ outDir: out });
  templates = await listTemplateDirectories();
  manifest = await loadManifest();
});
after(() => fs.rm(tmp, { recursive: true, force: true }));

test("zip-lib: ida e volta, determinismo e rejeições", () => {
  const entries = [
    { name: "pasta/ação.txt", data: "olá ".repeat(100) },
    { name: "a.bin", data: Buffer.from([0, 255, 1, 254, 7]) },
  ];
  const zip = createZip(entries);
  assert.deepEqual(zip, createZip([...entries].reverse()));
  const read = readZip(zip);
  assert.deepEqual(read.map((e) => e.name), ["a.bin", "pasta/ação.txt"]);
  assert.deepEqual(read[0].data, entries[1].data);
  assert.equal(read[1].data.toString(), entries[0].data);
  assert.throws(() => createZip([{ name: "../x", data: "x" }]));
  assert.throws(() => createZip([{ name: "/abs", data: "x" }]));
  const bad = Buffer.from(createZip([{ name: "a.bin", data: Buffer.from([1, 2, 3]) }]));
  bad[30 + "a.bin".length] ^= 0xff;
  assert.throws(() => readZip(bad), /CRC/);
});

test("ZIPs por template: conteúdo, licença e quotas", async () => {
  for (const t of templates) {
    const zipPath = path.join(out, "downloads", `${t.slug}.zip`);
    const stat = await fs.stat(zipPath);
    assert.ok(stat.size < CF_MAX_FILE_BYTES);
    const entries = readZip(await fs.readFile(zipPath));
    const names = new Map(entries.map((e) => [e.name, e.data]));
    for (const name of names.keys()) {
      assert.ok(name.startsWith(`${t.slug}/`), name);
      assert.ok(!/_thumbnails|\.tmp\.|\.DS_Store/.test(name), name);
    }
    for (const f of ["index.html", "README.md", "LICENSE.txt", "THIRD-PARTY.md"]) assert.ok(names.has(`${t.slug}/${f}`), f);
    const audit = await auditTemplate(t.slug, { srcDir, manifest });
    assert.ok(names.get(`${t.slug}/LICENSE.txt`).toString().endsWith(audit.licenseText));
    assert.ok(names.get(`${t.slug}/README.md`).toString().includes(audit.license));
    for (const f of audit.files) {
      if (f === "README.md") continue;
      assert.deepEqual(names.get(`${t.slug}/${f}`), packageFileContent(f, await fs.readFile(path.join(srcDir, t.slug, f))), f);
    }
    assert.doesNotMatch(names.get(`${t.slug}/THIRD-PARTY.md`).toString(), /Unsplash|Google Fonts/);
  }
  const count = async (dir) => {
    let n = 0;
    for (const e of await fs.readdir(dir, { withFileTypes: true })) n += e.isDirectory() ? await count(path.join(dir, e.name)) : 1;
    return n;
  };
  assert.ok((await count(out)) < CF_MAX_FILES);
});

test("extração: referências locais resolvem e template abre sem rede", { timeout: 300000 }, async () => {
  const dest = path.join(tmp, "extracted");
  const refRe = /\b(?:href|src|poster|data-href)\s*=\s*["']([^"']*)["']|url\(\s*["']?([^"')]*)|@import\s+["']([^"']+)/gi;
  const ignored = /^(https?:|mailto:|tel:|data:|javascript:|#|\/\/|sms:|whatsapp:)/i;
  for (const t of templates) {
    for (const e of readZip(await fs.readFile(path.join(out, "downloads", `${t.slug}.zip`)))) {
      const target = path.join(dest, e.name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, e.data);
    }
    const root = path.join(dest, t.slug);
    const walk = async (dir) => {
      for (const e of await fs.readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { await walk(full); continue; }
        if (!/\.(html|css)$/.test(e.name)) continue;
        const text = await fs.readFile(full, "utf8");
        for (const m of text.matchAll(refRe)) {
          const ref = (m[1] ?? m[2] ?? m[3] ?? "").trim();
          if (!ref || ignored.test(ref)) continue;
          assert.ok(!ref.startsWith("/"), `${full}: ${ref}`);
          const resolved = path.resolve(path.dirname(full), ref.split(/[?#]/)[0]);
          assert.ok(!path.relative(root, resolved).startsWith(".."), `${full}: ${ref} sai da pasta`);
          await fs.access(resolved).catch(() => assert.fail(`${full}: ${ref} não existe`));
        }
      }
    };
    await walk(root);
  }

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.route("**/*", (route) => (route.request().url().startsWith("file:") ? route.continue() : route.abort()));
    const queue = [...templates];
    const worker = async () => {
      const page = await context.newPage();
      for (let t; (t = queue.shift()); ) {
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        await page.goto(`file://${path.join(dest, t.slug, "index.html")}`, { waitUntil: "load" });
        const title = await page.title();
        const src = (await fs.readFile(path.join(srcDir, t.slug, "index.html"), "utf8")).match(/<title>([\s\S]*?)<\/title>/i)?.[1];
        assert.ok(title.length > 0 && src, t.slug);
        assert.ok((await page.locator("body").innerText()).trim().length > 0, `${t.slug}: body vazio`);
        assert.deepEqual(errors, [], `${t.slug}: erros de página`);
        page.removeAllListeners("pageerror");
      }
      await page.close();
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
  } finally {
    await browser.close();
  }
});

test("auditoria: manifesto completo e fixtures negativas", async () => {
  await auditAll();
  const fx = await fs.mkdtemp(path.join(tmp, "fx-"));
  const make = async (files) => {
    const d = await fs.mkdtemp(path.join(fx, "s-"));
    await fs.mkdir(path.join(d, "t"));
    for (const [n, c] of Object.entries(files)) await fs.writeFile(path.join(d, "t", n), c);
    return d;
  };
  const slug = "t";
  const evaluation = "todos-os-direitos-reservados";
  const makeAudit = async (files, extra = {}, inventory = files) => {
    const entry = {
      codeLicense: evaluation,
      suspended: false,
      files: Object.fromEntries(Object.entries(inventory).map(([name, content]) => [
        name, createHash("sha256").update(content).digest("hex"),
      ])),
      ...extra,
    };
    return auditTemplate(slug, {
      srcDir: await make(files),
      manifest: {
        ...manifest,
        remoteHosts: { "ok.example": { category: "link" } },
        templates: { [slug]: entry },
      },
    });
  };
  const html = '<a href="https://ok.example/">a</a>';
  const base = { "index.html": html };
  assert.ok(await makeAudit(base));
  await assert.rejects(makeAudit({ ...base, "f.woff2": "x" }, {}, base), /não declarado/);
  await assert.rejects(makeAudit({ ...base, "f.woff2": "x" }), /não declarado/);
  await assert.rejects(makeAudit({ "index.html": '<a href="https://evil.example/">a</a>' }), /host desconhecido/);
  await assert.rejects(makeAudit({ ...base, "i.svg": '<svg><image href="https://ok.example/a.png"/></svg>' }), /recurso carregado/);
  await assert.rejects(makeAudit({ ...base, "style.css": 'body{background:url(//ok.example/a.png)}' }), /recurso carregado/);
  await assert.rejects(makeAudit({ "index.html": '<svg><path/></svg>' }, {}, base), /Revisão de proveniência/);
  await assert.rejects(makeAudit(base, { codeLicense: "MIT" }), /MIT sem confirmação/);
  const grant = { holder: "Titular de teste", copyright: "Copyright (c) 2026 Titular de teste", proof: "registo de teste", files: ["index.html"] };
  const mit = await makeAudit(base, { codeLicense: "MIT", grant });
  assert.match(mit.licenseText, /Copyright \(c\) 2026 Titular de teste/);
  assert.match(mit.licenseText, /- index\.html/);
  assert.doesNotMatch(mit.licenseText, /\[COPYRIGHT\]/);
  const asset = {
    source: "obra de teste", holder: "Autora de teste", license: "Licença de teste",
    proof: "autorização de teste", credit: "Crédito obrigatório", redistributable: true,
    notice: "missing.txt",
  };
  const withAsset = { ...base, "f.woff2": "x" };
  await assert.rejects(makeAudit(withAsset, { assets: { "f.woff2": asset } }), /missing\.txt/);
  const thirdParty = await makeAudit(withAsset, { assets: {
    "f.woff2": { ...asset, notice: manifest.licenses[evaluation].file },
  } });
  assert.match(renderThirdParty({ name: "Teste" }, thirdParty), /Crédito obrigatório/);
  assert.match(renderThirdParty({ name: "Teste" }, thirdParty), /É permitido descarregar/);
});

test("catálogo: link de download no cartão e no viewer", async () => {
  const page = renderShowcasePage(templates);
  for (const t of templates) {
    assert.ok(page.includes(`href="/downloads/${t.slug}.zip" download`));
    const viewer = renderTemplateViewerPage(templates, t);
    assert.ok(viewer.includes(`href="/downloads/${t.slug}.zip" download`));
    const license = manifest.licenses[manifest.templates[t.slug].codeLicense];
    assert.ok(viewer.includes(`Licença: ${license.label}`));
    assert.ok(renderTemplateViewerPage(templates, t, { lang: "en" }).includes(`Licence: ${license.labelEn}`));
  }
  assert.match(page, /<div class="card-actions"><a href="\/src\//);
});

test("servidor Node: rota /downloads/", async () => {
  const server = spawn(process.execPath, ["scripts/showcase-server.mjs"], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
    stdio: ["ignore", "pipe", "ignore"],
  });
  try {
    const base = await new Promise((resolve, reject) => {
      server.stdout.on("data", (d) => { const m = String(d).match(/http:\/\/\S+/); if (m) resolve(m[0]); });
      server.once("exit", reject);
    });
    for (const { slug } of templates) {
      const res = await fetch(`${base}/downloads/${slug}.zip`);
      assert.equal(res.status, 200, slug);
      assert.equal(res.headers.get("content-type"), "application/zip");
      assert.equal(res.headers.get("content-disposition"), `attachment; filename="${slug}.zip"`);
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), await fs.readFile(path.join(out, "downloads", `${slug}.zip`)));
    }
    for (const p of ["/downloads/nao-existe.zip", "/downloads/..%2Fpackage.json", "/downloads/cafe-aurora"]) {
      assert.equal((await fetch(base + p)).status, 404, p);
    }
  } finally {
    server.kill();
  }
});
