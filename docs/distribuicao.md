# Distribuição: ZIP por template

O `npm run build:static` gera `dist/downloads/<slug>.zip` para cada template (e o servidor Node serve a mesma rota `/downloads/<slug>.zip` na hora). Os ZIPs entram antes de `checkAssetLimits`, por isso contam na quota do Cloudflare. Não há alterações em `_headers`, `_redirects`, `vercel.json` ou `wrangler.jsonc`.

## Conteúdo
Tudo dentro de `<slug>/`: os ficheiros do template, `README.md` gerado (com o README original em "Notas do template"), `LICENSE.txt` e `THIRD-PARTY.md`. As capturas de `src/_thumbnails` nunca entram. Os links de volta ao catálogo (`../../index.html`) são reescritos para `index.html`, porque o catálogo não existe no pacote.

## Licenças
- `distribution/manifest.json` tem uma entrada obrigatória por template (`codeLicense`), que aponta para um texto em `distribution/licenses/`. Sem entrada, ou com entrada para um template inexistente, o build falha. O rótulo mostrado no viewer (PT/EN), no personalizador e no `LICENSE.txt` do ZIP é resolvido por slug.
- **Estado atual: os 46 templates estão em `todos-os-direitos-reservados`** (descarga para avaliação local). Não existe, neste repositório, confirmação documental do titular nem prova de autoria das imagens, SVG e restantes assets, pelo que a MIT **não foi ativada em nenhum template**. Não se relicencia sem confirmação do titular.
- A minuta MIT está em `distribution/licenses/mit.draft.txt` (campos `{{year}}` e `{{holder}}`); nunca é publicada como `LICENSE.txt` sem preenchimento. Para ativar a MIT num template, a entrada do manifesto passa a: `codeLicense: "mit"`, `rightsHolder`, `copyrightYear` e `confirmation: { reference, scope }` (referência documental publicável, sem correspondência privada, e âmbito dos ficheiros abrangidos). Sem estes campos a auditoria e o empacotamento falham. A MIT cobre só o código próprio; `THIRD-PARTY.md` mantém as exceções.
- Fotografias (Unsplash) e fontes (Google Fonts) são carregadas por URL remoto e **não** são redistribuídas no ZIP; `THIRD-PARTY.md` indica o fornecedor e a licença. A utilização nas capturas de `src/_thumbnails` (montra) e a verificação ficha a ficha de cada fotografia/família continuam por fazer.

### Decisões por template (46)
| Decisão | Nº | Efeito no download e na página | Prova necessária para resolver |
|---|---|---|---|
| `todos-os-direitos-reservados` (avaliação local) | 46 | ZIP e página mantêm-se; `LICENSE.txt` indica avaliação local, sem redistribuição | Confirmação do titular (âmbito, titular, ano) para MIT do código; por obra de terceiros, licença e atribuição |
| `mit` (código próprio) | 0 | — | — |

Exceções comuns aos 46: fotografias remotas do Unsplash e fontes do Google Fonts (sem ficha por obra; dependem de rede; fora da MIT); SVG e ilustrações locais sem prova de autoria (por exemplo, a ilustração de reserva de `limiar-imobiliaria`); miniaturas da montra com capturas dessas imagens. Lista completa de slugs: chaves de `templates` em `distribution/manifest.json`.

## Auditoria (`scripts/license-audit.mjs`)
Corre no build. Falha se: houver ficheiro que não seja html/css/js/md/svg sem declaração em `templates.<slug>.assets[<caminho>]` (`source`, `license`, `redistributable: true`); um SVG tiver `<image>` externo/base64 ou `@font-face`; um URL `http(s)` tiver host fora de `remoteHosts` (categoria `asset` ou `link`); um README tiver declaração de licença ("uso comercial permitido", "MIT", "livre") sem `licenseClaimReviewed: true`.

## Testar
`node scripts/template-package.mjs <slug> --out /tmp/x` e `npm test` (`test/template-downloads.test.mjs` extrai cada ZIP e abre-o via `file://` sem rede).

Para editar os templates compatíveis no browser e descarregar um ZIP personalizado, consulte o [guia do personalizador](personalizador.md).

## Variantes EN

Para os templates com EN publicado, o build escreve `downloads/en/<slug>.zip` e `src/_localized/en/<slug>/`; o servidor Node serve os mesmos destinos e devolve 404 para idiomas ou slugs inexistentes. O ZIP EN tem a mesma estrutura (`<slug>/`, `index.html` na raiz, ligações relativas), instruções em inglês, licença e créditos. O ZIP personalizado parte do ZIP base do idioma escolhido.

Guia para quem descarrega um ZIP e o quer publicar: ver `docs/guia-publicacao.md` (página `/guia/publicar/`).

Métricas de adoção e feedback (piloto, desligado por omissão): ver [metricas.md](metricas.md).
