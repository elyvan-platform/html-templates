# Guia interativo: publicar o ZIP gratuitamente

Documento para quem mantém o guia. O guia em si é uma página da montra, para quem descarrega um ZIP e o quer publicar (distinto do deploy da própria montra, ver `docs/deploy-cloudflare.md` e `docs/deploy-vercel.md`).

## Rotas e código

- PT `/guia/publicar/`, EN `/en/guia/publicar/` (o servidor Node aceita também sem barra final).
- `scripts/deploy-guide.mjs`: `renderDeployGuidePage(templates, { lang, siteUrl, allowIndexing })`. Todo o conteúdo é renderizado no servidor (exemplo por omissão: `estrato-startup`); o JavaScript só troca o texto dos `data-slot` e mostra o alojamento escolhido. Sem JavaScript, todos os destinos ficam visíveis.
- `scripts/deploy-guide/content.mjs`: textos PT/EN, `guideVersion`, `compatibilityDate` (igual a `wrangler.jsonc`) e, por alojamento, `limits`, `sources`, `verifiedAt` e `verification`. Não pôr limites de alojamentos noutros ficheiros.
- `?template=<slug>` pré-seleciona o template (validado contra a lista de slugs; o valor nunca vai para `innerHTML`). A montra e o viewer ligam ao guia.
- O guia está no sitemap e segue `allowIndexing`, como as outras páginas. Não pede credenciais, não tem `fetch` nem botões de publicação; a CLI usa `wrangler login` (OAuth no browser do utilizador).

## Como reverificar

1. Abrir cada URL de `sources` em `content.mjs` e confirmar limites, passos do painel e termos.
2. Atualizar `limits`, `verifiedAt` e `verification` (`official-docs` só se a fonte foi mesmo lida; caso contrário `general-knowledge`, que a página apresenta como «confirmar na fonte oficial»).
3. Subir `guideVersion` e registar abaixo. `npm test` valida fontes https de domínios oficiais, datas ISO e o exemplo de formulário em `src/estrato-startup`.

## Estado da verificação

Na v1.0.0 não foi possível abrir as fontes oficiais: todos os alojamentos estão como `general-knowledge`. Verificação manual pendente: 390 px, sem JavaScript e com teclado (o axe automático cobre claro, escuro e 390 px).

## Changelog

- **1.0.0** (2026-11-29): primeira versão PT/EN com Cloudflare Workers, Cloudflare Pages, GitHub Pages, Netlify Drop e Vercel Hobby; secções de caminhos e formulários de demonstração.
