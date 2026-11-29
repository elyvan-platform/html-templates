# Montra: inglês e SEO

## URLs
- PT-PT (idioma por omissão, `x-default`): `/` e `/templates/<slug>/`.
- Inglês: `/en/` e `/en/templates/<slug>/`. As demos (`/src/<slug>/`) e os ZIPs (`/downloads/`) não são duplicados.
- Canonical sempre com barra final (URL final no Cloudflare). Cada página PT/EN tem `hreflang` `pt-PT`, `en` e `x-default` (também no `sitemap.xml`).
- A produção permite indexar as duas páginas da montra e as duas páginas de catálogo por template. O sitemap inclui apenas essas rotas. As demos, incluindo páginas interiores, entregam `X-Robots-Tag: noindex` e continuam acessíveis aos crawlers. Os personalizadores e a página 404 têm meta `noindex`. `robots.txt` restringe `/downloads/`.

## SITE_URL e modo de build

`SITE_URL` define a origem absoluta de canonical, hreflang, Open Graph e sitemap. O build público exige uma origem HTTPS válida, sem porta, credenciais, caminho, query ou fragmento. `npm run deploy:cf` seleciona esse modo antes de publicar. Para testar apenas os artefactos, usar `npm run build:static -- --public` com `SITE_URL` definida.

Por omissão, o build estático e o servidor Node usam meta `noindex` nas páginas geradas e `Disallow: /` no `robots.txt`, sem anunciar o sitemap. O build estático acrescenta também um cabeçalho global `X-Robots-Tag: noindex` para o Cloudflare. Os previews podem receber a origem canónica para manter as ligações corretas. Sem configuração válida, os metadados usam `http://localhost:4321` para desenvolvimento. A configuração de publicação está no [guia Cloudflare](deploy-cloudflare.md).

## Novo template
Acrescente `"<slug>": "descrição em inglês"` a `scripts/showcase/descriptions.en.json` (o teste `test/seo-i18n.test.mjs` exige cobertura total). Áreas novas em `templateArea` precisam de entrada em `AREA_LABELS_EN` (`scripts/showcase/i18n.mjs`).

## Verificação manual
- Inspecionar `<head>`, `sitemap.xml`, `robots.txt` e `_headers` nos dois modos de build.
- QA a 390 px e 1440 px em PT e EN: seletor de língua, filtros, favoritos partilhados, diálogo de preview.
- Vercel: confirmar `/en/templates/<slug>/` num preview. Depois de publicar: Google Search Console.

## Copy da homepage e licenças

A homepage promete apenas preview, personalização (nos templates com `distribution/customizer/<slug>.json`) e download do ZIP sem conta, para avaliação local. A reutilização gratuita (`licenseHeroReuse`, `reuseBadge`, `reuseNote`) só é mostrada quando `template.reuseApproved === true`, calculado em `extractTemplateMeta` com as mesmas regras de `licenseProblems` (licença com `requiresConfirmation` e confirmação documental; ver `docs/distribuicao.md`). Hoje nenhum template está aprovado.
