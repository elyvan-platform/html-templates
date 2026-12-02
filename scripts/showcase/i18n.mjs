import { readFileSync } from "node:fs";

export const LANGS = ["pt-PT", "en"];
export const DEFAULT_LANG = "pt-PT";

const descriptionsEn = JSON.parse(readFileSync(new URL("./descriptions.en.json", import.meta.url), "utf8"));

// Maps the Portuguese areas produced by templateArea() to English labels.
export const AREA_LABELS_EN = {
  "Cultura e revistas": "Culture and magazines",
  "Saúde": "Health",
  "Restauração": "Food and drink",
  "Beleza": "Beauty",
  "Comércio": "Retail",
  "Desporto": "Sport",
  "Educação": "Education",
  "Serviços públicos": "Public services",
  "Hotelaria": "Hospitality",
  "Viagens": "Travel",
  "Construção e serviços": "Construction and home services",
  "Arquitetura": "Architecture",
  "Branding e design": "Branding and design",
  "Imobiliário": "Real estate",
  "Design e decoração": "Design and decor",
  "Mobilidade": "Mobility",
  "Automóvel": "Automotive",
  "Finanças": "Finance",
  "Emprego e carreiras": "Jobs and careers",
  "Meteorologia": "Weather",
  "Gestão de projetos": "Project management",
  "Jogos e entretenimento": "Games and entertainment",
  "Tecnologia": "Technology",
  "Outras áreas": "Other areas",
};

// Strings consumed by ui.js; serialised into #ui-strings on each page.
const CLIENT = {
  "pt-PT": {
    count: "{count} de {total} templates",
    favorite: "Favorito",
    favoriteAdd: "Adicionar aos favoritos: {name}",
    favoriteRemove: "Remover dos favoritos: {name}",
    compare: "Comparar",
    compareAria: "Comparar: {name}",
    favoritesCount: "Favoritos ({count})",
    compareCount: "Comparar ({count}/3)",
    area: "Área: {area}",
    label: "Label: {label}",
    labelNone: "Label: —",
    remove: "Remover",
    removeAria: "Remover {name} da comparação",
    comparisonEmpty: "Ainda não há templates para comparar.",
    noFavoritesTitle: "Ainda não tem favoritos",
    noFavoritesCopy: "Marque templates com ♡ para os guardar aqui.",
    noResultsTitle: "Nenhum template encontrado",
    noResultsCopy: "Experimente outra pesquisa ou explore todas as áreas.",
    limit: "Limite de 3 templates. Remova um para adicionar outro.",
    select: "Selecione 2 ou 3 templates para comparar.",
    cleared: "Comparação limpa.",
    previewOf: "Preview de {name}",
  },
  en: {
    count: "{count} of {total} templates",
    favorite: "Favourite",
    favoriteAdd: "Add to favourites: {name}",
    favoriteRemove: "Remove from favourites: {name}",
    compare: "Compare",
    compareAria: "Compare: {name}",
    favoritesCount: "Favourites ({count})",
    compareCount: "Compare ({count}/3)",
    area: "Area: {area}",
    label: "Label: {label}",
    labelNone: "Label: —",
    remove: "Remove",
    removeAria: "Remove {name} from comparison",
    comparisonEmpty: "There are no templates to compare yet.",
    noFavoritesTitle: "No favourites yet",
    noFavoritesCopy: "Mark templates with ♡ to save them here.",
    noResultsTitle: "No templates found",
    noResultsCopy: "Try another search or explore all areas.",
    limit: "Limit of 3 templates. Remove one to add another.",
    select: "Select 2 or 3 templates to compare.",
    cleared: "Comparison cleared.",
    previewOf: "Preview of {name}",
  },
};

const UI = {
  "pt-PT": {
    htmlLang: "pt-PT", locale: "pt_PT", sortLocale: "pt",
    skip: "Saltar para o conteúdo",
    brandAria: "template.space — Montra de templates — início",
    appearance: "Aparência", system: "Sistema", light: "Claro", dark: "Escuro",
    langSwitchLabel: "Português", langSwitchName: "Mudar para português",
    footerLeft: "template.space / Uma ideia. Infinitas possibilidades.",
    footerRight: "Explore. Experimente. Imagine.",
    metricsNotice: "Medimos visitas e ações em contadores agregados, sem cookies nem identificadores de visitantes. Respeitamos o sinal Do Not Track / GPC.",
    metricsOptOut: "Desativar medição neste browser",
    feedbackQuestion: "Como avalia ou utiliza este template?", feedbackUseful: "Útil", feedbackNotUseful: "Pouco útil", feedbackUsing: "Estou a usar",
    feedbackBlocked: "O feedback está indisponível com a medição desativada.",
    feedbackThanks: "Obrigado pelo feedback.",
    homeTitle: "Templates HTML com preview e download ZIP | template.space",
    homeDescription: "Explore templates HTML em mobile, tablet e desktop, personalize os compatíveis no browser e descarregue o ZIP sem criar conta.",
    templateTitle: "{name} — Template de {area} | template.space",
    heroEyebrow: "Templates HTML para experimentar",
    heroTitle: "Escolha, experimente e descarregue o seu template HTML <span>sem criar conta.</span>",
    heroCopy: "Veja cada template em mobile, tablet e desktop, personalize os compatíveis e leve o ZIP para avaliar localmente.",
    heroPoint1: "Preview em mobile, tablet e desktop",
    heroPoint2: "Personalização no browser em {count} templates",
    heroPoint3: "Download do ZIP sem conta",
    ctaExplore: "Explorar os {count} templates", ctaCustomize: "Ver templates personalizáveis",
    licenseHero: "Os ZIP destinam-se a avaliação local. A licença de cada template está indicada na respetiva página.",
    licenseHeroReuse: "{count} templates com licença MIT confirmada para reutilização do código.",
    customizableBadge: "Personalizável", customizeLink: "Personalizar", customizeLinkNote: "",
    reuseBadge: "Reutilização MIT", reuseNote: "Reutilização do código permitida pela licença MIT confirmada.",
    filterCustomizable: "Só personalizáveis", customizableKeywords: "personalizável personalizar",
    collection: "Coleção / {count} templates",
    ready: "Prontos para explorar",
    catalogueLabel: "Coleção de templates",
    favorites: "Favoritos", compareCount: "Comparar (0/3)", clearComparison: "Limpar comparação",
    selectStatus: "Selecione 2 ou 3 templates para comparar.",
    comparisonTitle: "Comparação de templates",
    comparisonCopy: "Remova um template e regresse ao catálogo para o substituir. Pode comparar até 3.",
    backCatalogue: "Regressar ao catálogo",
    searchPlaceholder: "Pesquisar templates…", searchLabel: "Pesquisar templates",
    sortBy: "Ordenar por", sortAz: "Nome (A–Z)", sortZa: "Nome (Z–A)",
    filterArea: "Filtrar por área", allAreas: "Todas as áreas",
    featured: "Em destaque", allTemplates: "Todos os templates",
    noResultsTitle: "Nenhum template encontrado",
    noResultsCopy: "Experimente outra pesquisa ou explore todas as áreas.",
    resetFilters: "Limpar filtros",
    explore: "Explorar template ↗", openSite: "Abrir site ↗", downloadZip: "Descarregar ZIP",
    favoriteBtn: "♡ Favorito", compareBtn: "Comparar", previewBtn: "Preview →", previewAria: "Preview → {name}",
    defaultCopy: "Explore este template e descubra uma nova possibilidade para o seu projeto.",
    thumbAlt: "Pré-visualização da página inicial de {name}",
    previewDevice: "Dispositivo de preview", simulation: "Simulação do template", iframeTitle: "Preview de {name}",
    preview: "Preview", close: "Fechar ×", closeAria: "Fechar × preview",
    backToShowcase: "← Voltar à montra", viewerNav: "Navegação entre templates",
    prev: "← Anterior", next: "Seguinte →",
    license: "Licença: {label} — ver LICENSE.txt no ZIP.",
    explorePrompt: "Explore em diferentes ecrãs",
    guideLink: "Como publicar",
    projectsLink: "Projetos",
    contentNote: "",
    notFound: "Página não encontrada.", backHome: "Voltar à montra",
    ogDescriptionSuffix: "",
  },
  en: {
    htmlLang: "en", locale: "en_GB", sortLocale: "en",
    skip: "Skip to content",
    brandAria: "template.space — Template showcase — home",
    appearance: "Appearance", system: "System", light: "Light", dark: "Dark",
    langSwitchLabel: "English", langSwitchName: "Switch to English",
    footerLeft: "template.space / One idea. Endless possibilities.",
    footerRight: "Explore. Try. Imagine.",
    metricsNotice: "We count visits and actions in aggregate, without cookies or visitor identifiers. We respect the Do Not Track / GPC signal.",
    metricsOptOut: "Turn off measurement in this browser",
    feedbackQuestion: "How do you rate or use this template?", feedbackUseful: "Useful", feedbackNotUseful: "Not very useful", feedbackUsing: "I'm using it",
    feedbackBlocked: "Feedback is unavailable while measurement is off.",
    feedbackThanks: "Thanks for your feedback.",
    homeTitle: "HTML templates with preview and ZIP download | template.space",
    homeDescription: "Explore HTML templates on mobile, tablet and desktop, customise compatible ones in the browser and download the ZIP with no account.",
    templateTitle: "{name} — {area} website template | template.space",
    heroEyebrow: "HTML templates to try",
    heroTitle: "Pick, try and download your HTML template <span>with no account.</span>",
    heroCopy: "See each template on mobile, tablet and desktop, customise compatible ones and take the ZIP to evaluate locally.",
    heroPoint1: "Preview on mobile, tablet and desktop",
    heroPoint2: "In-browser customisation for {count} templates",
    heroPoint3: "ZIP download with no account",
    ctaExplore: "Explore all {count} templates", ctaCustomize: "See customisable templates",
    licenseHero: "ZIP files are for local evaluation. Each template's licence is shown on its own page.",
    licenseHeroReuse: "{count} templates with a confirmed MIT licence for code reuse.",
    customizableBadge: "Customisable", customizeLink: "Customise", customizeLinkNote: "(editor in Portuguese)", customizeEnglishNote: "(English content · editor in Portuguese)",
    reuseBadge: "MIT reuse", reuseNote: "Code reuse allowed under the confirmed MIT licence.",
    filterCustomizable: "Customisable only", customizableKeywords: "customisable customizable customise",
    collection: "Collection / {count} templates",
    ready: "Ready to explore",
    catalogueLabel: "Template collection",
    favorites: "Favourites", compareCount: "Compare (0/3)", clearComparison: "Clear comparison",
    selectStatus: "Select 2 or 3 templates to compare.",
    comparisonTitle: "Template comparison",
    comparisonCopy: "Remove a template and go back to the catalogue to replace it. You can compare up to 3.",
    backCatalogue: "Back to catalogue",
    searchPlaceholder: "Search templates…", searchLabel: "Search templates",
    sortBy: "Sort by", sortAz: "Name (A–Z)", sortZa: "Name (Z–A)",
    filterArea: "Filter by area", allAreas: "All areas",
    featured: "Featured", allTemplates: "All templates",
    noResultsTitle: "No templates found",
    noResultsCopy: "Try another search or explore all areas.",
    resetFilters: "Clear filters",
    explore: "Explore template ↗", openSite: "Open site ↗", downloadZip: "Download ZIP",
    favoriteBtn: "♡ Favourite", compareBtn: "Compare", previewBtn: "Preview →", previewAria: "Preview → {name}",
    defaultCopy: "Explore this template and discover a new possibility for your project.",
    thumbAlt: "Preview of the home page of {name}",
    previewDevice: "Preview device", simulation: "Template simulation", iframeTitle: "Preview of {name}",
    preview: "Preview", close: "Close ×", closeAria: "Close × preview",
    backToShowcase: "← Back to showcase", viewerNav: "Navigation between templates",
    prev: "← Previous", next: "Next →",
    license: "Licence: {label} — see LICENSE.txt in the ZIP.",
    explorePrompt: "Explore on different screens",
    guideLink: "How to publish",
    projectsLink: "Projects",
    contentNote: "Template content is in European Portuguese.",
    notFound: "Page not found.", backHome: "Back to showcase",
    ogDescriptionSuffix: "",
  },
};

export function normalizeLang(lang) {
  return lang === "en" ? "en" : DEFAULT_LANG;
}

export function t(lang, key, vars = {}) {
  const value = UI[normalizeLang(lang)][key];
  if (value === undefined) throw new Error(`Missing i18n key: ${key}`);
  return value.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ""));
}

export function clientStrings(lang) {
  return CLIENT[normalizeLang(lang)];
}

export function areaLabel(areaPt, lang) {
  return normalizeLang(lang) === "en" ? AREA_LABELS_EN[areaPt] || areaPt : areaPt;
}

export function hasEnglishDescription(slug) {
  return typeof descriptionsEn[slug] === "string" && descriptionsEn[slug].trim() !== "";
}

// Returns { text, fallback }: fallback is true when the Portuguese text is used on an English page.
export function templateDescription(template, lang) {
  if (normalizeLang(lang) === "en") {
    if (hasEnglishDescription(template.slug)) return { text: descriptionsEn[template.slug], fallback: false };
    return { text: template.description || "", fallback: Boolean(template.description) };
  }
  return { text: template.description || "", fallback: false };
}

// Path of the same page in `lang`, for a Portuguese path such as "/" or "/templates/x".
export function localPath(lang, ptPath) {
  if (normalizeLang(lang) !== "en") return ptPath;
  return ptPath === "/" ? "/en/" : `/en${ptPath}`;
}
