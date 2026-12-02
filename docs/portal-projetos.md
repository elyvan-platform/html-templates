# Portal Elyvan Labs — Projetos

O portal v0.2.0 apresenta Blocks, Decision Studio e HTML Templates em `/projetos/` e `/en/projetos/`. A montra liga à versão do portal na mesma língua. Os dados e o render estão em `scripts/portal/`. O fluxo entre os projetos é ilustrativo. A integração técnica continua por validar (`integration.validated = false`).

| Projeto | Distribuição e licença |
| --- | --- |
| [Blocks](https://blocks.elyvan-platform.workers.dev/) | Site público indicado para o projeto. Os Blocks têm licença MIT. |
| [Decision Studio](https://decision-studio.elyvan-platform.workers.dev/) | Site público indicado para o projeto. O SDK é privado e está marcado `UNLICENSED`. |
| [HTML Templates](https://html-templates.elyvan-platform.workers.dev/) | Catálogo e ZIPs para avaliação local. Cada template requer autorização para reutilização ou publicação, registada em `distribution/manifest.json`. O portal calcula os totais a partir do catálogo. |

## Publicação

`portalPublish = true` inclui as duas páginas nos builds por omissão. Um build estático com `includePortal: false` omite as páginas, os links da montra e as entradas no sitemap. O gerador do `index.html` da raiz desativa o link do portal porque gera apenas a montra.

| Modo | Páginas e sitemap |
| --- | --- |
| Público com `SITE_URL` HTTPS válida | Páginas indexáveis com canonical próprio e entradas PT/EN no sitemap, com alternates `pt-PT`, `en` e `x-default`. |
| Preview com origem pública | Canonicals e sitemap iguais aos da origem pública. Meta robots, cabeçalhos e `robots.txt` bloqueiam a indexação. |
| Preview sem origem pública | Páginas acessíveis com `noindex` e entradas do portal omitidas do sitemap. |
| Público sem origem pública válida | O build falha com erro de configuração. |

## Verificação

Em 2026-12-02, os pedidos GET aos três destinos terminaram com HTTP 403 no túnel do proxy antes de chegarem aos Workers. Os destinos e as licenças de Blocks e do SDK vêm da tarefa. O manifesto local também regista a licença MIT da versão de `@blocks/headless` distribuída com o template Traço Remodelações e contém as regras de reutilização dos templates.

Com Node 24, `npm ci` e `npm test` terminaram com código 0 (187 testes passaram). O build público e `npm run deploy:cf -- --dry-run` passaram. O smoke do Wrangler local passou em preview com a origem canónica do HTML Templates e com o fallback `http://localhost:4321`. O Playwright validou as duas línguas a 390 e 1440 px, o contraste nos temas claro e escuro, a navegação por teclado e o acesso ao conteúdo e aos links sem JavaScript.

`wrangler whoami` devolveu `You are not authenticated`. A publicação remota do Worker `html-templates` e a inicialização de `html-templates-preview` ficam pendentes. O smoke pós-deploy e o ID da versão servida dependem dessa publicação. O procedimento está em [Deploy no Cloudflare](deploy-cloudflare.md).
