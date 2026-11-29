# Integração das métricas noutros projetos (Blocks, Decision Studio)

Este guia descreve como replicar o piloto de `docs/metricas.md`. **Nada foi alterado nesses repositórios**; não se assumem permissões, tokens ou contas partilhadas. Cada repositório ativa a medição por PR próprio, com autorização do respetivo responsável.

## Contrato de evento
Mesma taxonomia de níveis (N0–N3 medidos, N4 não medido) e mesma allowlist de campos: `event`, `kind`, `slug`, `lang`, `value`. Em cada repo adapte `EVENTS`/`PAGE_KINDS` em `config.mjs` aos seus eventos e use um coletor/store por projeto (o projeto fica implícito no coletor; alternativamente, um campo `project` fixo na config).

## Módulos a copiar
- `scripts/metrics/config.mjs`, `aggregate.mjs`, `collector.mjs`
- `scripts/showcase/metrics.js` (cliente: GPC/DNT, opt-out, `sendBeacon`)
- `scripts/metrics-report.mjs`
- Strings de aviso/opt-out/feedback e os testes de `test/metrics.test.mjs` (privacidade, allowlist, retenção).

`config.mjs` usa `publicOrigin` de `scripts/site-config.mjs`; copie-o ou adapte a validação do endpoint.

## Mapeamento sugerido
| Projeto | Exploração (N1) | Intenção (N2) | Instalação |
|---|---|---|---|
| Blocks | abrir demo/documentação | cópia/descarga de um bloco | downloads npm ou GitHub releases, se houver registo público — **por confirmar no repo de destino** |
| Decision Studio | abrir demo/exemplo | exportação/descarga de resultados (nunca o seu conteúdo) | idem — **por confirmar no repo de destino** |

«Instalação» é um dado externo (registo público), não um evento de cliente; reporte-o à parte e rotule-o como N2.

## Regras a manter
Sem conteúdo de projetos, sem texto livre, sem cookies/identificadores, sem fingerprinting, GPC/DNT respeitados, retenção de 90 dias, desligado por omissão, sem formulários externos sem autorização.
