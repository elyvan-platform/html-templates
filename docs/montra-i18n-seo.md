# Montra: inglês e SEO

## URLs
- PT-PT (idioma por omissão, `x-default`): `/` e `/templates/<slug>`.
- Inglês: `/en/` e `/en/templates/<slug>`. As demos (`/src/<slug>/`) e os ZIPs (`/downloads/`) não são duplicados.
- Canonical sempre com barra final (URL final no Cloudflare). Cada página PT/EN tem `hreflang` `pt-PT`, `en` e `x-default` (também no `sitemap.xml`).
- Unidade indexável: a página viewer de cada template. `/src/*` recebe `X-Robots-Tag: noindex` (`_headers` e `vercel.json`).

## SITE_URL
`SITE_URL` (ex.: `https://exemplo.pt`, sem barra final) define o prefixo absoluto de canonical, hreflang, `og:*` e `sitemap.xml`.
Sem ela o build avisa e gera `robots.txt` com `Disallow: /`: o site não é indexado com canonicals falsos. Defina-a apenas no ambiente de produção para manter os previews fora do índice.

## Novo template
Acrescente `"<slug>": "descrição em inglês"` a `scripts/showcase/descriptions.en.json` (o teste `test/seo-i18n.test.mjs` exige cobertura total). Áreas novas em `templateArea` precisam de entrada em `AREA_LABELS_EN` (`scripts/showcase/i18n.mjs`).

## Verificação manual
- `SITE_URL=https://exemplo.test npm run build:static` e inspecionar `<head>`, `sitemap.xml` e `robots.txt`.
- QA a 390 px e 1440 px em PT e EN: seletor de língua, filtros, favoritos partilhados, diálogo de preview.
- Vercel: confirmar `/en/templates/<slug>` num preview. Depois de publicar: Google Search Console.
