# Deploy no Vercel (site estático)

O Vercel serve um site 100% estático gerado por `npm run build:static` em `dist/`, com as mesmas funções de render (`scripts/showcase-lib.mjs`) usadas pelo servidor Node do Railway (`npm start`, inalterado). Os URLs são idênticos: `/`, `/templates/<slug>` (com ou sem barra final), `/src/<slug>/index.html`, `/downloads/<slug>.zip`, `/src/_thumbnails/…`, `/health` (rewrite para `health.json`) e 404 em pt-PT.

Se forem criadas rotas novas no servidor, atualizar também `scripts/build-static.mjs`.

## Importar do GitHub

1. Vercel → Add New → Project → Import Git Repository (autorizar a GitHub App só para este repositório).
2. Framework Preset: **Other**. Root Directory: `./`.
3. Install `npm ci`, Build `npm run build:static`, Output `dist` (já definidos em `vercel.json`; não ativar overrides).
4. Settings → Build and Deployment → Node.js Version: **22.x**.
5. Variáveis de ambiente: nenhuma. Production Branch: `main`; cada PR recebe um Preview.
6. Rollback: "Promote" de um deployment anterior. Domínio próprio: Settings → Domains.

## Thumbnails / screenshots

Não são gerados no Vercel (sem ImageMagick/Chromium). Após alterar um template: `npx playwright install --with-deps chromium`, ter `convert` (ImageMagick) instalado, `node scripts/capture-thumbnails.mjs --changed` e commit de `src/_thumbnails/`. O build só copia e avisa se faltar algum.

## Verificação

- `npm run smoke -- https://<projeto>.vercel.app` e o mesmo contra o Railway (`--skip-health` ao servir `dist` localmente sem rewrite).
- Manual (390 px): montra, filtro, pesquisa, preview mobile/tablet/desktop, "Abrir site", anterior/seguinte, download do configurador Lume.

## Elegibilidade do plano

O plano **Hobby** é gratuito mas restrito a uso pessoal/não comercial (Fair Use Guidelines e Terms). Se a montra tiver fim comercial (venda, clientes, publicidade, agência), é necessário o **Pro** (pago; confirmar preço em vercel.com/pricing). Sem custos, a alternativa é manter o Railway como produção ou publicar `dist/` num host estático gratuito que permita uso comercial (confirmar termos). Decisão do responsável; verificado a 2026-11-28 apenas com base em conhecimento geral, sem acesso aos termos atuais.

## Estado da publicação

Não foi publicado: não há credenciais Vercel autorizadas. Seguir os passos acima e registar o URL depois do smoke test.

Alternativa: ver [deploy-cloudflare.md](deploy-cloudflare.md) (Cloudflare Workers).

## SITE_URL e indexação
Defina `SITE_URL` nas Environment Variables de Production com o domínio público. Sem ela, `robots.txt` bloqueia tudo (`Disallow: /`). Ver `docs/montra-i18n-seo.md`.
