const args = process.argv.slice(2);
const skipHealth = args.includes("--skip-health");
const cloudflare = args.includes("--cloudflare");
const base = args.find((a) => !a.startsWith("--"))?.replace(/\/+$/, "");

if (!base) {
  console.error("Uso: node scripts/smoke-deploy.mjs <baseUrl> [--skip-health] [--cloudflare]");
  process.exit(2);
}

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
};

// fetch segue redirects: no Cloudflare Workers há 307 para o URL com barra final.
async function get(pathname) {
  const response = await fetch(base + pathname);
  const body = await response.text();
  return { response, body, type: response.headers.get("content-type") || "" };
}

const home = await get("/");
check(home.response.status === 200, "/ não responde 200");
check(home.type.includes("text/html"), "/ não é text/html");
check(home.body.includes('data-href="/src/'), "/ sem data-href=/src/");
check(home.body.includes("preview-dialog"), "/ sem #preview-dialog");
check(!/deny/i.test(home.response.headers.get("x-frame-options") || ""), "X-Frame-Options: DENY");

if (home.response.headers.get("x-content-type-options") !== "nosniff") {
  console.warn("Aviso: X-Content-Type-Options: nosniff em falta em /");
}

if (cloudflare) {
  for (const p of ["/_headers", "/_redirects"]) {
    const res = await get(p);
    check(!(res.response.status === 200 && /X-Content-Type-Options|\/health\.json/.test(res.body)), `${p} está a ser servido publicamente`);
  }
}

if (!skipHealth) {
  const health = await get("/health").catch(() => null);
  let ok = false;
  try { ok = JSON.parse(health.body).ok === true; } catch {}
  check(health?.response.status === 200 && ok, "/health inválido");
}

const slugs = [...new Set([...home.body.matchAll(/data-slug="([^"]+)"/g)].map((m) => m[1]))].slice(0, 3);
check(slugs.length > 0, "nenhum data-slug na montra");

const imageTypes = { jpg: "image/jpeg", webp: "image/webp", avif: "image/avif" };
for (const slug of slugs) {
  for (const p of [`/templates/${slug}`, `/templates/${slug}/`]) {
    const page = await get(p);
    check(page.response.status === 200, `${p} não responde 200`);
    check(page.body.includes(`src="/src/${slug}/index.html"`), `${p} sem iframe do template`);
  }
  check((await get(`/src/${slug}/index.html`)).response.status === 200, `/src/${slug}/index.html falhou`);
  for (const [ext, type] of Object.entries(imageTypes)) {
    const match = home.body.match(new RegExp(`/src/_thumbnails/${slug}[^"'\\s,]*\\.${ext}`));
    if (match) {
      const img = await get(match[0]);
      check(img.response.status === 200 && img.type.includes(type), `${match[0]} inválido`);
    }
  }
}

check(/rel="canonical"/.test(home.body) && /hreflang="en"/.test(home.body), "/ sem canonical/hreflang");
const en = await get("/en/");
check(en.response.status === 200 && /<html lang="en"/.test(en.body), "/en/ não responde 200 com lang=en");
for (const p of ["/robots.txt", "/sitemap.xml"]) {
  const res = await get(p);
  check(res.response.status === 200, `${p} não responde 200`);
  if (p === "/sitemap.xml") check(res.body.includes("/en/templates/"), "sitemap sem /en/templates/");
}
for (const slug of slugs) {
  const page = await get(`/en/templates/${slug}/`);
  check(page.response.status === 200 && page.body.includes(`src="/src/${slug}/index.html"`), `/en/templates/${slug}/ inválido`);
}

for (const p of ["/templates/nao-existe", "/nao-existe", "/en/nao-existe"]) {
  const page = await get(p);
  check(page.response.status === 404 && page.type.includes("text/html"), `${p} deveria ser 404 HTML`);
}

if (failures.length) {
  console.error(`Smoke falhou:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`Smoke OK: ${base}`);
