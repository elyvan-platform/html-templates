import assert from "node:assert/strict";
import http from "node:http";
import { promises as fs, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { buildStatic } from "../scripts/build-static.mjs";
import { emptyStore, normalizeEvent, pruneStore, recordEvent } from "../scripts/metrics/aggregate.mjs";
import { createMetricsCollector } from "../scripts/metrics/collector.mjs";
import { resolveMetricsConfig } from "../scripts/metrics/config.mjs";
import { renderReport } from "../scripts/metrics-report.mjs";

const slugs = ["cafe-aurora", "saas-modern"];
let tmp;
before(async () => { tmp = await fs.mkdtemp(path.join(os.tmpdir(), "metrics-")); });
after(() => fs.rm(tmp, { recursive: true, force: true }));

test("configuração: desligada por omissão e validações", () => {
  assert.equal(resolveMetricsConfig({}).enabled, false);
  assert.deepEqual(resolveMetricsConfig({ METRICS_ENDPOINT: "/metrics" }).endpoint, "/metrics");
  assert.equal(resolveMetricsConfig({ METRICS_ENDPOINT: "https://metrics.exemplo-real.pt/m" }).endpoint, "https://metrics.exemplo-real.pt/m");
  for (const endpoint of ["http://metrics.exemplo-real.pt/m", "https://metrics.exemplo-real.pt/m?x=1", "https://localhost/m", "metrics", "/Metrics?x"]) {
    assert.throws(() => resolveMetricsConfig({ METRICS_ENDPOINT: endpoint }), /METRICS_ENDPOINT/, endpoint);
  }
  assert.throws(() => resolveMetricsConfig({ CF_WEB_ANALYTICS_TOKEN: "abc" }), /CF_WEB_ANALYTICS_TOKEN/);
  assert.equal(resolveMetricsConfig({ CF_WEB_ANALYTICS_TOKEN: "a".repeat(32) }).cfToken, "a".repeat(32));
});

test("normalizeEvent só aceita a allowlist", () => {
  const ok = normalizeEvent({ event: "download_click", slug: "cafe-aurora", lang: "en" }, { slugs });
  assert.deepEqual(ok, { event: "download_click", kind: null, slug: "cafe-aurora", lang: "en", value: null });
  for (const raw of [
    { event: "nope" }, { event: "download_click", slug: "inexistente" }, { event: "download_click" },
    { event: "download_click", slug: "cafe-aurora", email: "a@b.pt" }, { event: "feedback", slug: "cafe-aurora", value: "otimo" },
    { event: "feedback", slug: "cafe-aurora" }, { event: "page_view", kind: "viewer", lang: "fr" }, { event: "page_view" },
    { event: "__proto__" }, null, [], "x",
  ]) assert.equal(normalizeEvent(raw, { slugs }), null, JSON.stringify(raw));
});

test("recordEvent e pruneStore guardam só contadores e apagam após 90 dias", () => {
  const store = emptyStore();
  const ev = normalizeEvent({ event: "feedback", slug: "cafe-aurora", value: "using" }, { slugs });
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
  const req = http.request({ port: server.address().port, host: "127.0.0.1", method, path: "/metrics", headers: { "content-type": "text/plain", ...headers } },
    res => { res.resume(); res.on("end", () => resolve(res.statusCode)); });
  req.on("error", error => (error.code === "ECONNRESET" ? resolve(413) : reject(error)));
  req.end(body);
});

test("coletor: validações, privacidade e contagem no servidor", async () => {
  const file = path.join(tmp, "store.json");
  const collector = createMetricsCollector({ storeFile: file, slugs, allowedOrigins: ["https://site.exemplo-real.pt"], debounceMs: 10 });
  const server = await listen((req, res) => collector.handle(req, res));
  try {
    const valid = JSON.stringify({ event: "download_click", slug: "cafe-aurora", lang: "pt-PT" });
    const ua = { "user-agent": "MARCADOR-UA-123", cookie: "sid=MARCADOR-COOKIE" };
    assert.equal(await post(server, valid, ua), 204);
    assert.equal(await post(server, valid, { origin: "https://site.exemplo-real.pt" }), 204);
    assert.equal(await post(server, valid, { origin: "https://mau.example.org" }), 400);
    assert.equal(await post(server, "x".repeat(600)), 413);
    assert.equal(await post(server, "", {}, "GET"), 405);
    assert.equal(await post(server, "{nope"), 400);
    assert.equal(await post(server, valid, { "content-type": "text/html" }), 400);
    assert.equal(await post(server, JSON.stringify({ event: "download_click", slug: "cafe-aurora", email: "a@b.pt" })), 400);
    collector.countDownload("saas-modern", "pt-PT");
    await collector.flush();
    const raw = await fs.readFile(file, "utf8");
    assert.doesNotMatch(raw, /MARCADOR|127\.0\.0\.1|::1|a@b\.pt/);
    const day = Object.values(JSON.parse(raw).days)[0];
    assert.equal(day["download_click||cafe-aurora|pt-PT|"], 2);
    assert.equal(day["download_served||saas-modern|pt-PT|"], 1);
  } finally { server.close(); }
});

test("cliente: análise estática do metrics.js", () => {
  const src = readFileSync(new URL("../scripts/showcase/metrics.js", import.meta.url), "utf8");
  for (const forbidden of [/document\.cookie/, /userAgent/, /screen\./, /canvas/i, /referrer/, /location\.search/, /location\.href/]) assert.doesNotMatch(src, forbidden);
  assert.match(src, /globalPrivacyControl/);
  assert.match(src, /doNotTrack/);
  for (const [, key] of src.matchAll(/localStorage\.\w+\(([^)]*)\)/g)) assert.match(key, /^OPT_OUT_KEY/);
});

test("renderReport: limites, níveis e store vazio", () => {
  const empty = renderReport(emptyStore(), { days: 30, today: "2026-05-01" });
  assert.match(empty, /Limites e interpretação/);
  assert.match(empty, /não medido/);
  const store = emptyStore();
  recordEvent(store, normalizeEvent({ event: "feedback", slug: "cafe-aurora", value: "using" }, { slugs }), "2026-04-30");
  recordEvent(store, normalizeEvent({ event: "download_served", slug: "cafe-aurora", lang: "pt-PT" }, { slugs }), "2026-04-30");
  const report = renderReport(store, { days: 30, today: "2026-05-01" });
  assert.match(report, /declarada/);
  assert.match(report, /cafe-aurora \| 1/);
});

test("build: sem métricas o HTML não muda; com métricas há atributos, feedback e 404 limpo", async () => {
  const plain = path.join(tmp, "plain");
  const on = path.join(tmp, "on");
  const { templates } = await buildStatic({ outDir: plain });
  await buildStatic({ outDir: on, metrics: resolveMetricsConfig({ METRICS_ENDPOINT: "/metrics", CF_WEB_ANALYTICS_TOKEN: "b".repeat(32) }) });
  const slug = templates[0].slug;
  const read = (dir, ...parts) => fs.readFile(path.join(dir, ...parts), "utf8");
  for (const file of [["index.html"], ["en", "index.html"], ["templates", slug, "index.html"], ["guia", "publicar", "index.html"]]) {
    assert.doesNotMatch(await read(plain, ...file), /metrics-config|data-metric|cloudflareinsights|feedback/, file.join("/"));
  }
  const viewer = await read(on, "templates", slug, "index.html");
  assert.match(viewer, /data-metric="download_click"/);
  assert.match(viewer, /data-metrics-feedback="using"/);
  assert.match(viewer, /cloudflareinsights/);
  const config = viewer.match(/id="metrics-config">([^<]*)</)[1];
  assert.deepEqual(JSON.parse(config), { endpoint: "/metrics", kind: "viewer", slug, lang: "pt-PT" });
  assert.match(await read(on, "en", "index.html"), /id="metrics-config"/);
  assert.doesNotMatch(await read(on, "404.html"), /metrics|data-metric/);
});
