# Construção e serviços

A coleção reúne Ar Sereno Climatização, Beiral Caleiros e Traço Remodelações.
Os três templates têm versões PT/EN, personalizador e ZIP para avaliação local.
O filtro **Construção e serviços** agrupa-os na montra.

Os negócios e os contactos são fictícios. Os três estimadores apresentam um
total indicativo em EUR, com decomposição, desconto global antes do IVA e
IVA fictício. O orçamento vinculativo depende da avaliação e confirmação
pelo prestador. O pedido prepara um rascunho de email com o destinatário da
secção de contactos.

| Template | Recipe v1 | Modelo |
| --- | --- | --- |
| Traço Remodelações | `construction-estimator` | Largura × comprimento em m², com tarifa padrão de 12,50 EUR/m² ou superior de 18,00 EUR/m² e IVA fictício de 20%. |
| Ar Sereno Climatização | `hvac-service-estimator` | Tarifa por equipamento conforme o serviço. A área entra na instalação e na substituição. A tubagem entra na instalação sem pré-instalação, com suplemento fixo para acesso condicionado. |
| Beiral Caleiros | `gutter-service-estimator` | Tarifa por metro linear, escolhida pelo material na instalação e pelo serviço nos restantes casos. Suplementos por tubo de queda, metro de limpeza adicional e piso acima do primeiro, mais deslocação fixa. |

Ar Sereno e Beiral usam IVA ilustrativo de 23%. Os três começam com desconto
zero. Consulte os [exemplos e parâmetros do personalizador](personalizador.md#recipes-de-serviços)
para configurar outros valores.

Cada página inclui um mapeamento inerte `estimate-config` com esquema v1. O
mesmo adaptador `assets/estimate.js` valida as entradas do formulário e usa
`assets/blocks-recipes.js` para executar a composição. PT e EN usam os mesmos
dados e o mesmo motor. As composições usam os contratos oficiais `form`,
`calculation`, `rules`, `quote` e `document`. O documento é produzido
localmente como parte do resultado da Recipe. Os ZIPs calculam em `file://`.

## Reconstrução e integridade

1. Obtenha `blocks-headless-1.0.1-source.zip`, `manifest.json` e `SHA256SUMS`
   da [release imutável de Blocks](https://github.com/elyvan-platform/blocks/tree/1217e37c3698f12898790f30752d2d3141e8b70e/packages/blocks/headless/releases/1.0.1).
2. Instale `npm install --prefix /caminho/para/release --no-save esbuild@0.27.7 zod@4.6.7`.
3. Execute `node scripts/bundle-blocks-recipes.mjs /caminho/para/release` na raiz
   deste repositório, com `unzip` disponível. O script verifica o ZIP, a composição
   oficial do Traço e os digests das composições locais antes de compilar.
4. Confira o SHA-256 comum em `distribution/manifest.json` e nas revisões de
   scripts PT/EN em `distribution/localized/`. Execute
   `node scripts/generate-customizer.mjs --check` e `npm test`.

Cada ZIP inclui os avisos e as licenças de Blocks e Zod. Os três templates
mantêm a licença própria de todos os direitos reservados. Confirme os
direitos com o titular antes de publicar ou redistribuir, incluindo no
Decision Studio.

## Verificação antes de publicar

- Abra os ZIPs PT e EN offline e experimente o menu, a estimativa e o pedido.
- Alterne o filtro da coleção entre o botão desktop e o seletor mobile.
- Verifique a navegação por teclado, a leitura dos erros com tecnologia de
  apoio e a disposição a 400% de zoom.
- Confirme o aviso indicativo junto do resultado e o estado de pedido ainda
  por enviar. Altere o email no personalizador e confira o destinatário.
- Reveja os dados de demonstração e confirme os contactos, condições,
  alvarás e certificações aplicáveis com o titular antes de publicar.
