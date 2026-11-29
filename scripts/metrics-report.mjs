import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dayOf, emptyStore, parseKey } from "./metrics/aggregate.mjs";
import { EVENTS, FEEDBACK_VALUES, LEVEL_LABELS } from "./metrics/config.mjs";

const NOTES = { 0: "", 1: "", 2: "ficheiro obtido ≠ uso", 3: "declarada, não verificável", 4: "não medido" };
const FEEDBACK_LABELS = { useful: "Útil", not_useful: "Pouco útil", using: "Estou a usar / vou usar" };

function totals(store, days, today) {
  const from = new Date(`${today}T00:00:00Z`).getTime() - (days - 1) * 86400000;
  const byEvent = {};
  const bySlug = {};
  const feedback = {};
  let viewerViews = 0;
  for (const [day, bucket] of Object.entries(store.days ?? {})) {
    if (new Date(`${day}T00:00:00Z`).getTime() < from) continue;
    for (const [key, count] of Object.entries(bucket)) {
      const { event, kind, slug, value } = parseKey(key);
      if (!Object.hasOwn(EVENTS, event)) continue;
      byEvent[event] = (byEvent[event] ?? 0) + count;
      if (slug) (bySlug[event] ??= {})[slug] = (bySlug[event][slug] ?? 0) + count;
      if (event === "page_view" && kind === "viewer") viewerViews += count;
      if (event === "feedback" && value) feedback[value] = (feedback[value] ?? 0) + count;
    }
  }
  return { byEvent, bySlug, feedback, viewerViews };
}

const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map(row => `| ${row.join(" | ")} |`)].join("\n");
const top = (counts = {}, n = 10) => Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);

export function renderReport(store = emptyStore(), { days = 30, today = dayOf() } = {}) {
  const { byEvent, bySlug, feedback, viewerViews } = totals(store, days, today);
  const count = event => byEvent[event] ?? 0;
  const levels = [0, 1, 2, 3].map(level => {
    const events = Object.entries(EVENTS).filter(([, spec]) => spec.level === level).map(([name]) => name);
    return [LEVEL_LABELS[level], events.map(name => `\`${name}\`: ${count(name)}`).join(", "),
      String(events.reduce((sum, name) => sum + count(name), 0)), NOTES[level] || "observado"];
  });
  levels.push([LEVEL_LABELS[4], "—", "não medido", NOTES[4]]);
  const topTable = event => {
    const rows = top(bySlug[event]).map(([slug, n]) => [slug, String(n)]);
    return rows.length ? table(["Template", "Contagem"], rows) : "_Sem dados._";
  };
  const feedbackTotal = FEEDBACK_VALUES.reduce((sum, value) => sum + (feedback[value] ?? 0), 0);
  const feedbackRows = FEEDBACK_VALUES.map(value => [FEEDBACK_LABELS[value] + (value === "using" ? " (declarada)" : ""), String(feedback[value] ?? 0),
    feedbackTotal ? `${Math.round(((feedback[value] ?? 0) / feedbackTotal) * 100)}%` : "—"]);
  const ratio = (a, b) => (b ? (a / b).toFixed(2) : "n/d");
  return `# Relatório de métricas — HTML Templates

- Período: últimos ${days} dias até ${today}
- Gerado em: ${dayOf()}
- Fonte: agregados diários anónimos (sem identificadores, IP ou user-agent)

## Níveis de adoção

${table(["Nível", "Eventos", "Total", "Leitura"], levels)}

## Top 10 por \`download_served\` (servidor)

${topTable("download_served")}

## Top 10 por \`demo_open\`

${topTable("demo_open")}

## Feedback voluntário

${feedbackTotal ? table(["Resposta", "Contagem", "%"], feedbackRows) : "_Sem feedback._"}

## Rácios indicativos

Indicativo: os numeradores e denominadores vêm de fontes diferentes (cliente vs. servidor).

- \`download_served\` / \`page_view\` de viewers: ${ratio(count("download_served"), viewerViews)}
- \`download_click\` / \`page_view\` de viewers: ${ratio(count("download_click"), viewerViews)}

## Limites e interpretação

- N4 (adoção verificada) não é medido: não há recolha invasiva nem identificadores.
- Bloqueadores de anúncios, GPC/DNT, opt-out e visitantes sem JavaScript subcontam os eventos de cliente.
- Bots e repetições (sem identificador não se deduplica) sobrecontam; o coletor não tem autenticação nem rate limit.
- \`download_served\` e \`download_click\` mostram que o ficheiro foi obtido, não que foi usado.
- N3 é autodeclarado e não verificável.
`;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = name => { const i = args.indexOf(`--${name}`); return i > -1 ? args[i + 1] : undefined; };
  const file = opt("store");
  if (!file) throw new Error("Uso: npm run metrics:report -- --store <ficheiro> [--days 30] [--out relatorio.md]");
  const days = Number(opt("days") ?? 30);
  if (!Number.isInteger(days) || days < 1) throw new Error("--days deve ser um inteiro positivo.");
  let store = emptyStore();
  try { store = JSON.parse(await fs.readFile(file, "utf8")); } catch (error) { if (error.code !== "ENOENT") throw error; }
  const report = renderReport(store, { days });
  if (opt("out")) await fs.writeFile(path.resolve(opt("out")), report);
  else process.stdout.write(report);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
