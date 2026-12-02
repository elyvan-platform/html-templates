import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dayOf, emptyStore, loadStoreSync, parseKey, pruneStore } from "./metrics/aggregate.mjs";
import { EVENTS, RETENTION_DAYS } from "./metrics/config.mjs";

const SIGNALS = [
  ["N0 Visita", "page_view", "Visualizações"],
  ["N1 Exploração", "demo_open", "Aberturas de demo"],
  ["N1 Exploração", "guide_view", "Visualizações do guia"],
  ["N2 Intenção", "download_click", "Cliques no ZIP"],
  ["N2 Exportação", "customizer_download", "Exportações concluídas"],
  ["N2 Entrega histórica", "download_served", "Envios de ficheiro pelo servidor"],
];
const FEEDBACK = [
  ["Útil", "useful"], ["Pouco útil", "not_useful"],
  ["Uso ou intenção (histórico)", "using"],
];

const table = (head, rows) => [
  `| ${head.join(" | ")} |`,
  `|${head.map(() => "---").join("|")}|`,
  ...rows.map(row => `| ${row.join(" | ")} |`),
].join("\n");

export function renderReport(store = emptyStore(), { days = 30, today = dayOf(), environment = "local" } = {}) {
  const windowDays = Math.min(days, RETENTION_DAYS);
  const from = dayOf(new Date(Date.parse(today) - (windowDays - 1) * 86400000));
  const events = new Map();
  const feedback = new Map();
  const bySlug = new Map();
  for (const [day, bucket] of Object.entries(store.days)) {
    if (day < from || day > today) continue;
    for (const [key, count] of Object.entries(bucket)) {
      const { event, slug, value } = parseKey(key);
      if (!Object.hasOwn(EVENTS, event) && event !== "download_served") continue;
      events.set(event, (events.get(event) ?? 0) + count);
      if (event === "feedback") feedback.set(value, (feedback.get(value) ?? 0) + count);
      if (slug) {
        const counts = bySlug.get(event) ?? new Map();
        counts.set(slug, (counts.get(slug) ?? 0) + count);
        bySlug.set(event, counts);
      }
    }
  }

  const rows = SIGNALS.map(([level, event, label]) => [level, `\`${event}\``, events.get(event) ?? 0, label]);
  rows.push(["N3 Adoção declarada", "`feedback:using_now`", feedback.get("using_now") ?? 0, "Estou a usar"]);
  rows.push(["N4 Adoção verificada", "—", "não medido", "—"]);
  const top = event => {
    const rows = [...(bySlug.get(event) ?? [])].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
    return rows.length ? table(["Template", "Contagem"], rows) : "_Sem dados._";
  };

  return `# Relatório de métricas — HTML Templates

- Ambiente: ${environment}
- Período UTC: ${from} a ${today}
- Fonte: agregados diários do coletor Node

${table(["Nível", "Evento", "Total", "Leitura"], rows)}

## Feedback voluntário

${table(["Resposta", "Contagem"], FEEDBACK.map(([label, value]) => [label, feedback.get(value) ?? 0]))}

## Top 10 por download_click

${top("download_click")}

## Top 10 por demo_open

${top("demo_open")}

## Top 10 por download_served (histórico)

${top("download_served")}

## Limites e interpretação

Os totais contam ações e respostas, incluindo repetições. Um clique indica intenção e uma entrega indica um envio do servidor. A adoção declarada depende da resposta «Estou a usar». A cobertura depende das preferências de privacidade, dos bloqueadores e dos limites do coletor.
`;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = name => { const i = args.indexOf(`--${name}`); return i > -1 ? args[i + 1] : undefined; };
  const file = opt("store");
  if (!file) throw new Error("Uso: npm run metrics:report -- --store <ficheiro> [--days 30] [--environment local] [--out relatorio.md]");
  const days = Number(opt("days") ?? 30);
  if (!Number.isInteger(days) || days < 1) throw new Error("--days deve ser um inteiro positivo.");
  const today = dayOf();
  const report = renderReport(pruneStore(loadStoreSync(file), today), { days, today, environment: opt("environment") });
  if (opt("out")) await fs.writeFile(path.resolve(opt("out")), report);
  else process.stdout.write(report);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
