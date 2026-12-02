# QA de acessibilidade e ligações

Executar com Node >=20:

```sh
npm ci
npm test
# Apenas a suite de browser:
npm run test:qa
```

O `pretest` instala o Chromium headless do Playwright se faltar (download gratuito na primeira execução; pode ser preparado em cache). Em Linux sem bibliotecas de sistema, executar previamente `npx playwright install --with-deps chromium`. O workflow existente já instala o browser e as dependências antes de `npm test`. Não há testes de browser opcionais nesta suite: falta do browser ou erros provocam exit code diferente de zero. O relatório TAP identifica rota, regra axe e seletores.

## Cobertura e extensão

A versão axe 4.11 está fixada para manter compatibilidade com Node 20 e resultados reproduzíveis; a regra experimental `label-content-name-mismatch` é ativada explicitamente. A montra é auditada com Playwright + axe-core em claro, escuro, sistema e viewport móvel. O viewer e o diálogo também são auditados, excluindo o conteúdo do iframe: os templates são avaliados separadamente. Todas as violações critical/serious bloqueiam a montra; verificações de landmarks, hierarquia de headings, nomes de links/botões, labels, alt e contraste também bloqueiam independentemente da severidade. Não há exceções axe na montra.

Os fluxos usam eventos reais de teclado para pesquisa, filtro desktop/móvel, abertura, dispositivos, Escape, botão de fechar e recuperação de foco. Seletores assentam em funções e atributos estáveis; os testes não dependem de títulos ou quantidades fixas de cartões.

`test/qa/routes.mjs` seleciona restauração (Café Aurora), portfólio (Architecture Studio) e aplicação/dashboard (Admin Dashboard). Acrescentar rotas a esta lista estende os testes de axe, links e viewers. Novas rotas começam sem exceções. A lista de links da montra inclui todos os destinos do catálogo e thumbnails disponíveis; não se percorrem recursivamente todos os HTML de todos os templates. As páginas selecionadas verificam href, data-href, src, poster, todos os candidatos srcset, estilos inline e URLs/imports CSS recursivos. Os destinos locais são obtidos por HTTP; fragmentos são validados em IDs ou âncoras nomeadas do HTML de destino. Há uma fixture negativa que confirma falha para paths, anchors e assets em CSS importado inexistentes.

## Exceções existentes nos templates

O âmbito desta alteração é a montra e o tooling. `test/qa/template-baseline.json` regista sete ocorrências serious preexistentes nos templates, por rota, regra, severidade e seletor exato. Nenhuma regra inteira é desativada; qualquer ocorrência adicional bloqueia. As ocorrências continuam visíveis como diagnóstico da suite:

- Café Aurora: cinco contrastes em texto secundário e títulos com ênfase.
- Architecture Studio: nome acessível do link da marca não inclui integralmente o texto visível.
- Admin Dashboard: contraste do texto do log.

Esta baseline é dívida a corrigir no trabalho específico dos templates, não uma declaração de aprovação de acessibilidade. Ao corrigir uma ocorrência, remover a entrada correspondente. Não regenerar a baseline para aceitar uma regressão. Novas exceções exigem justificação técnica documentada e revisão dos seletores e da severidade.

## Política de ligações

Apenas o mesmo origin local é bloqueante. Não se consultam serviços externos na suite e os seus pedidos de browser são bloqueados para tornar os resultados determinísticos. URLs HTTP(S) externos, `mailto:` e `tel:` exemplificativos não são chamados nem tratados como 404; precisam de revisão humana antes de publicação. Uma indisponibilidade externa isolada não bloqueia sem confirmação do responsável. Verificar manualmente destino, domínio, endereço e número real pretendidos. Fragmentos vazios (`#`) são ações demonstrativas permitidas; fragmentos não vazios têm de existir. Diretivas de fragmento de texto (`#:~:text=`) ficam para verificação manual.

## Limites e verificações manuais

Testes automáticos não demonstram conformidade WCAG total. Rever com leitor de ecrã (NVDA/VoiceOver), ordem e visibilidade de foco, navegação completa e ausência de armadilhas no iframe, qualidade dos textos alternativos/nomes, mensagens e erros de formulários, zoom/reflow a 200–400%, contraste de estados/imagens/gradientes que axe não resolve, movimento reduzido e todos os estados interativos dos templates. Validar temas do sistema nos dois modos e conteúdo após fontes/serviços externos reais carregarem. As páginas e estados fora da lista representativa permanecem por auditar.

O catálogo e o viewer incluem o link `/downloads/<slug>.zip`; o QA de links pede-o ao servidor Node.

## Decision Studio × Blocks × Traço

O teste `test/decision-studio-traco-e2e.test.mjs` começa na importação de uma
configuração v1. Usa o editor servido em loopback, o motor Blocks incluído
no Traço, o download do editor e um novo Chromium offline a abrir o ZIP
extraído por `file://`. Trabalha em diretórios temporários. O gate local
executa os vetores abaixo em PT e EN.

| Vetor | Área | Líquido EUR | IVA EUR | Total EUR |
| --- | ---: | ---: | ---: | ---: |
| Demo, 4 × 5 m, standard | 20.00 | 250.00 | 50.00 | 300.00 |
| Manual, 6 × 5 m, premium a 20.00, desconto 1250 pb, IVA 2300 pb | 30.00 | 525.00 | 120.75 | 645.75 |
| Manual sem desconto | 30.00 | 600.00 | 138.00 | 738.00 |
| Manual com desconto explícito de 0 pb | 30.00 | 600.00 | 138.00 | 738.00 |
| 1 × 1 m a 0.01, IVA 5000 pb | 1.00 | 0.01 | 0.01 | 0.02 |
| Demo com desconto de 10000 pb | 20.00 | 0.00 | 0.00 | 0.00 |

O TAP regista SHA-256 da importação e do bundle e o total conferido por
superfície. O teste verifica a rejeição de versão de Recipe, idioma
indisponível, IVA e margem inválidos, e a preservação do estado anterior.
PT e EN são idiomas suportados e o importador pode mudar para a variante
do ficheiro. A suite da coleção verifica axe, ordem de foco do menu e o
estimador original. As suites do Customizer e de projetos preservam a
cobertura de Recipe desativada e dos projetos legados.

A inspeção automática cobre caminhos de ficheiros, padrões comuns de
credenciais e textos legais. Reveja os campos livres dos exports e a
proveniência dos artefactos antes de os usar como evidência. Use somente
briefs fictícios. Os ZIPs derivados do Traço ficam em avaliação local.
Consulte [o contrato da Recipe](personalizador.md#integração-com-blocks-e-decision-studio)
e [a proveniência da coleção](colecao-construcao-servicos.md#piloto-traço-remodelações).

### Handoff com exports reais

Quando o Studio disponibilizar a integração Traço com motor oficial,
prepare uma distribuição local autorizada,
conferindo licença, revisão e SHA-256 face à release ou ao comprovativo
de CI. Siga os passos de arranque da revisão entregue e use apenas
extração local. Para cada idioma, descarregue o JSON após aprovar o
brief demo e após corrigir e aprovar o brief manual. O teste espera
os valores das duas primeiras linhas da tabela. Guarde os ficheiros
descarregados sem editar o JSON. No Studio, registe também o resultado
da tentativa de exportar uma decisão comercial pendente, a navegação
por teclado e o total apresentado, quando disponível.

Crie um índice fora do repositório, com caminhos relativos ao próprio
índice. Substitua cada marcador pelo SHA-256 de 64 dígitos hexadecimais
do ficheiro correspondente, obtido com `sha256sum`.

```json
{
  "pt-PT": {
    "demo": { "file": "demo-pt.json", "sha256": "<sha256>" },
    "manual": { "file": "manual-pt.json", "sha256": "<sha256>" }
  },
  "en": {
    "demo": { "file": "demo-en.json", "sha256": "<sha256>" },
    "manual": { "file": "manual-en.json", "sha256": "<sha256>" }
  }
}
```

```sh
npm ci
npm test
npm run verify:blocks-release -- --out /caminho/release.json
BLOCKS_RELEASE_DIR=/caminho/release TRACO_STUDIO_EXPORTS=/caminho/exports.json \
  npm run test:e2e:real
```

O gate local (`npm test`) usa vetores do contrato e **não** é validação
transversal. O modo estrito (`TRACO_REQUIRE_REAL_RELEASE=1`, também
`TRACO_REQUIRE_STUDIO_EXPORTS=1`) exige `BLOCKS_RELEASE_DIR` com os
artefactos descarregados da release pública (hashes conferidos) e um
índice `schemaVersion: 2` com `provenance` (`studioRevision`,
`customizerRevision`, `blocksRevision` de 40 hexadecimais, `capturedAt`,
`studioIssues`), além das entradas `pt-PT`/`en`. Exports iguais à fixture
sintética ou com origem `replay`/`fixture`/`synthetic` são rejeitados, e os
caminhos do índice têm de ficar dentro da sua pasta. Contrato de aprovação
e pendência de #423/#424: BLOQUEADO até existir no repositório.

Dependências cross-board, por ordem: Blocks #412 (release) → Studio
#413/#415 → Customizer #416 → Studio #423/#424 (exports reais) → execução
estrita.

A execução com evidência exige os quatro exports válidos e verifica os
bytes que efetivamente entrega ao importador. A origem dos ficheiros
depende da evidência de captura do Studio. Guarde junto ao índice a
origem da distribuição, a licença, os hashes, as revisões imutáveis,
os passos de reprodução e os resultados observados no Studio. O modo
estrito termina com código diferente de zero se a evidência faltar ou
falhar, e a execução local do gate usa vetores do contrato.

### Estado da verificação em 2026-12-02

| Componente | Resultado | Evidência ou bloqueio |
| --- | --- | --- |
| Blocks no Traço | Passou localmente | Headless API v1, release 1.0.1 (revisão `1217e37c3698f12898790f30752d2d3141e8b70e`). Bundle `assets/blocks-recipes.js` conferido nos três templates com `7619eecb…a06a5`; `node scripts/bundle-blocks-recipes.mjs --check <release>` compara sem gravar. |
| Release pública Blocks 1.0.1 | Bloqueado | `npm run verify:blocks-release` em 2026-12-02: endpoint inacessível, código de saída 2 (proxy CONNECT 403). Ação: liberar `*.elyvan-platform.workers.dev` no proxy ou executar numa máquina com acesso. |
| Decision Studio #423/#424 | Bloqueado | Sem exports reais nem índice v2 neste checkout. Ação: concluir #423/#424 com artefactos reais e fornecer o índice. A execução estrita (`npm run test:e2e:real`) falha com mensagens `BLOQUEADO` até haver release e exports. |
| Distribuição #412 | Integridade confirmada, release bloqueada | PR em rascunho, revisão `1217e37c3698f12898790f30752d2d3141e8b70e`. Os bytes dos cinco ficheiros abaixo coincidem com os checksums do PR. No GitHub Actions, CI e E2E passaram, Registry falhou e o job de deployment foi omitido. [PR Blocks #412](https://github.com/elyvan-platform/blocks/pull/37) · [Registry](https://github.com/elyvan-platform/blocks/actions/runs/46844750200) |
| Integração real #413 | Bloqueado | O merge `78ccb4983979271bf7cc6ff877d7f25fbeaaacad` documenta a indisponibilidade da release naquela execução e mantém a demonstração sintética. A instalação de um motor oficial no Studio e a sua paridade ficaram pendentes. [PR Studio #413](https://github.com/elyvan-platform/decision-studio/pull/22) |
| Application Studio #415 | Bloqueado | O merge `66f186dd15be55777e3f41b37d9bb3816980d504` entrega `/lab/application` com replay de Service Quotation. A ligação ao Traço e a distribuição autorizada com o fluxo real continuam pendentes. A CI do PR falhou em lint. Briefs demo/manual, aprovação, correção, pendências e teclado no percurso Traço do Studio ficam por executar. [PR Studio #415](https://github.com/elyvan-platform/decision-studio/pull/24) · [CI](https://github.com/elyvan-platform/decision-studio/actions/runs/46842682769) |
| Customizer Recipes #416 | Passou localmente | Merge `ef30212cbffbb4558b1bce0fb80bf69e32c5c311`. A CI do PR registou falha em `npm test`. A importação até ao ZIP foi verificada em PT/EN neste checkout, base `796b3c012d98332b677098109444895c7949d20c` com esta suite. [PR Customizer #416](https://github.com/elyvan-platform/html-templates/pull/83) · [CI](https://github.com/elyvan-platform/html-templates/actions/runs/46847577915) |
| Deployments | Bloqueado | A rota pública do Customizer em PT/EN e o manifesto público de Blocks ficaram inacessíveis. O proxy devolveu CONNECT 403 nas consultas de shell. O guia do Studio identifica o Worker e a rota, mas deixa a origem de produção por confirmar. A consulta aos estados dos três commits no GitHub devolveu listas vazias. Faltam os IDs de deploy, a ligação às revisões imutáveis e a verificação funcional das rotas. [Customizer público](https://html-templates.elyvan-platform.workers.dev/personalizar/traco-remodelacoes/) · [Manifesto público previsto](https://blocks.elyvan-platform.workers.dev/downloads/headless/1.0.1/manifest.json) · [Guia de deploy do Studio](https://github.com/elyvan-platform/decision-studio/blob/66f186dd15be55777e3f41b37d9bb3816980d504/docs/deployment.md) |

| Ficheiro de Blocks | SHA-256 medido |
| --- | --- |
| `legacy/blocks-headless-1.0.0.tgz` | `7a3651b5b695a37526b0843ebae12155c7a04cdb74d741e2d500fc25f1e0c75a` |
| `legacy/blocks-headless-source.zip` | `13b174d68e44b3419d1eb97b21cc59659453f8beaffb340ae07f8650753096aa` |
| `1.0.1/blocks-headless-1.0.1.tgz` | `1f8859f86910e20d699f9258c54bef9bdf5edcdcf07e489ef0b8ae0c4181493a` |
| `1.0.1/blocks-headless-1.0.1-source.zip` | `298323b5f3327b00011eba83f026d427e188a1714ffd864917039fc125afe91c` |
| `1.0.1/manifest.json` | `952b20d96d16233d2585984b40e445c57172596101296cc3c06385e434cf1132` |

A composição Construction Estimator no ZIP de fontes 1.0.1 tem SHA-256
`e6dbcdcc5b1f8a8de24f6424b3fe27b9781028c7fbd2eeb95d7b3496d88d3003`,
o digest exigido pelo gerador do bundle. O ZIP legado não inclui esse
JSON. A verificação usou os bytes do PR e os seus checksums.
[Checksums 1.0.1](https://github.com/elyvan-platform/blocks/blob/1217e37c3698f12898790f30752d2d3141e8b70e/packages/blocks/headless/releases/1.0.1/SHA256SUMS) ·
[Checksums legados](https://github.com/elyvan-platform/blocks/blob/1217e37c3698f12898790f30752d2d3141e8b70e/packages/blocks/headless/releases/legacy/SHA256SUMS)

Neste checkout, `npm ci` e `npm test` terminaram com código 0,
com 200 testes aprovados. A invocação estrita sem índice terminou com
código 1 e indicou o bloqueio.

O resultado transversal fica **bloqueado** até haver evidência da
execução do Studio e dos deployments. As referências cross-board são
dependências documentadas.

## Customizer Recipes nos três serviços

Em 2026-12-02, a rota pública da release respondeu HTTP 403. O conector
GitHub forneceu o ZIP oficial de fontes 1.0.1, o manifesto e o ficheiro
`SHA256SUMS` da revisão `1217e37c3698f12898790f30752d2d3141e8b70e`.
O ZIP, o manifesto e a composição Construction Estimator corresponderam
aos hashes registados acima. O bundle comum tem SHA-256
`7619eecbb8cf16d3dcc64ae7991ca5a2dcab39f6071ea61a48734dd7478a06a5`.
Os hashes das composições locais estão em
`distribution/recipes/compositions/SHA256SUMS`.

A suite local cobre os limites dos formulários, as tarifas até ao máximo do
contrato, o desconto antes do IVA, os vetores históricos do Traço e a paridade
PT/EN entre o preview e o ZIP extraído sem rede. Também verifica o histórico
do editor, o roundtrip de configuração e projetos e os créditos de terceiros.
A disponibilidade da rota pública continua por verificar.
