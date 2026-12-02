// Publicação do portal. Os destinos e as licenças foram fornecidos na tarefa.
export const portalVersion = "0.2.0";
export const portalPublish = true;
export const portalPtPath = "/projetos/";
export const integration = { validated: false };

// Origem dos factos: "task" = indicado na tarefa (não verificável neste repositório); "repo" = calculado ou registado aqui.
// Não há verificação HTTP dos destinos externos: o GET em 2026-12-02 terminou com HTTP 403 no proxy, por isso verifiedAt fica null.
const ext = (href, kind, extra = {}) => ({ kind, href, verification: "task", verifiedAt: null, ...extra });
const blocksHost = "https://blocks.elyvan-platform.workers.dev";
const studioHost = "https://decision-studio.elyvan-platform.workers.dev";
const publicSite = project => ext(`https://${project}.elyvan-platform.workers.dev/`, "site");
const both = (pt, en) => ({ "pt-PT": pt, en });

export const projects = [
  {
    id: "blocks",
    name: "Blocks",
    status: "listed",
    verification: "task",
    verifiedAt: null,
    links: { source: null, site: publicSite("blocks") },
    cta: ext(`${blocksHost}/recipes`, "recipes"),
    extra: [ext(`${blocksHost}/downloads/headless/1.0.1/manifest.json`, "manifest"), publicSite("blocks")],
    summary: both("Lógica de negócio reutilizável e componentes React funcionais.", "Reusable business logic and functional React components."),
    facts: [
      { id: "blocks-count", source: "task", text: both("13 blocos.", "13 blocks.") },
      { id: "visual-builders", source: "task", text: both("Construtores visuais.", "Visual builders.") },
      { id: "headless", source: "repo", text: both("@blocks/headless 1.0.1 (MIT).", "@blocks/headless 1.0.1 (MIT).") },
    ],
  },
  {
    id: "decision-studio",
    name: "Decision Studio",
    status: "listed",
    verification: "task",
    verifiedAt: null,
    links: { source: null, site: publicSite("decision-studio") },
    cta: ext(`${studioHost}/lab/hybrid`, "labHybrid"),
    extra: [ext(`${studioHost}/lab/application`, "labApplication"), publicSite("decision-studio")],
    summary: both(
      "Laboratório de investigação para decisões de IA estruturadas e execução determinística.",
      "Research lab for structured AI decisions and deterministic execution.",
    ),
    facts: [
      { id: "lab", source: "task", text: both("Laboratórios híbrido e de aplicação.", "Hybrid and application labs.") },
      { id: "sdk", source: "task", text: both("O SDK é privado e não tem licença pública.", "The SDK is private and has no public licence.") },
    ],
  },
  {
    id: "html-templates",
    name: "HTML Templates",
    status: "available",
    verification: "repo",
    verifiedAt: "2026-11-29",
    links: { source: null, site: publicSite("html-templates") },
    // Páginas do personalizador só existem em português: não levam prefixo de língua.
    cta: { kind: "customize", href: "/personalizar/traco-remodelacoes/", verification: "repo", verifiedAt: null, localize: false, hreflang: "pt-PT" },
    extra: [
      { kind: "showcase", href: "/", verification: "repo", verifiedAt: "2026-11-29" },
      { kind: "guide", href: "/guia/publicar/", verification: "repo", verifiedAt: "2026-11-29" },
      publicSite("html-templates"),
    ],
    summary: both("Sites HTML personalizáveis com funcionalidade configurável.", "Customisable HTML websites with configurable functionality."),
    facts: [
      { id: "counts", source: "repo", computed: true },
      { id: "local", source: "repo", text: both("Avaliação local.", "Local evaluation.") },
    ],
  },
];

export const text = {
  "pt-PT": {
    title: "Elyvan Labs — Projetos",
    description: "Blocks, Decision Studio e HTML Templates: lógica reutilizável, decisões de IA estruturadas e sites HTML personalizáveis.",
    eyebrow: "Elyvan Labs",
    intro: "Três projetos independentes e complementares: lógica de negócio reutilizável, decisões de IA estruturadas e sites HTML personalizáveis.",
    navLabel: "Nesta página",
    heroCta: "Ver os projetos",
    heroCta2: "Abrir a montra",
    primaryLabel: "Ligação principal",
    moreLinks: "Mais ligações",
    verifiedLocally: "Verificado localmente: o template Traço Remodelações inclui @blocks/headless 1.0.1 (MIT) e o fluxo importação → Blocks → pré-visualização → ZIP é testado com vetores locais. A importação de exports reais do Decision Studio ainda não tem teste E2E.",
    projectsTitle: "Projetos",
    statusTitle: "Estado do HTML Templates",
    archTitle: "Arquitetura",
    archIntro: "Cada projeto tem o seu artefacto, a sua distribuição e a sua licença.",
    scenarioTitle: "Caso de utilização transversal",
    scenarioLabel: "Cenário ilustrativo — fluxo manual, sem integração validada",
    scenarioSteps: [
      "Pode usar o Decision Studio para estruturar as decisões sobre o site.",
      "Pode usar a lógica e os componentes do Blocks nas funcionalidades.",
      "Pode avaliar localmente um template do HTML Templates. A adaptação para reutilização ou publicação depende de autorização por template.",
    ],
    integrationNote: "Os três projetos são independentes; não existe integração técnica validada entre eles.",
    toConfirm: "Por confirmar",
    back: "Voltar à montra",
    statusLabels: { available: "Disponível", listed: "Site público" },
    linkLabels: {
      recipes: "Recipes do Blocks", manifest: "Manifesto headless 1.0.1", labHybrid: "Laboratório híbrido", labApplication: "Laboratório de aplicação",
      customize: "Personalizar Traço Remodelações", showcase: "Montra de templates", guide: "Guia de publicação", site: "Site público", source: "Código-fonte",
    },
    licenseLabel: "Licença",
    licenses: {
      blocks: "MIT.",
      "decision-studio": "SDK privado (UNLICENSED).",
      "html-templates": "Avaliação local. A reutilização ou publicação depende de autorização por template (distribution/manifest.json).",
    },
    artifact: "Artefacto",
    distribution: "Distribuição",
    statusCount: ({ total, customizable, en, reuse }) => `${total} templates, ${customizable} personalizáveis, ${en} com conteúdo em inglês, ${reuse} com reutilização aprovada.`,
    countsFact: ({ total, customizable }) => `${total} templates, ${customizable} personalizáveis.`,
    footer: version => `Portal v${version}`,
    arch: { blocks: "Lógica de negócio e componentes React (headless 1.0.1)", "decision-studio": "Laboratório de decisões de IA", "html-templates": "Sites HTML personalizáveis (ZIP)" },
    dist: { blocks: "Site público e manifesto de download", "decision-studio": "Site público e SDK privado", "html-templates": "Montra estática, personalizador e ZIP por template" },
  },
  en: {
    title: "Elyvan Labs — Projects",
    description: "Blocks, Decision Studio and HTML Templates: reusable logic, structured AI decisions and customisable HTML websites.",
    eyebrow: "Elyvan Labs",
    intro: "Three independent, complementary projects: reusable business logic, structured AI decisions and customisable HTML websites.",
    navLabel: "On this page",
    heroCta: "See the projects",
    heroCta2: "Open the showcase",
    primaryLabel: "Main link",
    moreLinks: "More links",
    verifiedLocally: "Verified locally: the Traço Remodelações template includes @blocks/headless 1.0.1 (MIT) and the import → Blocks → preview → ZIP flow is tested with local vectors. Importing real Decision Studio exports has no E2E test yet.",
    projectsTitle: "Projects",
    statusTitle: "HTML Templates status",
    archTitle: "Architecture",
    archIntro: "Each project has its own artefact, distribution and licence.",
    scenarioTitle: "Cross-project use case",
    scenarioLabel: "Illustrative scenario — manual workflow, no validated integration",
    scenarioSteps: [
      "You can use Decision Studio to structure the decisions about the site.",
      "You can use the Blocks logic and components for the functionality.",
      "You can evaluate an HTML Templates download locally. Adapting it for reuse or publication requires approval for that template.",
    ],
    integrationNote: "The three projects are independent; there is no validated technical integration between them.",
    toConfirm: "To be confirmed",
    back: "Back to the showcase",
    statusLabels: { available: "Available", listed: "Public site" },
    linkLabels: {
      recipes: "Blocks recipes", manifest: "Headless 1.0.1 manifest", labHybrid: "Hybrid lab", labApplication: "Application lab",
      customize: "Customise Traço Remodelações (Portuguese page)", showcase: "Template showcase", guide: "Publishing guide", site: "Public site", source: "Source code",
    },
    licenseLabel: "Licence",
    licenses: {
      blocks: "MIT.",
      "decision-studio": "Private SDK (UNLICENSED).",
      "html-templates": "Local evaluation. Reuse or publication requires approval for each template (distribution/manifest.json).",
    },
    artifact: "Artefact",
    distribution: "Distribution",
    statusCount: ({ total, customizable, en, reuse }) => `${total} templates, ${customizable} customisable, ${en} with English content, ${reuse} with approved reuse.`,
    countsFact: ({ total, customizable }) => `${total} templates, ${customizable} customisable.`,
    footer: version => `Portal v${version}`,
    arch: { blocks: "Business logic and React components (headless 1.0.1)", "decision-studio": "AI decision lab", "html-templates": "Customisable HTML websites (ZIP)" },
    dist: { blocks: "Public site and download manifest", "decision-studio": "Public site and private SDK", "html-templates": "Static showcase, customiser and per-template ZIP" },
  },
};
