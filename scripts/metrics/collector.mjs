import { MAX_BODY_BYTES } from "./config.mjs";
import { dayOf, loadStoreSync, normalizeEvent, pruneStore, recordEvent, saveStore } from "./aggregate.mjs";

// Coletor de primeira parte: nunca lê nem regista IP, user-agent, referrer ou cookies.
// `slugs` é um iterável ou uma função que o devolve (permite catálogos que mudam).
export function createMetricsCollector({ storeFile, slugs, allowedOrigins = [], debounceMs = 2000, now = () => new Date() }) {
  const store = loadStoreSync(storeFile);
  const slugList = () => (typeof slugs === "function" ? slugs() : slugs);
  let timer = null;
  let pending = Promise.resolve();

  const flush = () => {
    clearTimeout(timer);
    timer = null;
    pending = pending.then(() => saveStore(storeFile, store)).catch(() => {});
    return pending;
  };
  const record = ev => {
    const today = dayOf(now());
    pruneStore(store, today);
    recordEvent(store, ev, today);
    if (!timer) {
      timer = setTimeout(flush, debounceMs);
      timer.unref?.();
    }
  };
  const reply = (res, status, headers = {}) => {
    res.writeHead(status, { "cache-control": "no-store", ...headers });
    res.end();
  };
  const originAllowed = req => {
    const origin = req.headers.origin;
    if (!origin) return true;
    return allowedOrigins.includes(origin) || (req.headers.host && [`http://${req.headers.host}`, `https://${req.headers.host}`].includes(origin));
  };

  function handle(req, res) {
    if (req.method !== "POST") return reply(res, 405, { allow: "POST" });
    if (!originAllowed(req)) return reply(res, 400);
    const type = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (type !== "text/plain" && type !== "application/json") return reply(res, 400);
    if (Number(req.headers["content-length"]) > MAX_BODY_BYTES) return reply(res, 413);
    const chunks = [];
    let size = 0;
    let rejected = false;
    req.on("data", chunk => {
      if (rejected) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejected = true;
        reply(res, 413, { connection: "close" });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (rejected) return;
      let ev = null;
      try { ev = normalizeEvent(JSON.parse(Buffer.concat(chunks).toString("utf8")), { slugs: slugList() }); } catch {}
      if (!ev) return reply(res, 400);
      record(ev);
      reply(res, 204);
    });
    req.on("error", () => {});
  }

  // Contagem do lado do servidor: funciona sem JS e sem consentimento de cliente, mas é só um ficheiro servido.
  const countDownload = (slug, lang) => {
    const ev = normalizeEvent({ event: "download_served", slug, lang }, { slugs: slugList() });
    if (ev) record(ev);
  };

  return { handle, countDownload, flush, store };
}
