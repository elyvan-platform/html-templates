// Dados e textos do portal. Nenhum facto externo sem fonte: links e licenças de Blocks e Decision Studio
// ficam por confirmar até o responsável os validar (https + verifiedAt + verification "manual").
export const portalVersion = "0.1.0";
export const portalPublish = false;
export const portalPtPath = "/projetos/";
export const integration = { validated: false };

// Origem canónica documentada em docs/deploy-cloudflare.md.
export const htmlTemplatesSite = { href: "https://html-templates.elyvan-platform.workers.dev", verifiedAt: "2026-11-29" };

const unknownLinks = { demo: null, docs: null, source: null, site: null };

export const projects = [
  {
    id: "blocks",
    name: "Blocks",
    status: "unverified",
    verification: "unverified",
    verifiedAt: null,
    license: { verified: false },
    links: { ...unknownLinks },
    summary: { "pt-PT": "Blocos reutilizáveis para compor páginas. Descrição provisória, a confirmar pelo responsável.", en: "Reusable blocks for composing pages. Provisional description, to be confirmed by the owner." },
    role: { "pt-PT": "Composição de páginas a partir de blocos.", en: "Composing pages from blocks." },
    statusNote: { "pt-PT": "Estado ainda não confirmado.", en: "Status not yet confirmed." },
  },
  {
    id: "decision-studio",
    name: "Decision Studio",
    status: "unverified",
    verification: "unverified",
    verifiedAt: null,
    license: { verified: false },
    links: { ...unknownLinks },
    summary: { "pt-PT": "Apoio à tomada de decisão. Descrição provisória, a confirmar pelo responsável.", en: "Decision-making support. Provisional description, to be confirmed by the owner." },
    role: { "pt-PT": "Decidir e estruturar antes de construir.", en: "Deciding and structuring before building." },
    statusNote: { "pt-PT": "Estado ainda não confirmado.", en: "Status not yet confirmed." },
  },
  {
    id: "html-templates",
    name: "HTML Templates",
    status: "available",
    verification: "repo",
    verifiedAt: "2026-11-29",
    license: { verified: true },
    links: {
      demo: { href: "/", verifiedAt: "2026-11-29" },
      docs: { href: "/guia/publicar/", verifiedAt: "2026-11-29" },
      source: null,
      site: htmlTemplatesSite,
    },
    summary: { "pt-PT": "Montra de templates HTML estáticos, descarregáveis e publicáveis.", en: "Showcase of static HTML templates that can be downloaded and published." },
    role: { "pt-PT": "Ponto de partida HTML pronto a publicar.", en: "Ready-to-publish HTML starting point." },
    statusNote: { "pt-PT": "Disponível; estado calculado a partir deste repositório.", en: "Available; status computed from this repository." },
  },
];

export const text = {
  "pt-PT": {
    title: "Elyvan Labs — Projetos",
    description: "Blocks, Decision Studio e HTML Templates: três projetos independentes e complementares, com estado, licenças e ligações verificadas.",
    eyebrow: "Elyvan Labs",
    intro: "Três projetos independentes e complementares. Só mostramos o que está verificado; o resto aparece como «Por confirmar».",
    projectsTitle: "Projetos",
    statusTitle: "Estado do HTML Templates",
    archTitle: "Arquitetura",
    archIntro: "Cada projeto tem o seu artefacto, a sua distribuição e a sua licença.",
    scenarioTitle: "Caso de utilização transversal",
    scenarioLabel: "Cenário ilustrativo — fluxo manual, sem integração validada",
    scenarioSteps: [
      "Pode usar o Decision Studio para decidir a estrutura do site.",
      "Pode compor as secções com o Blocks.",
      "Pode partir de um template HTML descarregado do HTML Templates e adaptá-lo manualmente.",
    ],
    integrationNote: "Os três projetos são independentes; não existe integração técnica validada entre eles.",
    toConfirm: "Por confirmar",
    back: "Voltar à montra",
    statusLabels: { available: "Disponível", "in-development": "Em desenvolvimento", unverified: "Por confirmar" },
    linkLabels: { demo: "Demo", docs: "Documentação", source: "Código-fonte", site: "Site público" },
    licenseLabel: "Licença",
    licenseTbc: "Por confirmar",
    htmlTemplatesLicense: "Definida por template (distribution/manifest.json).",
    artifact: "Artefacto",
    distribution: "Distribuição",
    statusCount: ({ total, en, reuse }) => `${total} templates, ${en} com conteúdo em inglês, ${reuse} com reutilização aprovada.`,
    reuseNone: "Nenhum template tem reutilização aprovada.",
    footer: ({ version, date }) => `Portal v${version} · dados verificados até ${date}`,
    arch: { blocks: "Blocos de composição", "decision-studio": "Ferramenta de decisão", "html-templates": "Templates HTML estáticos (ZIP)" },
    dist: { blocks: "Por confirmar", "decision-studio": "Por confirmar", "html-templates": "Montra estática e ZIP por template" },
  },
  en: {
    title: "Elyvan Labs — Projects",
    description: "Blocks, Decision Studio and HTML Templates: three independent, complementary projects with verified status, licences and links.",
    eyebrow: "Elyvan Labs",
    intro: "Three independent, complementary projects. We only show what is verified; everything else is marked “To be confirmed”.",
    projectsTitle: "Projects",
    statusTitle: "HTML Templates status",
    archTitle: "Architecture",
    archIntro: "Each project has its own artefact, distribution and licence.",
    scenarioTitle: "Cross-project use case",
    scenarioLabel: "Illustrative scenario — manual workflow, no validated integration",
    scenarioSteps: [
      "You can use Decision Studio to decide the structure of the site.",
      "You can compose the sections with Blocks.",
      "You can start from an HTML template downloaded from HTML Templates and adapt it manually.",
    ],
    integrationNote: "The three projects are independent; there is no validated technical integration between them.",
    toConfirm: "To be confirmed",
    back: "Back to the showcase",
    statusLabels: { available: "Available", "in-development": "In development", unverified: "To be confirmed" },
    linkLabels: { demo: "Demo", docs: "Documentation", source: "Source code", site: "Public site" },
    licenseLabel: "Licence",
    licenseTbc: "To be confirmed",
    htmlTemplatesLicense: "Set per template (distribution/manifest.json).",
    artifact: "Artefact",
    distribution: "Distribution",
    statusCount: ({ total, en, reuse }) => `${total} templates, ${en} with English content, ${reuse} with approved reuse.`,
    reuseNone: "No template has approved reuse.",
    footer: ({ version, date }) => `Portal v${version} · data verified up to ${date}`,
    arch: { blocks: "Composition blocks", "decision-studio": "Decision tool", "html-templates": "Static HTML templates (ZIP)" },
    dist: { blocks: "To be confirmed", "decision-studio": "To be confirmed", "html-templates": "Static showcase and per-template ZIP" },
  },
};
