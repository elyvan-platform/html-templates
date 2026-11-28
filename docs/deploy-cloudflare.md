# Deploy no Cloudflare Workers (Static Assets)

Só assets estáticos: o `wrangler.jsonc` não tem `main`, por isso não há Worker script nem quota de invocações. O build é o mesmo do Vercel (`npm run build:static` → `dist/`).

## Passos (Workers Builds, sem tokens no GitHub)
1. Dashboard Cloudflare → Workers & Pages → Create → Import a repository.
2. Instalar a GitHub App da Cloudflare na organização, só para este repositório privado.
3. Nome do Worker: `html-templates` (tem de ser igual ao `name` em `wrangler.jsonc`).
4. Build command: `npm run build:static`. Deploy command: `npx wrangler@4 deploy`. Non-production branches: `npx wrangler@4 versions upload` (preview URL por PR). Root `/`. Variável `NODE_VERSION=22`.
5. Se o Workers Builds tentar pnpm por causa de `packageManager`, usar como build command `npm ci && npm run build:static`.
6. Production branch `main`. URL: `https://html-templates.<subdominio>.workers.dev`.
7. Rollback: Deployments → Rollback. Domínio próprio é opcional.
8. Não pôr `npm test` no build (o `pretest` instala o Chromium).

Localmente: `npm run build:static && npm run preview:cf` (porta 8787); `npm run smoke -- http://localhost:8787 --cloudflare`.

## Limites (plano Free)
20 000 ficheiros e 25 MiB por ficheiro; `build:static` falha se excedidos (hoje ~577 ficheiros em `src/`, 8,3 MB, mais 46 ZIPs em `dist/downloads/`, ver `docs/distribuicao.md`). Pedidos a assets são gratuitos. Não ativar Workers Paid nem add-ons.

## Comportamento
- `/health` é um rewrite 200 para `/health.json` (`_redirects`); headers em `_headers` (paridade com `vercel.json`, sem `X-Frame-Options` por causa dos iframes).
- 404: `404.html` da raiz com status 404 (`not_found_handling: 404-page`).
- Diferença face ao Railway: `/templates/<slug>` e `/src/<slug>/index.html` respondem 307 para a versão com barra final; os URLs antigos continuam a funcionar.
- Ao mudar rotas/headers, atualizar o servidor Node, `vercel.json`, `scripts/build-static.mjs` (`_redirects`/`_headers`) e `wrangler.jsonc`.
- Thumbnails: gerar localmente e fazer commit de `src/_thumbnails/` (como no guia Vercel).
- Termos: o uso comercial no Free parece permitido; confirmar os termos atuais da Cloudflare (verificado só com conhecimento geral a 2026-11-28).

## Estado da publicação
Não publicado: não há credenciais Cloudflare nem acesso autorizado à organização GitHub neste Run. Seguir os passos acima e registar aqui o URL depois do smoke; fazer também QA manual em 390 px e 1440 px.

## SITE_URL e indexação
Defina `SITE_URL` (Workers Builds → Variables, só na produção) com o domínio público. Sem ela, `robots.txt` bloqueia tudo (`Disallow: /`). Ver `docs/montra-i18n-seo.md`.
