# Portal Elyvan Labs — Projetos

Página bilingue (`/projetos/`, `/en/projetos/`) que apresenta Blocks, Decision Studio e HTML Templates como projetos independentes e complementares. Código em `scripts/portal/` (dados em `content.mjs`, render em `render.mjs`).

## Publicação
Desligada: `portalPublish = false` em `scripts/portal/content.mjs`. Enquanto estiver `false`, `npm run build` não escreve a rota, o sitemap não a inclui e a meta `robots` é `noindex`. `npm run dev` serve sempre a rota para revisão. Para aprovar: pôr `portalPublish = true`, subir `portalVersion` e confirmar no preview.

## Regra de verdade
Blocks e Decision Studio estão com links `null`, estado e licença «Por confirmar», porque o repositório não tem fontes. Para preencher: `href` https, `verifiedAt` (AAAA-MM-DD) e `verification: "manual"`. O teste `test/portal.test.mjs` exige `verifiedAt` em todos os links. O estado do HTML Templates é calculado no build (`portalStatus`). Não há integração técnica validada entre os projetos (`integration.validated = false`); a nota de independência é mostrada enquanto assim for.

## Extração
Copiar `scripts/portal/` e substituir as importações de `page`, `escapeHtml`, `localPath`, `normalizeLang`, `contentLanguages` e `siteUrl`. O cabeçalho de `page()` diz «template.space»; um portal extraído terá cabeçalho próprio.

## Pendente (manual)
Rever `/projetos/` e `/en/projetos/` a 390 px e 1440 px, tema claro/escuro, teclado e sem JS.

## Changelog
- 0.1.0 — primeira versão, não publicada.

Métricas de adoção e feedback (piloto, desligado por omissão): ver [metricas.md](metricas.md).
