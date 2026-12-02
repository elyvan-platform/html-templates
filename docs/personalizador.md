# Personalizador de templates

O botão **Personalizar** nos cartões e nas páginas dos templates suportados abre o editor. Este funciona no browser, tanto com `npm run dev` como no build estático. O preview tem vistas mobile, tablet e desktop. Enquanto houver erros, mantém a última pré-visualização válida.

Use **Exportar configuração (.json)** para guardar os valores e os metadados dos ficheiros. Ao importar a configuração, volte a selecionar as imagens indicadas. Use **Descarregar ZIP personalizado** para obter o site e os seus ficheiros. Extraia o ZIP e abra a página de entrada (normalmente `index.html`). O HTML, o CSS, o JavaScript e as imagens carregadas acompanham o pacote. Os recursos remotos do template continuam a depender da rede. Num browser sem suporte para descompactar deflate raw, o preview e o JSON continuam disponíveis.

## Contrato do manifesto

Cada ficheiro `distribution/customizer/<slug>.json` tem `schemaVersion: 1`, `slug`, `title`, `fields` e `contrast`. O slug corresponde a um template em `src/`. Os campos têm um identificador estável, `type`, `label`, `default` e `targets`. Podem indicar `required`, `help` e `maxLength`.

| Tipo | Valores e alvos |
| --- | --- |
| `text` | Uma linha de texto com escape HTML na saída |
| `email` | Endereço validado. Use `{{email}}` em ligações `mailto:` e `{{value}}` no texto visível |
| `tel` | Número com espaços e pontuação opcionais. Use `{{tel}}` em ligações `tel:` |
| `url` | URL HTTP ou HTTPS, apenas em atributos `href` entre aspas |
| `color` | Cor sRGB em formato `#RRGGBB`. Use um alvo `cssVar` no primeiro bloco `:root` |
| `image` | PNG, JPEG ou WebP. Defina `maxBytes` e use `{{src}}`. Indique `altField` para imagens de conteúdo. O texto alternativo personalizado é aplicado quando a imagem é substituída |

Um alvo literal indica `file`, `find` e, opcionalmente, `replace` e `count`. O caminho é relativo à pasta do template. Por omissão, espera-se uma ocorrência e usa-se `{{value}}`. Os alvos de cada ficheiro são localizados no original e não se podem sobrepor. Use alvos HTML apenas em texto ou atributos entre aspas, fora de scripts e estilos. Em CSS, use variáveis para cores e `{{src}}` para caminhos de imagens gerados pelo editor.

Em `contrast`, cada par tem `fg`, `bg` e `min`. Use os identificadores dos campos de cor ou uma cor hexadecimal fixa. Para texto de tamanho normal, use pelo menos 4,5:1. Escolha os pares a partir das combinações efetivas do template, incluindo texto fixo sobre um fundo editável. Os pares declarados são validados antes da exportação.

## Inventário e promoção

`distribution/customizer-catalog.json` inventaria os 49 slugs descobertos por `listTemplateDirectories()` e declara o lote e o estado de cada um. Um template pendente mantém o viewer e o ZIP original. O motivo está registado na sua entrada. Só os templates suportados têm manifesto publicável e rota de editor.

Os novos editores expõem o nome no título da página e um destaque ou marca visível, com layout fixo. As descrições destes campos estão no registo. Os três contratos originais, com campos e secções específicos, têm fonte em `distribution/customizer-sources/`. Os manifestos em `distribution/customizer/` são gerados a partir dessas descrições e do ZIP original:

```sh
node scripts/generate-customizer.mjs
node scripts/generate-customizer.mjs --check
npm test
```

O modo `--check` compara os artefactos sem escrever ficheiros e apresenta o total e as pendências por lote. A CI verifica a igualdade dos inventários, os valores originais byte a byte e a aplicação e exportação de cada campo. Antes de promover um slug, confirme os alvos em todas as páginas afetadas, o texto após o arranque e interações do JavaScript, os recursos locais e a navegação no preview e no ZIP extraído. Atualize também a montra com `node scripts/generate-showcase.mjs`.

Os manifestos podem declarar `entry` (por omissão, `index.html`), `pages` (por omissão, só a entrada) e `variantFile` (por omissão, `assets/style.css`). O seletor de página e as ligações sem parâmetros entre páginas declaradas usam a edição em memória. O preview mantém a ordem de carregamento do template e resolve recursos relativamente à página ou à folha de estilo que os referencia.

## Secções declarativas

Declare `layout: "fixed"` quando o layout é fixo. Templates com disposição editável declaram `sections` na página de entrada, mantendo `schemaVersion: 1`. Não há HTML nem CSS escrito pelo utilizador: o utilizador só escolhe a ordem, a visibilidade e uma variante de uma lista fechada. Cada secção, por ordem no documento, tem:

- `id`, `label` e `start`: o literal exato da etiqueta de abertura na página de entrada (uma única ocorrência, com atributo `class`). O fim é o primeiro `</section>` seguinte e não pode haver `<section` aninhada.
- `locked: true`: a secção mantém o lugar e não se oculta. É obrigatório no hero (contém o `h1`) e nas secções de que `assets/main.js` depende.
- `optional: true`: a secção pode ser ocultada. Todas as ocorrências de `href="#<id>"` fora dela têm de ser cobertas por `nav` (o literal da ligação no menu, uma única ocorrência) ou por `links` (outros literais, removidos com a secção). Secções com CTAs essenciais não são opcionais.
- `variants`: lista de `{ id, label, class, css }`. A variante acrescenta `class` à etiqueta da secção e o `css` é anexado ao fim de `variantFile`. Só alteram disposição (sem cores nem `url(`, `@import` ou `!important`), e os seletores começam por `.<class>`; é permitido um `@media` simples à volta.

As secções móveis ocupam os lugares das secções móveis do original, por isso o conteúdo entre secções não muda. O menu mantém a sua ordem enquanto as secções estão na ordem original; depois de reordenar, segue a ordem das secções. Os números das eyebrows ("01 / …") não são renumerados. Os campos podem ter `section: "<id>"` ou `group: "theme"` para agrupar o formulário. Um campo tem de ficar inteiramente dentro de uma secção ou inteiramente fora de todas, e não pode tocar na etiqueta `start`.

O estado de layout é `{ order, hidden, variants }`. Aparece como `layout` em `personalizacao.json` e nos projetos apenas quando difere do original; ficheiros sem `layout` abrem com o layout original. Ids desconhecidos são ignorados; repetições, ocultar secções não opcionais ou variantes inexistentes são erros. O ZIP e a pré-visualização usam a mesma função `applyCustomization`, e o README do ZIP lista as alterações de layout. As imagens carregadas para secções ocultas continuam no ZIP.

**Anular e repor.** O editor guarda até 100 estados (a escrita seguida no mesmo campo conta como um). "Anular", "Refazer" (Ctrl/⌘+Z e Ctrl/⌘+Shift+Z fora dos campos de texto), "Repor secções" e "Repor tudo" não pedem confirmação porque são anuláveis. Abrir um projeto reinicia o histórico. Ao restaurar uma imagem, o campo de ficheiro não mostra o nome, mas o botão "Remover" indica que há imagem.

Ao declarar `sections` para outro template, corra `test/customizer-sections.test.mjs`, que valida âncoras, navegação, CSS das variantes e um layout extremo.

## Imagens, isolamento e licenças

Os ficheiros são lidos no browser. O editor verifica tamanho, assinatura e capacidade de descodificar a imagem. Os nomes de origem não são usados no ZIP. O iframe de preview tem origem opaca, usa `sandbox="allow-scripts"` e recebe as imagens carregadas como URLs `data:`.

O ZIP personalizado parte do ZIP de distribuição. Preserva `LICENSE.txt` e as atribuições em `THIRD-PARTY.md` e inclui `personalizacao.json`. Se houver imagens próprias, exige uma declaração de direitos e regista os respetivos caminhos em `THIRD-PARTY.md`. A licença do código é a indicada no ZIP original. Os dados e serviços de demonstração devem ser confirmados antes de usar o template.

O editor também é acessível a partir do cartão do template na montra (PT e EN) e do viewer EN, com `hreflang="pt-PT"` porque o editor só existe em português.

## Projetos guardados

O painel "Os meus projetos" guarda vários projetos no próprio browser, sem conta nem backend.

- **Onde ficam:** IndexedDB, base `template-space-personalizador` (versão 1), object store `projects`. Cada registo tem `schemaVersion`, `id`, `template`, `name`, datas, `revision`, os valores em bruto dos campos, as imagens (bytes) e uma miniatura opcional (gerada a partir da primeira imagem, até 240 px). A declaração de direitos sobre as imagens **não** é guardada: tem de ser confirmada em cada ZIP.
- **Guardar e abrir:** "Guardar projeto" cria ou atualiza o registo; com um projeto aberto há gravação automática cerca de 1 s após cada alteração. Pode haver rascunhos com erros; o JSON e o ZIP continuam bloqueados enquanto existirem.
- **Duplicar, apagar, exportar:** cada projeto tem os botões "Abrir", "Duplicar", "Exportar" e "Apagar" (com confirmação). "Apagar todos os projetos deste browser" limpa tudo.
- **Export/import:** o ficheiro `<slug>-projeto-<nome>.json` (formato `template.space/projeto`) inclui as imagens em base64 mas não a miniatura. "Importar projeto (.json)" (máx. 8 MiB) cria sempre um projeto novo e também aceita um `personalizacao.json` antigo, sem imagens. O export "configuração (.json)" e o ZIP não mudam e não incluem nome, id nem miniatura do projeto.
- **Migrações:** registos de versões anteriores são migrados numa cópia e só regravados se tudo correr bem. Registos de uma versão mais recente ficam só de leitura ("Criado numa versão mais recente do editor"): não são abertos nem reescritos, mas podem ser exportados e apagados. Registos danificados aparecem marcados e só podem ser exportados ou apagados. Campos removidos do template são ignorados ao abrir.
- **Quota e erros:** sem espaço, a mensagem pede para apagar projetos ou imagens e o editor mantém o estado em memória. Se o armazenamento não estiver disponível (por exemplo, em modo privado), o painel avisa e desativa os botões; a pré-visualização, o JSON e o ZIP continuam a funcionar. Alterações noutro separador ao mesmo projeto não são substituídas: o editor oferece guardar como cópia ou recarregar.
- **Safari/WebKit** pode apagar a IndexedDB após 7 dias sem visitas: exporte os projetos como cópia de segurança.

### Privacidade

Os projetos nunca saem do browser: não há pedidos de rede com o id ou o nome, e a pré-visualização corre num iframe de origem opaca sem acesso a esta base. Os templates em `/src/` partilham a origem do editor; não inclua scripts de terceiros neles sem rever este ponto. Para apagar os dados, use os botões de apagar ou limpe os dados do site no browser.

## Idioma do conteúdo

Nos templates publicados em EN (ver [montra-i18n-seo.md](montra-i18n-seo.md)), o formulário tem o seletor «Idioma do conteúdo». `?lang=en` abre diretamente em inglês; sem parâmetro, PT-PT. A mesma variante determina o manifesto (`distribution/customizer/<slug>.en.json`), a base da pré-visualização e o ZIP usado na exportação. Ao trocar de idioma, os valores por omissão mudam, mas as edições explícitas, imagens e disposição mantêm-se.

O idioma é guardado em `personalizacao.json`, nos projetos e no histórico (`language`). Documentos antigos sem `language` são lidos como PT-PT; um idioma inexistente para o template gera erro e preserva o projeto aberto. Apenas os campos editados são gravados como alterações, para que a mudança de idioma não fixe o texto por omissão.

## Recipes de serviços

Os três templates da coleção partilham a edição de dados iniciais, tarifas,
IVA, desconto e rótulos PT/EN. A Recipe fica guardada com o projeto, entra no
histórico de desfazer e refazer e acompanha o JSON e o ZIP. O ficheiro só
pode ser importado na variante correspondente. A personalização exige
confirmação de direitos do titular para publicar ou redistribuir o template.

### Construction Estimator v1

O Traço declara a capacidade `construction-estimator` v1 nos manifestos PT e
EN. No painel da Recipe, pode alterar as medidas iniciais, o acabamento, o
nome do cliente, as tarifas por m², o IVA fictício e o desconto global. Cada idioma tem os seus próprios
rótulos. Ao desativar o estimador, as edições ficam guardadas e o contacto
continua disponível. Um projeto antigo sem o bloco `recipe` abre com o
estimador original ativo.

O mesmo bloco opcional é usado no JSON de configuração e no ficheiro de
projeto. Guarde este exemplo fictício como `personalizacao.json` e importe-o na variante PT do Traço.

```json
{
  "schemaVersion": 1,
  "template": "traco-remodelacoes",
  "language": "pt-PT",
  "values": {},
  "assets": {},
  "recipe": {
    "id": "construction-estimator",
    "version": 1,
    "enabled": true,
    "fields": { "width": 6, "length": 5, "finish": "premium", "customer": "Cliente fictício" },
    "parameters": { "premiumRate": "20.00", "vatRateBp": 2300, "globalDiscountBp": 1250 },
    "labels": {
      "pt-PT": { "premium": "Superior", "action": "Estimar agora" },
      "en": { "action": "Estimate now" }
    }
  }
}
```

As medidas aceitam 0,1 a 1000 metros com até duas casas decimais. Os acabamentos
enviam `standard` ou `premium`. `standardRate` e `premiumRate` são montantes
decimais em EUR/m², com duas casas decimais, de `"0.00"` a `"10000000.00"`.
O editor aceita vírgula ou ponto para as tarifas e exporta sempre duas casas
decimais com ponto. `vatRateBp` e `globalDiscountBp` aceitam inteiros de 0 a
10000 pontos base (100 pontos base equivalem a 1%). Blocks aplica o desconto
global ao subtotal antes de calcular o IVA. Um zero explícito é válido e um
campo comercial vazio pede correção.

A Recipe v1 calcula a área em m² e usa essa unidade para as duas tarifas.
Esta versão suporta o desconto global ligado ao resumo da composição.
Unidades alternativas, margens, descontos de linha e condições comerciais
adicionais exigem um contrato de Recipe que declare esses campos e a sua
semântica. A importação rejeita chaves fora do contrato suportado.
Os rótulos aceitam as chaves `width`, `length`, `finish`, `standard`,
`premium` e `action`. Os valores omitidos vêm da variante original. O motor
Blocks valida e executa a composição com os parâmetros configurados.

A pré-visualização calcula o exemplo de 30 m² a 20,00 EUR/m². O desconto é
75,00 EUR, o líquido é 525,00 EUR, o IVA é 120,75 EUR e o total é 645,75 EUR.
Ao omitir o desconto, obtém 738,00 EUR. A estimativa é ilustrativa e não
vinculativa. Um orçamento vinculativo exige confirmação do prestador. A taxa
de IVA é fictícia e serve apenas para demonstrar o cálculo.

Depois de carregar a variante, pode desligar a rede e descarregar o JSON e o ZIP. Ao reimportar
`personalizacao.json` da variante correspondente, o editor repõe os campos,
os parâmetros e os rótulos. Ao abrir o `index.html` extraído do ZIP, o
estimador calcula localmente. O ZIP inclui as licenças e os avisos do
template, de Blocks e de Zod mesmo com a Recipe desativada.

### Ar Sereno Climatização

A Recipe `hvac-service-estimator` calcula por equipamento (1–20), com área
de 1–500 m² em instalação ou substituição. Os valores iniciais de instalação,
substituição, manutenção e diagnóstico são 375,00, 325,00, 45,00 e 65,00 EUR
por equipamento (`installRate`, `replaceRate`, `maintainRate`, `repairRate`).
A área custa 2,00 EUR/m² (`areaRate`), a instalação sem pré-instalação
acrescenta 105,00 EUR por equipamento (`pipeworkRate`) e o acesso condicionado
acrescenta 95,00 EUR (`accessFee`).

```json
{
  "schemaVersion": 1,
  "template": "ar-sereno",
  "language": "pt-PT",
  "values": {},
  "assets": {},
  "recipe": {
    "id": "hvac-service-estimator",
    "version": 1,
    "enabled": true,
    "fields": { "service": "replace", "units": 2, "area": 20, "access": "limited" },
    "parameters": { "replaceRate": "325.00", "vatRateBp": 2300, "globalDiscountBp": 1250 },
    "labels": {}
  }
}
```

### Beiral Caleiros

A Recipe `gutter-service-estimator` calcula por metro linear (1–300), com
1–8 pisos e 0–30 tubos de queda. Na instalação, aplica 14,00 EUR/m para PVC,
24,00 EUR/m para alumínio ou 34,00 EUR/m para zinco (`pvcRate`,
`aluminiumRate`, `zincRate`). Na limpeza, reparação e drenagem aplica
5,00, 10,00 e 12,00 EUR/m (`cleanRate`, `repairRate`, `drainRate`).
Os suplementos iniciais são 32,00 EUR por tubo (`pipeRate`), 5,00 EUR/m por
limpeza adicional (`cleanupRate`), 20,00 EUR por piso acima do primeiro
(`floorRate`) e 40,00 EUR pela deslocação (`callOutFee`).

```json
{
  "schemaVersion": 1,
  "template": "beiral-caleiros",
  "language": "pt-PT",
  "values": {},
  "assets": {},
  "recipe": {
    "id": "gutter-service-estimator",
    "version": 1,
    "enabled": true,
    "fields": { "service": "install", "material": "aluminium", "length": 10, "pipes": 2 },
    "parameters": { "aluminiumRate": "24.00", "vatRateBp": 2300, "globalDiscountBp": 1250 },
    "labels": {}
  }
}
```

### Integração com Blocks e Decision Studio

O bundle partilhado usa os contratos v1 da release oficial
`@blocks/headless` 1.0.1. As estimativas e a decomposição são ilustrativas.
Um orçamento vinculativo exige avaliação e confirmação pelo prestador.
[Reconstrução do bundle](colecao-construcao-servicos.md#reconstrução-e-integridade)

Para o piloto #415, a identidade do template no JSON é
`template: "traco-remodelacoes"` com `schemaVersion: 1` e `language: "pt-PT"`
ou `"en"`. Para usar o exemplo na variante inglesa, altere `language` para
`"en"`. Os direitos de redistribuição do
Traço continuam a exigir verificação antes de uma publicação no Studio.
[Decision Studio #415](https://github.com/elyvan-platform/decision-studio/pull/24)
