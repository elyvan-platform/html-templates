# Descoberta na montra

A seleção editorial é a lista `featuredSlugs` em `scripts/showcase-lib.mjs`. Contém três identificadores de diretórios; os restantes templates têm `featured: false` por defeito. Para alterar os destaques, editar essa lista e gerar a montra com `npm run build:catalogue`. Cada template aparece uma única vez: os destacados na primeira secção e os restantes na secção seguinte; em conjunto constituem o catálogo completo.

A pesquisa e o filtro por área aplicam-se às duas secções, e o contador inclui ambas. A ordenação por nome A–Z ou Z–A aplica-se dentro de cada secção, com identificador como desempate crescente. Não existem datas de publicação fiáveis no catálogo, pelo que Z–A é a alternativa determinística a «mais recentes»; datas do filesystem não representam publicação.

## Posicionamento e descoberta na homepage

- O hero explica a proposta (preview, personalização no browser, ZIP sem conta) e tem dois CTAs reais (`#catalogue`): explorar o catálogo e ver os templates personalizáveis (este também liga o filtro).
- O nome de cada cartão é um link para a página individual (`/templates/<slug>/`, `/en/templates/<slug>/`), indexável sem JavaScript.
- O botão "Só personalizáveis" (`#customizable-filter`, a seguir a `#sort`) combina com pesquisa, área e favoritos; "Limpar filtros" desliga-o. Não é persistido.
