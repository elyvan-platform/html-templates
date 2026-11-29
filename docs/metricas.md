# Métricas de adoção e feedback (piloto)

Piloto de medição agregada e respeitadora de privacidade para o HTML Templates. **Desligado por omissão**: sem variáveis de ambiente o HTML gerado não tem script, atributos `data-metric` nem widget de feedback (há um teste que o garante). Nada está ativado em produção.

## Perguntas que o piloto responde
- Quantas visitas têm a montra, os viewers, o guia e o personalizador?
- Que templates são mais explorados (abrir site/preview) e descarregados?
- Quem escolhe voluntariamente dizer que achou o template útil ou que o está a usar?

## Níveis: observado ≠ adoção real

| Nível | Eventos | Significado |
|---|---|---|
| N0 Visita | `page_view` | Página carregada com JS e sem GPC/DNT/opt-out |
| N1 Exploração | `demo_open`, `guide_view` | Interesse |
| N2 Intenção | `download_click` (cliente), `download_served` (servidor, conta mesmo sem JS), `customizer_download` | Obteve o ficheiro; não prova uso |
| N3 Adoção declarada | `feedback` com `value=using` | Autodeclaração, não verificável |
| N4 Adoção verificada | — | **Não mensurável** sem recolha invasiva; fora do piloto |

«Instalação» não se aplica ao HTML Templates (não há pacote instalável); é uma métrica dos outros projetos, onde exista registo público (ver `docs/metricas-integracao.md`).

## Payload (exato)
JSON enviado por `POST` (`text/plain`, ≤ 512 bytes). Qualquer chave fora da lista é rejeitada.

```json
{ "event": "page_view|demo_open|guide_view|download_click|download_served|customizer_download|feedback",
  "kind": "showcase|viewer|customizer|guide|portal",   // só page_view / guide_view
  "slug": "<slug de template existente>",              // obrigatório em demo/download/feedback
  "lang": "pt-PT|en",
  "value": "useful|not_useful|using" }                 // só feedback
```

O servidor guarda apenas contadores diários por chave `event|kind|slug|lang|value` (`{ "version": 1, "days": { "AAAA-MM-DD": { chave: n } } }`).

## O que não se recolhe
Conteúdo de projetos (o personalizador só emite o slug, nunca o JSON exportado nem os valores editados), texto livre, IP, user-agent, referrer, URL completo, query, hora do evento, cookies, identificadores, fingerprinting (ecrã, canvas, etc.). O `slug` e o `kind` vêm da configuração da página, não de `location`.

## Consentimento
- Sem cookies nem identificadores. `localStorage` só guarda a preferência de opt-out (`metrics-opt-out=1`).
- Nada é enviado com `navigator.globalPrivacyControl === true`, `navigator.doNotTrack === "1"` ou opt-out.
- Aviso no rodapé com o botão «Desativar medição neste browser».
- Base legal (interesse legítimo; medição agregada sem acesso a identificadores): **a validar pelo responsável**. Este documento não afirma conformidade legal.
- O contador `download_served` do servidor não depende de JS; não lê IP nem UA, mas também não pode respeitar GPC/DNT (é só uma contagem do ficheiro pedido).

## Retenção
90 dias de agregados diários, apagados automaticamente a cada escrita. Para apagar tudo, remova o ficheiro do store.

## Ativar
- **Dev / self-host**: `METRICS_STORE=.metrics/aggregate.json npm run dev`. Liga o coletor em `POST /metrics`, o cliente e a contagem de downloads. `METRICS_ENDPOINT` pode sobrepor o endpoint.
- **Build estático** (`npm run build`, só em build público; previews nunca medem): `METRICS_ENDPOINT=/caminho` ou `https://coletor.dominio.pt/caminho`. O coletor (`scripts/metrics/collector.mjs`) tem de ser alojado por quem decidir; **até lá, a produção estática fica sem métricas de eventos**. O coletor aceita `Origin` do próprio host ou do `SITE_URL`.
- **Cloudflare Web Analytics** (opcional, gratuito, sem cookies, só visitas): `CF_WEB_ANALYTICS_TOKEN` (32 hex) fornecido pelo titular da conta. Carrega `static.cloudflareinsights.com` e não mede eventos personalizados. Não foram adicionados Workers, KV nem Analytics Engine.
- `METRICS_FEEDBACK=0` desliga o bloco de feedback. O feedback só tem três respostas fechadas; `feedbackUrl` é `null` — nenhum formulário externo ou link para issues sem autorização.

## Relatório
`npm run metrics:report -- --store .metrics/aggregate.json [--days 30] [--out relatorio.md]` gera Markdown com níveis, top 10 por `download_served` e `demo_open`, feedback, rácios indicativos e a secção «Limites e interpretação».

## Limites
- N4 não medido. Bloqueadores, GPC/DNT, opt-out e sem-JS subcontam; bots e repetições sobrecontam (sem identificador não há deduplicação).
- O coletor não tem autenticação nem rate limit (decisão consciente para não guardar IP); mitiga-se com allowlist de eventos/slugs e tamanho máximo.
- `download_served` ≠ uso. `guide_view` não regista o template escolhido na query.
- Num servidor com vários processos, cada um escreve no seu store: use um só processo por ficheiro.

## Checklist de ativação em produção
1. Autorização do titular do projeto/conta.
2. Aviso de privacidade e base legal revistos.
3. Coletor alojado e `METRICS_ENDPOINT` definido (e, se aplicável, token CF).
4. Rever o relatório com a leitura de níveis acima.
