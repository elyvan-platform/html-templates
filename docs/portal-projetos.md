# Portal Elyvan Labs — Projetos

O portal v0.2.0 apresenta Blocks, Decision Studio e HTML Templates em `/projetos/` e `/en/projetos/`. A montra liga à versão do portal na mesma língua. Os dados e o render estão em `scripts/portal/`. O fluxo entre os projetos é ilustrativo. A integração técnica continua por validar (`integration.validated = false`).

| Projeto | Posicionamento, ligações e licença |
| --- | --- |
| Blocks | Lógica de negócio reutilizável e componentes React funcionais (13 blocos, construtores visuais, `@blocks/headless` 1.0.1). Licença MIT. Ligações: [Recipes](https://blocks.elyvan-platform.workers.dev/recipes), [manifesto headless 1.0.1](https://blocks.elyvan-platform.workers.dev/downloads/headless/1.0.1/manifest.json) e [site público](https://blocks.elyvan-platform.workers.dev/). |
| Decision Studio | Laboratório de investigação para decisões de IA estruturadas e execução determinística. SDK privado `UNLICENSED`, sem licença pública. Ligações: [laboratório híbrido](https://decision-studio.elyvan-platform.workers.dev/lab/hybrid), [laboratório de aplicação](https://decision-studio.elyvan-platform.workers.dev/lab/application) e [site público](https://decision-studio.elyvan-platform.workers.dev/). |
| HTML Templates | Sites HTML personalizáveis com funcionalidade configurável. Avaliação local; a reutilização ou publicação requer autorização por template, registada em `distribution/manifest.json`. Os totais (templates e personalizáveis) são calculados a partir de `src/` e do catálogo do personalizador. Ligações: personalizador Traço Remodelações (só em português, sem prefixo `/en`), montra, guia de publicação e [site público](https://html-templates.elyvan-platform.workers.dev/). |

O código-fonte continua "Por confirmar" nos três projetos: não há evidência de repositório público.

## Origem dos factos

`scripts/portal/content.mjs` regista `source` em cada facto. Vêm da tarefa (não verificáveis neste repositório): 13 blocos, construtores visuais, SDK privado e todos os URLs externos. Vêm do repositório: os números do HTML Templates (49 templates e 42 personalizáveis na revisão atual, calculados) e `@blocks/headless` 1.0.1 (MIT) no manifesto de distribuição.

## Integração

`integration.validated = false`. Verificado localmente: o Traço Remodelações inclui `@blocks/headless` 1.0.1 e o fluxo importação → Blocks → pré-visualização → ZIP é testado com vetores locais. Os exports reais do Decision Studio (`TRACO_STUDIO_EXPORTS`) ainda não têm E2E, por isso o portal não anuncia integração total.

## Publicação

`portalPublish = true` inclui as duas páginas nos builds por omissão. Um build estático com `includePortal: false` omite as páginas, os links da montra e as entradas no sitemap. O gerador do `index.html` da raiz desativa o link do portal porque gera apenas a montra.

| Modo | Páginas e sitemap |
| --- | --- |
| Público com `SITE_URL` HTTPS válida | Páginas indexáveis com canonical próprio e entradas PT/EN no sitemap, com alternates `pt-PT`, `en` e `x-default`. |
| Preview com origem pública | Canonicals e sitemap iguais aos da origem pública. Meta robots, cabeçalhos e `robots.txt` bloqueiam a indexação. |
| Preview sem origem pública | Páginas acessíveis com `noindex` e entradas do portal omitidas do sitemap. |
| Público sem origem pública válida | O build falha com erro de configuração. |

## Verificação

Em 2026-12-02, os pedidos GET aos destinos externos (sites públicos, Recipes, manifesto e laboratórios) não foram repetidos com sucesso: os anteriores terminaram com HTTP 403 no túnel do proxy antes de chegarem aos Workers. Os destinos e as licenças de Blocks e do SDK vêm da tarefa. O manifesto local também regista a licença MIT da versão de `@blocks/headless` distribuída com o template Traço Remodelações e contém as regras de reutilização dos templates.

Com Node 24, `npm ci` e `npm test` terminaram com código 0 (211 testes passaram). O build público e `npm run deploy:cf -- --dry-run` passaram. O smoke do Wrangler local passou em preview com a origem canónica do HTML Templates e com o fallback `http://localhost:4321`. O Playwright validou as duas línguas a 390 e 1440 px, o contraste nos temas claro e escuro, a navegação por teclado e o acesso ao conteúdo e aos links sem JavaScript.

`wrangler whoami` devolveu `You are not authenticated`. A publicação remota do Worker `html-templates` e a inicialização de `html-templates-preview` ficam pendentes. O smoke pós-deploy e o ID da versão servida dependem dessa publicação. O procedimento está em [Deploy no Cloudflare](deploy-cloudflare.md).
