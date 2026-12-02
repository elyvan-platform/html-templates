// Publicação do portal. Os destinos e as licenças foram fornecidos na tarefa.
export const portalVersion = "0.2.0";
export const portalPublish = true;
export const portalPtPath = "/projetos/";
export const integration = { validated: false };

// A tentativa de GET em 2026-12-02 terminou com HTTP 403 no proxy, antes de chegar aos Workers.
const publicSite = project => ({
  href: `https://${project}.elyvan-platform.workers.dev/`,
  verification: "task",
  verifiedAt: null,
});
const unknownLinks = { demo: null, docs: null, source: null };

export const projects = [
  {
    id: "blocks",
    name: "Blocks",
    status: "listed",
    verification: "task",
    verifiedAt: null,
    links: { ...unknownLinks, site: publicSite("blocks") },
    summary: { "pt-PT": "Blocos reutilizáveis para compor páginas.", en: "Reusable blocks for composing pages." },
    role: { "pt-PT": "Composição de páginas a partir de blocos.", en: "Composing pages from blocks." },
    statusNote: { "pt-PT": "Site público indicado para o projeto.", en: "Public site listed for the project." },
  },
  {
    id: "decision-studio",
    name: "Decision Studio",
    status: "listed",
    verification: "task",
    verifiedAt: null,
    links: { ...unknownLinks, site: publicSite("decision-studio") },
    summary: { "pt-PT": "Apoio à tomada de decisão.", en: "Decision-making support." },
    role: { "pt-PT": "Decidir e estruturar antes de construir.", en: "Deciding and structuring before building." },
    statusNote: { "pt-PT": "Site público indicado para o projeto.", en: "Public site listed for the project." },
  },
  {
    id: "html-templates",
    name: "HTML Templates",
    status: "available",
    verification: "repo",
    verifiedAt: "2026-11-29",
    links: {
      demo: { href: "/", verifiedAt: "2026-11-29" },
      docs: { href: "/guia/publicar/", verifiedAt: "2026-11-29" },
      source: null,
      site: publicSite("html-templates"),
    },
    summary: { "pt-PT": "Catálogo de templates HTML estáticos para avaliação local.", en: "Catalogue of static HTML templates for local evaluation." },
    role: { "pt-PT": "Ponto de partida para avaliar uma estrutura HTML.", en: "A starting point for evaluating an HTML layout." },
    statusNote: { "pt-PT": "Disponível; estado calculado a partir deste repositório.", en: "Available; status computed from this repository." },
  },
];

export const text = {
  "pt-PT": {
    title: "Elyvan Labs — Projetos",
    description: "Blocks, Decision Studio e HTML Templates: três projetos independentes e complementares, com estado, licenças e ligações.",
    eyebrow: "Elyvan Labs",
    intro: "Três projetos independentes e complementares.",
    projectsTitle: "Projetos",
    statusTitle: "Estado do HTML Templates",
    archTitle: "Arquitetura",
    archIntro: "Cada projeto tem o seu artefacto, a sua distribuição e a sua licença.",
    scenarioTitle: "Caso de utilização transversal",
    scenarioLabel: "Cenário ilustrativo — fluxo manual, sem integração validada",
    scenarioSteps: [
      "Pode usar o Decision Studio para decidir a estrutura do site.",
      "Pode compor as secções com o Blocks.",
      "Pode avaliar localmente um template do HTML Templates. A adaptação para reutilização ou publicação depende de autorização por template.",
    ],
    integrationNote: "Os três projetos são independentes; não existe integração técnica validada entre eles.",
    toConfirm: "Por confirmar",
    back: "Voltar à montra",
    statusLabels: { available: "Disponível", listed: "Site público" },
    linkLabels: { demo: "Demo", docs: "Documentação", source: "Código-fonte", site: "Site público" },
    licenseLabel: "Licença",
    licenses: {
      blocks: "MIT.",
      "decision-studio": "SDK privado (UNLICENSED).",
      "html-templates": "Avaliação local. A reutilização ou publicação depende de autorização por template (distribution/manifest.json).",
    },
    artifact: "Artefacto",
    distribution: "Distribuição",
    statusCount: ({ total, en, reuse }) => `${total} templates, ${en} com conteúdo em inglês, ${reuse} com reutilização aprovada.`,
    footer: version => `Portal v${version}`,
    arch: { blocks: "Blocos de composição", "decision-studio": "Ferramenta de decisão", "html-templates": "Templates HTML estáticos (ZIP)" },
    dist: { blocks: "Site público", "decision-studio": "Site público e SDK privado", "html-templates": "Montra estática e ZIP por template" },
  },
  en: {
    title: "Elyvan Labs — Projects",
    description: "Blocks, Decision Studio and HTML Templates: three independent, complementary projects with status, licences and links.",
    eyebrow: "Elyvan Labs",
    intro: "Three independent, complementary projects.",
    projectsTitle: "Projects",
    statusTitle: "HTML Templates status",
    archTitle: "Architecture",
    archIntro: "Each project has its own artefact, distribution and licence.",
    scenarioTitle: "Cross-project use case",
    scenarioLabel: "Illustrative scenario — manual workflow, no validated integration",
    scenarioSteps: [
      "You can use Decision Studio to decide the structure of the site.",
      "You can compose the sections with Blocks.",
      "You can evaluate an HTML Templates download locally. Adapting it for reuse or publication requires approval for that template.",
    ],
    integrationNote: "The three projects are independent; there is no validated technical integration between them.",
    toConfirm: "To be confirmed",
    back: "Back to the showcase",
    statusLabels: { available: "Available", listed: "Public site" },
    linkLabels: { demo: "Demo", docs: "Documentation", source: "Source code", site: "Public site" },
    licenseLabel: "Licence",
    licenses: {
      blocks: "MIT.",
      "decision-studio": "Private SDK (UNLICENSED).",
      "html-templates": "Local evaluation. Reuse or publication requires approval for each template (distribution/manifest.json).",
    },
    artifact: "Artefact",
    distribution: "Distribution",
    statusCount: ({ total, en, reuse }) => `${total} templates, ${en} with English content, ${reuse} with approved reuse.`,
    footer: version => `Portal v${version}`,
    arch: { blocks: "Composition blocks", "decision-studio": "Decision tool", "html-templates": "Static HTML templates (ZIP)" },
    dist: { blocks: "Public site", "decision-studio": "Public site and private SDK", "html-templates": "Static showcase and per-template ZIP" },
  },
};
