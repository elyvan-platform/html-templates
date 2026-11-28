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
    homeTitle: "Montra de Templates | template.space",
    homeDescription: "Descubra templates para a sua área e explore cada detalhe em mobile, tablet e desktop.",
    templateTitle: "{name} — Template de {area} | template.space",
    heroEyebrow: "Uma nova perspetiva digital",
    heroTitle: "O próximo passo da sua marca começa <span>aqui.</span>",
    heroCopy: "Design com personalidade, para cada ideia. Descubra o seu template e experimente-o em qualquer ecrã.",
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
    homeTitle: "Website Templates Showcase | template.space",
    homeDescription: "Discover website templates for your field and explore every detail on mobile, tablet and desktop.",
    templateTitle: "{name} — {area} website template | template.space",
    heroEyebrow: "A new digital perspective",
    heroTitle: "The next step for your brand starts <span>here.</span>",
    heroCopy: "Design with personality, for every idea. Find your template and try it on any screen.",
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
