import { performance } from "node:perf_hooks";
import { MAX_BODY_BYTES } from "./config.mjs";
import { dayOf, loadStoreSync, normalizeEvent, pruneStore, recordEvent, saveStore } from "./aggregate.mjs";

export function createMetricsCollector({
  storeFile, slugs, allowedOrigins = [], debounceMs = 2000, now = () => new Date(),
  rateClock = () => performance.now(), perMinute = 60, burst = 10, maxReading = 8, readTimeoutMs = 5000,
}) {
  const store = loadStoreSync(storeFile);
  let timer;
  let midnight;
  let pending = Promise.resolve();
  let slots = burst;
  let lastRefill = rateClock();
  let reading = 0;

  const prune = () => {
    const count = Object.keys(store.days).length;
    pruneStore(store, dayOf(now()));
    return count !== Object.keys(store.days).length;
  };

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    prune();
    const write = pending.then(() => saveStore(storeFile, store));
    pending = write.catch(() => console.error("[metrics] Falha ao gravar os agregados."));
    return write;
  }

  function maintain() {
    clearTimeout(midnight);
    const date = now();
    const next = Date.parse(dayOf(date)) + 86400000;
    midnight = setTimeout(() => { maintain().catch(() => {}); }, next - date.getTime());
    midnight.unref();
    return prune() ? flush() : pending;
  }
  const ready = maintain();

  function record(ev) {
    prune();
    recordEvent(store, ev, dayOf(now()));
    if (!timer) {
      timer = setTimeout(() => { flush().catch(() => {}); }, debounceMs);
      timer.unref();
    }
  }

  function reply(res, status, headers = {}) {
    res.writeHead(status, { "cache-control": "no-store", ...headers });
    res.end();
  }

  function handle(req, res) {
    if (req.method !== "POST") return reply(res, 405, { allow: "POST" });
    if (!allowedOrigins.includes(req.headers.origin)) return reply(res, 400);
    if (req.headers["sec-gpc"] === "1" || req.headers.dnt === "1") return reply(res, 204);
    const type = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (type !== "text/plain" && type !== "application/json") return reply(res, 400);
    if (Number(req.headers["content-length"]) > MAX_BODY_BYTES) return reply(res, 413, { connection: "close" });

    const time = rateClock();
    slots = Math.min(burst, slots + (time - lastRefill) * perMinute / 60000);
    lastRefill = time;
    if (slots < 1 || reading >= maxReading) {
      const retry = Math.max(1, Math.ceil((1 - slots) * 60 / perMinute));
      return reply(res, 429, { "retry-after": String(retry), connection: "close" });
    }
    slots--;
    reading++;

    const chunks = [];
    let size = 0;
    let finished = false;
    const timeout = setTimeout(() => {
      if (release()) reply(res, 408, { connection: "close" });
    }, readTimeoutMs);
    timeout.unref();

    function release() {
      if (finished) return false;
      finished = true;
      reading--;
      clearTimeout(timeout);
      return true;
    }

    req.on("data", chunk => {
      if (finished) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        release();
        reply(res, 413, { connection: "close" });
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!release()) return;
      let raw;
      try { raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))); }
      catch { return reply(res, 400); }
      const ev = normalizeEvent(raw, { slugs });
      if (!ev) return reply(res, 400);
      record(ev);
      reply(res, 204);
    });
    req.on("close", release);
    req.on("error", release);
  }

  return { handle, flush, maintain, ready, store };
}
