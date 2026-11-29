# Deploy no Cloudflare Workers (Static Assets)

O Wrangler publica `dist/` como Workers Static Assets. A configuração mantém um Worker de produção e um Worker separado para previews de versões.

## Workers Builds

1. Ligar o repositório ao Worker `html-templates` e escolher `main` como branch de produção. Usar a raiz `/` e Node 22.
2. Deixar o Build command vazio se a instalação automática estiver ativa. Se for preciso escolher npm explicitamente, usar `npm ci` como Build command. Os comandos de publicação geram os assets uma vez.
3. Em **Build variables**, definir `SITE_URL` com a origem HTTPS aprovada. Disponibilizar o mesmo valor ao build de previews para manter os metadados canónicos. Esta variável é lida pelo Node durante o build.
4. Definir **Deploy command** da produção como `npm run deploy:cf`. O comando valida `SITE_URL`, recompila em modo público e publica com Version URLs desativados. Para um domínio próprio, configura esse domínio como única rota e desativa `workers.dev`. Se a origem aprovada for `workers.dev`, confirmar no Dashboard que o URL principal desse Worker coincide exatamente com `SITE_URL`.
5. Criar o Worker `html-templates-preview` na mesma conta e ativar os Version URLs nesse Worker. Para o inicializar, correr `npm run build:static && npx wrangler@4 deploy --env preview` com o acesso de publicação aprovado. Definir **Non-production branch deploy command** como `npm run deploy:cf:preview`. Este comando gera um artefacto fechado e carrega uma versão no Worker de previews. A identidade usada pelo Workers Builds precisa de acesso aos dois Workers.
6. Em **Settings → Domains & Routes**, validar que o Worker de produção só serve o host aprovado e que os Version URLs estão desativados. Para rollback, escolher uma versão do mesmo Worker e repetir o smoke.

Os Version URLs do Cloudflare podem ser configurados por Worker. [Documentação dos Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)

Localmente, correr `npm run build:static && npm run preview:cf` e depois `npm run smoke -- http://localhost:8787 --cloudflare --mode=preview --canonical=http://localhost:4321`. Se o build local recebeu `SITE_URL`, passar essa origem ao smoke.

## Limites (plano Free)
20 000 ficheiros e 25 MiB por ficheiro; `build:static` falha se excedidos (hoje ~577 ficheiros em `src/`, 8,3 MB, mais 46 ZIPs em `dist/downloads/`, ver `docs/distribuicao.md`). Pedidos a assets são gratuitos. Não ativar Workers Paid nem add-ons.

## Comportamento
- `/health` é um rewrite 200 para `/health.json` (`_redirects`); headers em `_headers` (paridade com `vercel.json`, sem `X-Frame-Options` por causa dos iframes).
- 404: `404.html` da raiz com status 404 (`not_found_handling: 404-page`).
- Diferença face ao Railway: `/templates/<slug>` e `/src/<slug>/index.html` respondem 307 para a versão com barra final; os URLs antigos continuam a funcionar.
- Ao mudar rotas/headers, atualizar o servidor Node, `vercel.json`, `scripts/build-static.mjs` (`_redirects`/`_headers`) e `wrangler.jsonc`.
- Thumbnails: gerar localmente e fazer commit de `src/_thumbnails/` (como no guia Vercel).
- Termos: o uso comercial no Free parece permitido; confirmar os termos atuais da Cloudflare (verificado só com conhecimento geral a 2026-11-28).

## Verificação após publicação

Com as origens confirmadas, correr os dois comandos abaixo. `PUBLIC_ORIGIN` é a origem canónica aprovada. `PREVIEW_ORIGIN` é o URL de uma versão no Worker de previews.

```sh
npm run smoke -- "$PUBLIC_ORIGIN" --cloudflare --mode=public --canonical="$PUBLIC_ORIGIN"
npm run smoke -- "$PREVIEW_ORIGIN" --cloudflare --mode=preview --canonical="$PUBLIC_ORIGIN"
```

Acrescentar `--alias=<origem>` ao smoke público para cada URL alternativo conhecido que deva estar desativado ou protegido. Confirmar a configuração de Version URLs no Dashboard e registar as origens, os IDs das versões e os resultados dos dois smokes.

A origem aprovada e os URLs de versões publicadas ainda estão por confirmar.

Guia para quem descarrega um ZIP e o quer publicar: ver `docs/guia-publicacao.md` (página `/guia/publicar/`).
