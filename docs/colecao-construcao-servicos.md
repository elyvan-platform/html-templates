# Construção e serviços

A coleção reúne Ar Sereno Climatização, Beiral Caleiros e Traço Remodelações.
Os três templates têm versões PT/EN, personalizador e ZIP para avaliação local.
O filtro **Construção e serviços** agrupa-os na montra.

Os negócios e os dados de contacto são fictícios. Ar Sereno e Beiral usam
modelos locais demonstrativos que apresentam intervalos. O Traço usa a Recipe
Construction Estimator v1 para apresentar um total indicativo com IVA. O
pedido prepara um rascunho de email com o destinatário da secção de contactos.
A página usa fontes do sistema e ilustrações CSS próprias.

## Piloto Traço Remodelações

O HTML contém a configuração inerte com `schemaVersion: 1`, o identificador
`construction-estimator` e a versão 1 da composição. O adaptador
`assets/estimate.js` valida o mapeamento e usa o motor distribuído
em `assets/construction-recipe.js`. As duas variantes usam a mesma configuração.

| Origem no formulário | Entrada da Recipe | Contrato |
| --- | --- | --- |
| Largura | `width` | Valor decimal em metros, entre 0,1 e 1 000 |
| Comprimento | `length` | Valor decimal em metros, entre 0,1 e 1 000 |
| Nível de acabamento | `finish` | `standard` ou `premium` |
| Marcador fixo `—` | `customer` | Texto obrigatório para o passo de documento |

O formulário recolhe medidas com resolução de 0,01 m. A Recipe aplica as regras
de acabamento e arredondamento, calcula área e IVA fictício e devolve `total`
como texto decimal em EUR. O adaptador formata esse valor com `Intl.NumberFormat`.
O exemplo oficial de 4 m × 5 m com acabamento padrão devolve 20 m², 250,00 EUR
líquidos, 50,00 EUR de IVA e 300,00 EUR de total. O contrato cobre acabamentos
de uma superfície retangular. Tipo de serviço e demolição são tratados no
pedido de visita. O modelo de documento é executado localmente e o piloto
apresenta apenas o total.

A composição oficial e as entradas públicas de `@blocks/headless` 1.0.0
vêm da revisão `4775b278e362d79def4aa33d65034051ac4f1287` de Blocks #402.
O SHA-256 da composição original é
`e6dbcdcc5b1f8a8de24f6424b3fe27b9781028c7fbd2eeb95d7b3496d88d3003`.
O manifesto de distribuição fixa o SHA-256 do bundle e inclui os avisos e as
licenças integrais de Blocks e Zod 4.6.7 nos dois tipos de ZIP. A licença
própria do Traço continua aplicável ao template. A publicação do derivado
depende de autorização do titular do template. [Blocks #402](https://github.com/elyvan-platform/blocks/pull/35)

Decision Studio #406 validou a separação entre configuração e execução com
Service Quotation, num manifesto experimental `studio-fixture/1`. A experiência
usa `configuration.lines[].unitPriceMinor` e `inputs.quantities`. O piloto usa
o contrato oficial de Construction Estimator acima, com resultados em texto
decimal na fronteira pública. [Decision Studio #406](https://github.com/elyvan-platform/decision-studio/pull/21)

O bundle clássico headless, com cerca de 507 KiB antes de compressão, executa a
composição em `file://` e no iframe do personalizador. O HTML mantém os rótulos,
validação interativa, anúncios e contactos acessíveis. Um bundle React isolado
teria de incluir o runner e dependências visuais. HTML progressivo por si só
oferece o contacto direto quando o JavaScript está indisponível. O cálculo corre
localmente, sem pedidos de rede, persistência, métricas, IA ou backend.

Para reconstruir o bundle, use `src/` do ZIP de fontes headless da revisão
fixada e coloque a composição dessa mesma revisão em
`src/recipes/construction-estimator/composition.json`. Instale `esbuild@0.27.7`
e `zod@4.6.7` no diretório que contém `src/` e corra
`node scripts/bundle-construction-recipe.mjs /caminho/para/src`. Confira o
SHA-256 com o manifesto. Uma atualização requer rever contrato, licenças,
integridade e inventário PT/EN antes de substituir o bundle.

A configuração comercial do Traço aceita duas tarifas em EUR/m² entre
`"0.00"` e `"10000000.00"`, IVA fictício e desconto global antes do IVA.
As duas percentagens são inteiros de 0 a 10000 pontos base. A Recipe v1 usa a
área calculada em m² e liga o desconto global ao resumo. Uma versão que
declare como aplicar outras unidades, margens, descontos de linha ou condições
comerciais é necessária para expor esses campos. O exemplo importável do
personalizador usa 30 m² a 20,00 EUR/m², com 12,5% de desconto e IVA fictício
de 23%, para um total indicativo de 645,75 EUR. Um orçamento vinculativo
exige confirmação do prestador. [Exemplo JSON](personalizador.md#construction-estimator-v1)

## Verificação antes de publicar

- Abra os ZIPs PT e EN offline e experimente o menu, a estimativa e o pedido.
- Alterne o filtro da coleção entre o botão desktop e o seletor mobile.
- Verifique a navegação por teclado, a leitura dos erros com tecnologia de
  apoio e a disposição a 400% de zoom.
- Confirme o aviso indicativo junto do resultado e o estado de pedido ainda
  por enviar. Altere o email no personalizador e confira o destinatário.
- Reveja os dados de demonstração e confirme os contactos, condições,
  alvarás e certificações aplicáveis com o titular antes de publicar.
