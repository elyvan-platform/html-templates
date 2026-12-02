import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "playwright";
import http from "node:http";
import { promises as fs, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic } from "../scripts/build-static.mjs";
import { emptyStore, loadStoreSync, normalizeEvent, pruneStore, recordEvent } from "../scripts/metrics/aggregate.mjs";
import { createMetricsCollector } from "../scripts/metrics/collector.mjs";
import { resolveMetricsConfig } from "../scripts/metrics/config.mjs";
import { renderReport } from "../scripts/metrics-report.mjs";

const slugs = ["cafe-aurora", "saas-modern"];
let tmp;
before(async () => { tmp = await fs.mkdtemp(path.join(os.tmpdir(), "metrics-")); });
after(() => fs.rm(tmp, { recursive: true, force: true }));

test("configuração: desligada por omissão e validações", () => {
  assert.equal(resolveMetricsConfig({}).enabled, false);
  const siteUrl = "https://metrics.exemplo-real.pt";
  const config = endpoint => resolveMetricsConfig({
    METRICS_ENDPOINT: endpoint, METRICS_APPROVED_ENDPOINT: siteUrl + "/metrics",
  }, { siteUrl });
  assert.equal(config("/metrics").endpoint, "/metrics");
  assert.equal(config(siteUrl + "/metrics").endpoint, "/metrics");
  assert.equal(resolveMetricsConfig({}, { localCollector: true }).endpoint, "/metrics");
  for (const endpoint of ["//host", "http://metrics.exemplo-real.pt/metrics", siteUrl + "/metrics?x=1",
    siteUrl + "/metrics#fragment", "https://user@metrics.exemplo-real.pt/metrics", "https://other.invalid/metrics", "/other"]) {
    assert.throws(() => config(endpoint), /METRICS_ENDPOINT/, endpoint);
  }
  assert.equal(resolveMetricsConfig({ CF_WEB_ANALYTICS_TOKEN: "a".repeat(32) }).enabled, false);
});

test("normalizeEvent só aceita a allowlist", () => {
  const ok = normalizeEvent({ event: "download_click", slug: "cafe-aurora", lang: "en" }, { slugs });
  assert.deepEqual(ok, { event: "download_click", kind: null, slug: "cafe-aurora", lang: "en", value: null });
  for (const raw of [
    { event: "nope" }, { event: "download_click", slug: "inexistente" }, { event: "download_click" },
    { event: "download_click", slug: "cafe-aurora", email: "a@b.pt" }, { event: "feedback", slug: "cafe-aurora", value: "otimo" },
    { event: "feedback", slug: "cafe-aurora" }, { event: "page_view", kind: "viewer", lang: "fr" }, { event: "page_view" },
    { event: "__proto__" }, { event: ["page_view"], kind: "viewer" },
    { event: "download_served", slug: "cafe-aurora" }, { event: "feedback", slug: "cafe-aurora", value: "using" }, null, [], "x",
  ]) assert.equal(normalizeEvent(raw, { slugs }), null, JSON.stringify(raw));
});

test("recordEvent e pruneStore guardam só contadores e apagam após 90 dias", () => {
  const store = emptyStore();
  const ev = normalizeEvent({ event: "feedback", slug: "cafe-aurora", value: "using_now" }, { slugs });
  recordEvent(store, ev, "2026-01-01");
  recordEvent(store, ev, "2026-01-01");
  recordEvent(store, ev, "2026-04-01");
  assert.equal(Object.values(store.days["2026-01-01"])[0], 2);
  pruneStore(store, "2026-04-02", 90);
  assert.deepEqual(Object.keys(store.days), ["2026-04-01"]);
  for (const bucket of Object.values(store.days)) for (const n of Object.values(bucket)) assert.equal(typeof n, "number");
});

function listen(handler) {
  return new Promise(resolve => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}
const post = (server, body, headers = {}, method = "POST") => new Promise((resolve, reject) => {
  const req = http.request({ port: server.address().port, host: "127.0.0.1", agent: false, method, path: "/metrics", headers: { "content-type": "text/plain", origin: "https://site.exemplo-real.pt", ...headers } },
    res => { res.resume(); res.on("end", () => resolve(res.statusCode)); });
  req.on("error", reject);
  req.end(body);
});

test("coletor: validações, privacidade e contagem agregada", async () => {
  const file = path.join(tmp, "store.json");
  const collector = createMetricsCollector({ storeFile: file, slugs, allowedOrigins: ["https://site.exemplo-real.pt"], debounceMs: 10 });
  const server = await listen((req, res) => collector.handle(req, res));
  try {
    const valid = JSON.stringify({ event: "download_click", slug: "cafe-aurora", lang: "pt-PT" });
    const ua = { "user-agent": "MARCADOR-UA-123", cookie: "sid=MARCADOR-COOKIE" };
    assert.equal(await post(server, valid, ua), 204);
    assert.equal(await post(server, valid, { origin: "https://site.exemplo-real.pt" }), 204);
    assert.equal(await post(server, valid, { origin: "https://mau.example.org" }), 400);
    assert.equal(await post(server, "x".repeat(600), { "transfer-encoding": "chunked" }), 413);
    assert.equal(await post(server, "", {}, "GET"), 405);
    assert.equal(await post(server, "{nope"), 400);
    assert.equal(await post(server, valid, { "content-type": "text/html" }), 400);
    assert.equal(await post(server, JSON.stringify({ event: "download_click", slug: "cafe-aurora", email: "a@b.pt" })), 400);
    assert.equal(await post(server, valid, { origin: "" }), 400);
    assert.equal(await post(server, valid, { dnt: "1" }), 204);
    assert.equal(await post(server, valid, { "sec-gpc": "1" }), 204);
    await collector.flush();
    const raw = await fs.readFile(file, "utf8");
    assert.doesNotMatch(raw, /MARCADOR|127\.0\.0\.1|::1|a@b\.pt/);
    const day = Object.values(JSON.parse(raw).days)[0];
    assert.equal(day["download_click||cafe-aurora|pt-PT|"], 2);
    assert.equal(Object.keys(day).length, 1);
  } finally { server.close(); }
});

test("cliente: análise estática do metrics.js", () => {
  const src = readFileSync(new URL("../scripts/showcase/metrics.js", import.meta.url), "utf8");
  for (const forbidden of [/document\.cookie/, /userAgent/, /screen\./, /canvas/i, /document\.referrer/, /location\.search/, /location\.href/]) assert.doesNotMatch(src, forbidden);
  assert.match(src, /globalPrivacyControl/);
  assert.match(src, /doNotTrack/);
  assert.match(src, /referrerPolicy: 'no-referrer'/);
  for (const [, key] of src.matchAll(/localStorage\.\w+\(([^)]*)\)/g)) assert.match(key, /^OPT_OUT_KEY/);
});

test("renderReport: limites, níveis e store vazio", () => {
  const empty = renderReport(emptyStore(), { days: 30, today: "2026-05-01" });
  assert.match(empty, /Limites e interpretação/);
  assert.match(empty, /não medido/);
  const store = emptyStore();
  recordEvent(store, { event: "feedback", slug: "cafe-aurora", value: "using" }, "2026-04-30");
  recordEvent(store, { event: "download_served", slug: "cafe-aurora", lang: "pt-PT" }, "2026-04-30");
  const report = renderReport(store, { days: 30, today: "2026-05-01" });
  assert.match(report, /N3 Adoção declarada \| `feedback:using_now` \| 0/);
  assert.match(report, /Uso ou intenção \(histórico\) \| 1/);
  assert.match(report, /cafe-aurora \| 1/);
});

test("build: sem métricas o HTML não muda; com métricas há atributos, feedback e 404 limpo", async () => {
  const plain = path.join(tmp, "plain");
  const on = path.join(tmp, "on");
  const origin = "https://html-templates.elyvan-platform.workers.dev";
  const metrics = resolveMetricsConfig({
    METRICS_ENDPOINT: "/metrics", METRICS_APPROVED_ENDPOINT: origin + "/metrics",
  }, { siteUrl: origin });
  const { templates } = await buildStatic({ outDir: plain, metrics });
  await buildStatic({ outDir: on, publicBuild: true, origin, metrics });
  const slug = templates[0].slug;
  const read = (dir, ...parts) => fs.readFile(path.join(dir, ...parts), "utf8");
  for (const file of [["index.html"], ["en", "index.html"], ["templates", slug, "index.html"], ["guia", "publicar", "index.html"]]) {
    assert.doesNotMatch(await read(plain, ...file), /metrics-config|data-metric|cloudflareinsights|feedback/, file.join("/"));
  }
  const viewer = await read(on, "templates", slug, "index.html");
  assert.match(viewer, /data-metric="download_click"/);
  assert.match(viewer, /data-metrics-feedback="using_now"/);
  assert.doesNotMatch(viewer, /cloudflareinsights/);
  const config = viewer.match(/id="metrics-config">([^<]*)</)[1];
  assert.deepEqual(JSON.parse(config), { endpoint: "/metrics", kind: "viewer", slug, lang: "pt-PT" });
  assert.match(await read(on, "en", "index.html"), /id="metrics-config"/);
  assert.doesNotMatch(await read(on, "404.html"), /metrics|data-metric/);
});

test("coletor: rajada, concorrência, aborto e prazo de leitura", async () => {
  let time = 0;
  const file = path.join(tmp, "limits.json");
  const collector = createMetricsCollector({
    storeFile: file, slugs, allowedOrigins: ["https://site.exemplo-real.pt"],
    burst: 2, maxReading: 1, rateClock: () => time, readTimeoutMs: 200,
  });
  const server = await listen((req, res) => {
    collector.handle(req, res);
    if (req.headers["x-slow"]) server.emit("slow", req);
  });
  const valid = JSON.stringify({ event: "page_view", kind: "viewer" });
  async function slowRequest() {
    const started = once(server, "slow");
    const request = http.request({
      host: "127.0.0.1", port: server.address().port, method: "POST",
      headers: { origin: "https://site.exemplo-real.pt", "content-type": "text/plain", "x-slow": "1" },
    });
    request.on("error", () => {});
    request.write("{");
    const [incoming] = await started;
    return { request, incoming };
  }
  try {
    const { request: slow, incoming } = await slowRequest();
    assert.equal(await post(server, valid), 429);
    const aborted = new Promise(resolve => incoming.once("close", resolve));
    slow.destroy();
    await aborted;
    assert.equal(await post(server, valid), 204);
    assert.equal(await post(server, valid), 429);
    time += 2000;
    const { request: hanging } = await slowRequest();
    const [response] = await once(hanging, "response");
    assert.equal(response.statusCode, 408);
    response.resume();
    assert.equal(await post(server, valid), 204);
    await collector.flush();
  } finally { server.close(); }
});

test("coletor: mantém a janela UTC persistida em repouso e no reinício", async () => {
  const file = path.join(tmp, "retention.json");
  await fs.writeFile(file, JSON.stringify({
    version: 1, days: {
      "2026-01-01": { "feedback||cafe-aurora||using": 2 },
      "2026-01-02": { "download_served||cafe-aurora||": 1 },
      "2026-01-03": { "download_served||cafe-aurora||": 1 },
    },
  }));
  let date = new Date("2026-04-01T23:59:59Z");
  const collector = createMetricsCollector({ storeFile: file, now: () => date });
  await collector.ready;
  assert.deepEqual(Object.keys(loadStoreSync(file).days), ["2026-01-02", "2026-01-03"]);
  date = new Date("2026-04-02T00:00:00Z");
  await collector.maintain();
  const restarted = createMetricsCollector({ storeFile: file, now: () => date });
  await restarted.ready;
  assert.deepEqual(Object.keys(restarted.store.days), ["2026-01-03"]);
  await fs.writeFile(file, "{broken");
  assert.throws(() => createMetricsCollector({ storeFile: file }), /ler o ficheiro/);
  assert.equal(await fs.readFile(file, "utf8"), "{broken");
});

async function startShowcase(t, env) {
  const server = spawn(process.execPath, ["scripts/showcase-server.mjs"], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0", METRICS_STORE: "", METRICS_FEEDBACK: "", ...env },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const closed = once(server, "close");
  t.after(async () => { server.kill(); await closed; });
  const [chunk] = await Promise.race([
    once(server.stdout, "data"),
    closed.then(([code]) => { throw new Error(`Showcase exit=${code}`); }),
  ]);
  return String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
}

test("browser: TESTE LOCAL — HTML Templates, ações e preferências", { timeout: 30000 }, async t => {
  const file = path.join(tmp, "test-html-templates.json");
  const url = await startShowcase(t, { METRICS_STORE: file });
  const cloudflareOnly = await startShowcase(t, { CF_WEB_ANALYTICS_TOKEN: "b".repeat(32) });
  const browser = await chromium.launch();
  t.after(() => browser.close());

  async function visit(origin, privacy = {}) {
    const page = await browser.newPage();
    await page.addInitScript(({ gpc, dnt, optOut }) => {
      if (gpc) Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
      if (dnt) Object.defineProperty(navigator, "doNotTrack", { value: "1" });
      if (optOut) localStorage.setItem("metrics-opt-out", "1");
    }, privacy);
    const requests = [];
    await page.route(/cloudflareinsights\.com|\/cdn-cgi\/rum/, route => route.abort());
    page.on("request", request => {
      if (/\/metrics$|cloudflareinsights\.com|\/cdn-cgi\/rum/.test(request.url())) requests.push(request);
    });
    await page.goto(origin + "/templates/cafe-aurora/?query=MARCADOR-QUERY");
    return { page, requests };
  }

  async function download(page) {
    const pending = page.waitForEvent("download");
    await page.locator("a[download]").click();
    assert.equal((await pending).suggestedFilename(), "cafe-aurora.zip");
  }

  const { page, requests } = await visit(url);
  await page.evaluate(() => {
    document.querySelector("h1").textContent = "MARCADOR-CONTEUDO-EDITADO";
    document.cookie = "test=MARCADOR-COOKIE";
  });
  await download(page);
  await page.getByRole("button", { name: "Estou a usar" }).click();
  assert.deepEqual(requests.map(request => request.postDataJSON()), [
    { event: "page_view", lang: "pt-PT", kind: "viewer", slug: "cafe-aurora" },
    { event: "download_click", lang: "pt-PT", slug: "cafe-aurora" },
    { event: "feedback", lang: "pt-PT", slug: "cafe-aurora", value: "using_now" },
  ]);
  for (const request of requests) {
    const headers = await request.allHeaders();
    assert.equal(headers.cookie, undefined);
    assert.equal(headers.referer, undefined);
  }

  await page.locator("[data-metrics-optout]").click();
  await download(page);
  await page.reload();
  await download(page);
  assert.equal(requests.length, 3);
  assert.equal(await page.locator("[data-metrics-feedback=using_now]").isDisabled(), true);
  await page.close();

  for (const privacy of [{ gpc: true }, { dnt: true }, { optOut: true }]) {
    const blocked = await visit(url, privacy);
    await download(blocked.page);
    assert.equal(await blocked.page.locator("[data-metrics-feedback=using_now]").isDisabled(), true);
    assert.equal(blocked.requests.length, 0);
    await blocked.page.close();
  }
  const cf = await visit(cloudflareOnly);
  await download(cf.page);
  assert.equal(cf.requests.length, 0);
  await cf.page.close();

  for (let attempt = 0; attempt < 50 && !Object.keys(loadStoreSync(file).days).length; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const today = new Date().toISOString().slice(0, 10);
  assert.deepEqual(loadStoreSync(file).days, {
    [today]: {
      "page_view|viewer|cafe-aurora|pt-PT|": 1,
      "download_click||cafe-aurora|pt-PT|": 1,
      "feedback||cafe-aurora|pt-PT|using_now": 1,
    },
  });
  const report = execFileSync("npm", ["run", "metrics:report", "--", "--store", file, "--days", "1",
    "--environment", "TESTE LOCAL — HTML Templates"], { encoding: "utf8" });
  assert.match(report, /TESTE LOCAL — HTML Templates/);
  assert.match(report, /\x60page_view\x60 \| 1/);
  assert.match(report, /\x60download_click\x60 \| 1/);
  assert.match(report, /\x60feedback:using_now\x60 \| 1/);
  assert.match(report, /\x60download_served\x60 \| 0/);
});
