# Distribuição: ZIP por template

O `npm run build:static` gera `dist/downloads/<slug>.zip` para cada template (e o servidor Node serve a mesma rota `/downloads/<slug>.zip` na hora). Os ZIPs entram antes de `checkAssetLimits`, por isso contam na quota do Cloudflare. Não há alterações em `_headers`, `_redirects`, `vercel.json` ou `wrangler.jsonc`.

## Conteúdo
Tudo dentro de `<slug>/`: os ficheiros do template, `README.md` gerado (com o README original em "Notas do template"), `LICENSE.txt` e `THIRD-PARTY.md`. As capturas de `src/_thumbnails` nunca entram. Os links de volta ao catálogo (`../../index.html`) são reescritos para `index.html`, porque o catálogo não existe no pacote.

## Licenças (decisão pendente do titular)
- `distribution/manifest.json` tem uma entrada obrigatória por template (`codeLicense`), que aponta para `distribution/licenses/<id>.txt`. Sem entrada, o build falha.
- Por omissão todos usam `todos-os-direitos-reservados`. **Mudar para uma licença permissiva é decisão do titular:** acrescentar o texto em `distribution/licenses/` e alterar o id no manifesto.
- Fotografias (Unsplash) e fontes (Google Fonts) são carregadas por URL remoto e **não** são redistribuídas; `THIRD-PARTY.md` indica o fornecedor e a licença.

## Auditoria (`scripts/license-audit.mjs`)
Corre no build. Falha se: houver ficheiro que não seja html/css/js/md/svg sem declaração em `templates.<slug>.assets[<caminho>]` (`source`, `license`, `redistributable: true`); um SVG tiver `<image>` externo/base64 ou `@font-face`; um URL `http(s)` tiver host fora de `remoteHosts` (categoria `asset` ou `link`); um README tiver declaração de licença ("uso comercial permitido", "MIT", "livre") sem `licenseClaimReviewed: true`.

## Testar
`node scripts/template-package.mjs <slug> --out /tmp/x` e `npm test` (`test/template-downloads.test.mjs` extrai cada ZIP e abre-o via `file://` sem rede).

Para editar os templates compatíveis no browser e descarregar um ZIP personalizado, consulte o [guia do personalizador](personalizador.md).
