# Deploy no Cloudflare Workers (Static Assets)

O Wrangler publica `dist/` no Worker `html-templates`. O host canónico é `https://html-templates.elyvan-platform.workers.dev`.

## Configuração no dashboard

Em **Workers & Pages → html-templates → Settings → Build**, usar:

| Campo | Valor |
| --- | --- |
| Git repository | Repositório deste projeto |
| Production branch | `main` |
| Root directory | `/` |
| Build command | `npm run build` |
| Deploy command | `npm run deploy:cf` |
| Non-production branch deploy command (Preview command) | `npm run deploy:cf:preview` |
| Build variables and secrets | `SITE_URL=https://html-templates.elyvan-platform.workers.dev` (sem barra final) e `NODE_VERSION=22`. Opcionalmente, `PRODUCTION_BRANCH=main`. |

Com a instalação automática ativa, o Workers Builds instala as dependências a partir do lockfile. Se a instalação automática estiver desativada, usar `npm ci && npm run build` como Build command. Definir `SITE_URL` nas variáveis de build do ambiente de produção para os comandos de build e deploy. Se o dashboard apresentar variáveis separadas para Preview, definir aí o mesmo `SITE_URL` e `NODE_VERSION` para manter a origem canónica.

Em **Settings → Domains & Routes**, confirmar que `workers.dev` está ativo e Preview URLs está desativado para `html-templates`.

O Workers Builds indica o branch em `WORKERS_CI_BRANCH`. O build gera `dist/` uma única vez e copia as miniaturas versionadas. Em `main`, gera metadados públicos. Nos outros branches, gera um artefacto com `noindex` e bloqueio em `robots.txt`. Os comandos de deploy verificam o modo e os assets antes de chamar o Wrangler. O deploy direto com `npx wrangler deploy` também funciona depois do build público, usando o mesmo `wrangler.jsonc`. [Configuração do Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

Manter os builds de branches não produtivos desativados até inicializar `html-templates-preview` e confirmar que o token do Workers Builds tem acesso aos dois Workers. Para inicializar o Worker de preview com acesso autorizado:

```sh
CF_BUILD_MODE=preview npm run build && npx --yes wrangler@4 deploy --env preview
```

Depois, `npm run deploy:cf:preview` carrega versões nesse Worker separado. [Documentação dos Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)

Para migrar para um domínio próprio, adicionar `routes: [{ "pattern": "<host>", "custom_domain": true }]` ao `wrangler.jsonc`, definir `workers_dev: false` e atualizar `SITE_URL` antes de repetir o build e o deploy.

## Verificação local

```sh
export SITE_URL=https://html-templates.elyvan-platform.workers.dev
npm run build && npm run deploy:cf -- --dry-run
```

Para servir um preview local:

```sh
unset SITE_URL
CF_BUILD_MODE=preview npm run build && npm run preview:cf
```

Noutro terminal:

```sh
npm run smoke -- http://localhost:8787 --cloudflare --mode=preview --canonical=http://localhost:4321
```

Se o build de preview recebeu `SITE_URL`, usar essa origem em `--canonical`.

## Publicação e verificação

1. Atualizar os comandos de build e deploy no dashboard e confirmar `SITE_URL` e **Domains & Routes**.
2. Disparar um build de `main` com a correção ou, com acesso autorizado e `SITE_URL` definida, executar `npm run build && npm run deploy:cf`.
3. Correr o smoke público após a publicação:

   ```sh
   PUBLIC_ORIGIN=https://html-templates.elyvan-platform.workers.dev
   npm run smoke -- "$PUBLIC_ORIGIN" --cloudflare --mode=public --canonical="$PUBLIC_ORIGIN"
   ```

4. Registar o ID da versão publicada e o resultado do smoke. Para verificar uma versão de preview, usar `npm run smoke -- "$PREVIEW_ORIGIN" --cloudflare --mode=preview --canonical="$PUBLIC_ORIGIN"`, com `PREVIEW_ORIGIN` definido para o URL da versão.
5. Se for necessário um rollback, selecionar uma versão anterior no dashboard do mesmo Worker e repetir o smoke.

O smoke cobre a montra e o portal Elyvan Labs em PT e EN, incluindo navegação, identificação dos projetos, canonical, alternates e diretivas de indexação do portal. Também verifica `/health`, sitemap, robots, páginas de template, demos incorporadas, personalizador e downloads ZIP. A opção `--alias=<origem>` verifica domínios alternativos que devam estar desativados ou protegidos.

## Plano Free

O projeto usa apenas Workers Static Assets. O build e o deploy verificam o limite de 20 000 ficheiros e de 25 MiB por ficheiro, incluindo os ZIPs. O site dispensa Worker script e add-ons. [Limites de Static Assets](https://developers.cloudflare.com/workers/static-assets/#limits)

`/health` é um rewrite para `/health.json` em `_redirects`. `_headers` inclui as diretivas de indexação e permite os iframes das demos. URLs HTML continuam a funcionar com redirects para a barra final onde aplicável, e as rotas em falta servem `404.html` com status 404.

Gerar miniaturas localmente com `npm run build:catalogue` e versionar `src/_thumbnails/`. O guia para quem publica um template descarregado está em [guia-publicacao.md](guia-publicacao.md).
