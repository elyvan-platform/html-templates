// Dados versionados do guia de publicação. Os factos externos (limites, fontes, datas) vivem só aqui.
// Ao reverificar, atualizar `verifiedAt`/`verification`, subir `guideVersion` e registar em docs/guia-publicacao.md.
export const guideVersion = "1.0.0";
export const compatibilityDate = "2026-11-01"; // igual a wrangler.jsonc
export const exampleSlug = "estrato-startup";
export const projectNamePattern = "^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$";

// verification: "official-docs" (fonte aberta e lida na data) | "general-knowledge" (confirmar na fonte oficial).
export const hosts = {
  workers: {
    recommended: true,
    name: "Cloudflare Workers",
    limits: {
      "pt-PT": ["Plano Free: 20 000 ficheiros por versão e 25 MiB por ficheiro.", "Pedidos a assets estáticos não são faturados."],
      en: ["Free plan: 20,000 files per version and 25 MiB per file.", "Requests for static assets are not billed."],
    },
    sources: ["https://developers.cloudflare.com/workers/static-assets/", "https://developers.cloudflare.com/workers/platform/limits/"],
    verifiedAt: "2026-11-29", verification: "general-knowledge",
  },
  pages: {
    name: "Cloudflare Pages (Direct Upload)",
    limits: {
      "pt-PT": ["Até 20 000 ficheiros por site e 25 MiB por ficheiro.", "Um projeto criado por Direct Upload não passa depois a usar integração Git. Confirme os restantes limites na fonte."],
      en: ["Up to 20,000 files per site and 25 MiB per file.", "A Direct Upload project cannot later switch to Git integration. Check the remaining limits at the source."],
    },
    sources: ["https://developers.cloudflare.com/pages/platform/limits/", "https://developers.cloudflare.com/pages/get-started/direct-upload/"],
    verifiedAt: "2026-11-29", verification: "general-knowledge",
  },
  github: {
    name: "GitHub Pages",
    limits: {
      "pt-PT": ["Site publicado até 1 GB; largura de banda de cerca de 100 GB por mês (limite recomendado).", "Não se destina a transações comerciais nem a negócios online."],
      en: ["Published site up to 1 GB; bandwidth of about 100 GB per month (soft limit).", "Not intended for commercial transactions or running an online business."],
    },
    sources: ["https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits"],
    verifiedAt: "2026-11-29", verification: "general-knowledge",
  },
  netlify: {
    name: "Netlify (Drop)",
    limits: {
      "pt-PT": ["O plano gratuito funciona com créditos mensais; os valores mudam, por isso consulte a página de preços antes de publicar."],
      en: ["The free plan works with monthly credits; the values change, so check the pricing page before publishing."],
    },
    sources: ["https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/"],
    verifiedAt: "2026-11-29", verification: "general-knowledge",
  },
  vercel: {
    name: "Vercel Hobby",
    limits: {
      "pt-PT": ["O plano Hobby é só para uso pessoal e não comercial.", "Os limites de utilização mudam: consulte a página de limites."],
      en: ["The Hobby plan is for personal, non-commercial use only.", "Usage limits change: check the limits page."],
    },
    sources: ["https://vercel.com/docs/plans/hobby", "https://vercel.com/docs/limits"],
    verifiedAt: "2026-11-29", verification: "general-knowledge",
  },
};

const formSources = ["https://docs.netlify.com/manage/forms/setup/", "https://formspree.io/plans"];

// Tokens {slug}, {project}, {zip}, {date} viram <span data-slot>; {url} é o URL resultante (também slot).
const pt = {
  htmlTitle: "Como publicar o ZIP gratuitamente | template.space",
  title: "Guia: publicar o ZIP de um template gratuitamente",
  description: "Guia interativo para descarregar, personalizar e publicar o ZIP estático no Cloudflare e em alternativas gratuitas, com limites, caminhos e formulários de demonstração.",
  intro: "Escolha um template e um destino: os comandos e ligações abaixo atualizam-se. Esta página não publica nada nem pede acesso à sua conta.",
  noJs: "Sem JavaScript, o guia mostra o exemplo estrato-startup e todos os destinos.",
  controls: "Escolhas", template: "Template", zipLang: "Idioma do ZIP", zipLangPt: "Português (Portugal)", zipLangEn: "English",
  host: "Destino", project: "Nome do projeto", projectHelp: "Minúsculas, números e hífenes (máx. 63). Por omissão, o nome do template.",
  projectError: "Nome inválido: use minúsculas, números e hífenes, sem começar nem acabar com hífen.",
  result: "Resumo",
  licenseTitle: "Antes de começar: licença",
  licenseLabel: "Licença do template escolhido",
  licenseWarn: "O LICENSE.txt deste ZIP só permite avaliação local, sem redistribuição nem uso comercial. Publicar o site exige autorização do titular (ver docs/distribuicao.md). Este guia descreve os passos técnicos e não é uma autorização.",
  licenseReuse: "Este template tem reutilização de código confirmada pela licença indicada; confirme as condições no LICENSE.txt.",
  assets: "Substitua as fotografias do Unsplash e os dados de demonstração antes de publicar (ver THIRD-PARTY.md).",
  costs: "Custos: todos os passos usam planos gratuitos. Não ative planos pagos nem complementos. Para a via por linha de comandos precisa de Node 20 ou superior; as restantes só precisam de um browser.",
  sDownload: "1. Descarregar", dl: "Descarregue o ZIP do template:", dlLink: "Descarregar ZIP", dlExtract: "Extraia o ZIP. Obtém uma pasta com o nome do template, com index.html, README.md, LICENSE.txt e THIRD-PARTY.md.",
  customizeLead: "Este template pode ser editado no browser:", customizeLink: "Abrir o personalizador", customizeHow: "No editor, use «Descarregar ZIP personalizado» e extraia esse ZIP em vez do original.",
  sCustomize: "2. Personalizar",
  customizeList: [
    "Edite à mão (ou no personalizador) os textos, contactos, <title> e a meta description.",
    "Substitua as fotografias remotas pelas suas, com direitos de utilização.",
    "Teste localmente: dentro da pasta, execute python3 -m http.server e abra http://localhost:8000.",
  ],
  sPaths: "3. Caminhos (paths)",
  pathsList: [
    "Publique o conteúdo da pasta {slug}: o index.html tem de ficar na raiz do upload. Se carregar a pasta-mãe, o site fica em /{slug}/.",
    "Os caminhos dos templates são relativos, por isso funcionam na raiz e num subcaminho, como https://<utilizador>.github.io/<repositório>/.",
    "Nos templates com várias páginas (por exemplo atlantico-fc e aurea-stay) as ligações .html continuam a funcionar. O Cloudflare pode redirecionar para o URL sem .html (html_handling, por omissão auto-trailing-slash).",
    "README.md, LICENSE.txt e THIRD-PARTY.md ficam públicos se forem carregados. Decida se os remove do upload.",
    "Os ZIPs não incluem 404.html. No Cloudflare Pages, sem 404.html na raiz, os pedidos desconhecidos recebem o index.html com estado 200 (comportamento de aplicação de uma página). Crie um 404.html simples se quiser um erro verdadeiro. Confirme este comportamento na fonte oficial.",
  ],
  sPublish: "4. Publicar, por destino", recommended: "recomendado", limitsTitle: "Limites", sourcesTitle: "Fontes oficiais", verifiedOn: "Verificado em {date} ({kind}).",
  kindOfficial: "documentação oficial lida nessa data", kindGeneral: "conhecimento geral — confirmar na fonte oficial", resultUrl: "URL resultante",
  steps: {
    workers: [
      "Abra um terminal fora da pasta do template e execute {cmdLogin}. A autenticação é feita por OAuth no seu browser; não cola nenhum token.",
      "Publique com {cmdDeploy}.",
      "O resultado é https://{project}.<subdomínio>.workers.dev.",
      "Pelo painel: a opção de carregar ficheiros diretamente nos Workers não está confirmada nas fontes; use o Cloudflare Pages (Direct Upload) abaixo.",
    ],
    pages: [
      "No painel da Cloudflare, abra Workers & Pages → Create → Pages → Upload assets e arraste a pasta {slug} (ou o ZIP).",
      "Em alternativa, pela linha de comandos: {cmdLogin} e depois {cmdPages}.",
      "O resultado é https://{project}.pages.dev.",
    ],
    github: [
      "Crie um repositório público no GitHub com o nome {project}.",
      "Use «Add file → Upload files» e arraste o conteúdo da pasta {slug}, com index.html na raiz. Confirme (commit).",
      "Em Settings → Pages, escolha «Deploy from a branch», branch main e pasta / (root).",
      "O resultado é https://<utilizador>.github.io/{project}/. A publicação pode demorar alguns minutos.",
    ],
    netlify: [
      "Abra app.netlify.com/drop.",
      "Arraste a pasta {slug} (não o ZIP) para a área indicada.",
      "O resultado é um URL com o formato https://<nome-gerado>.netlify.app, que pode alterar nas definições do site.",
    ],
    vercel: [
      "Só para uso pessoal e não comercial. Em vercel.com, use «Add New → Project» e carregue a pasta, ou execute npx vercel na pasta {slug}.",
      "Escolha «Other» como framework, sem comando de build, e a raiz da pasta como diretório de saída.",
      "O resultado é https://{project}.vercel.app (ou um nome livre semelhante).",
    ],
  },
  sForms: "5. Formulários de demonstração",
  formsList: [
    "Em nenhum alojamento estático estes formulários enviam dados: são demonstrações, sem action, e o JavaScript chama preventDefault.",
    "Exemplo real, no estrato-startup: o formulário #contact-form tem o botão de envio disabled, uma caixa de consentimento «simulação local» obrigatória e um handler em assets/main.js que impede o envio. Tem de remover ou adaptar os três.",
  ],
  formsOptions: "Opções",
  formsOptList: [
    "(a) Substituir o formulário por ligações mailto: e tel:, sem serviço externo.",
    "(b) Usar um serviço de formulários: Netlify Forms (só se o site estiver no Netlify) ou um serviço externo como o Formspree. Em qualquer caso: method=\"post\", o action do serviço, name em todos os campos, remover o handler de demonstração e acrescentar um aviso de privacidade (RGPD). Consulte os limites gratuitos na fonte; não prometemos entrega nem quotas.",
    "(c) Cloudflare Workers ou Pages Functions: exige código próprio e fica fora deste guia.",
  ],
  sVerify: "6. Verificar e manter",
  checklistTitle: "Lista de verificação (não é guardada)",
  checklist: [
    "Abri o URL publicado e naveguei por todas as páginas.",
    "Testei uma página inexistente (404).",
    "As imagens e os tipos de letra remotos carregam.",
    "Já não há textos de «demonstração», ou o formulário está ligado.",
    "Tenho autorização de licença para publicar este template.",
  ],
  maintain: "Para atualizar, volte a publicar a pasta com o mesmo nome de projeto. Para apagar, elimine o projeto no painel do alojamento (ou o repositório, no GitHub Pages).",
  footer: "Guia v{version} · verificado em {date}",
  sourceFor: "Fonte",
};

const en = {
  htmlTitle: "How to publish the ZIP for free | template.space",
  title: "Guide: publish a template ZIP for free",
  description: "Interactive guide to download, customise and publish the static ZIP on Cloudflare and free alternatives, with limits, paths and demo forms.",
  intro: "Pick a template and a destination: the commands and links below update. This page does not publish anything or ask for access to your account.",
  noJs: "Without JavaScript the guide shows the estrato-startup example and every destination.",
  controls: "Choices", template: "Template", zipLang: "ZIP language", zipLangPt: "Português (Portugal)", zipLangEn: "English",
  host: "Destination", project: "Project name", projectHelp: "Lowercase letters, digits and hyphens (max 63). Defaults to the template name.",
  projectError: "Invalid name: use lowercase letters, digits and hyphens, not starting or ending with a hyphen.",
  result: "Summary",
  licenseTitle: "Before you start: licence",
  licenseLabel: "Licence of the selected template",
  licenseWarn: "The LICENSE.txt in this ZIP only allows local evaluation, with no redistribution or commercial use. Publishing the site requires permission from the rights holder (see docs/distribuicao.md). This guide describes the technical steps and is not an authorisation.",
  licenseReuse: "This template has code reuse confirmed by the licence shown; check the terms in LICENSE.txt.",
  assets: "Replace the Unsplash photos and the demo data before publishing (see THIRD-PARTY.md).",
  costs: "Costs: every step uses free plans. Do not enable paid plans or add-ons. The command-line route needs Node 20 or later; the others only need a browser.",
  sDownload: "1. Download", dl: "Download the template ZIP:", dlLink: "Download ZIP", dlExtract: "Extract the ZIP. You get a folder named after the template, with index.html, README.md, LICENSE.txt and THIRD-PARTY.md.",
  customizeLead: "This template can be edited in the browser:", customizeLink: "Open the customiser", customizeHow: "In the editor (in Portuguese), use the button that downloads the customised ZIP and extract that ZIP instead of the original.",
  sCustomize: "2. Customise",
  customizeList: [
    "Edit by hand (or in the customiser) the texts, contact details, <title> and meta description.",
    "Replace the remote photographs with your own, which you have the right to use.",
    "Test locally: inside the folder run python3 -m http.server and open http://localhost:8000.",
  ],
  sPaths: "3. Paths",
  pathsList: [
    "Publish the contents of the {slug} folder: index.html must sit at the root of the upload. If you upload the parent folder, the site ends up at /{slug}/.",
    "The templates use relative paths, so they work at the root and under a subpath, such as https://<user>.github.io/<repository>/.",
    "On multi-page templates (for example atlantico-fc and aurea-stay) .html links keep working. Cloudflare may redirect to the URL without .html (html_handling, default auto-trailing-slash).",
    "README.md, LICENSE.txt and THIRD-PARTY.md become public if uploaded. Decide whether to leave them out.",
    "The ZIPs have no 404.html. On Cloudflare Pages, with no top-level 404.html, unknown requests get index.html with status 200 (single-page-app behaviour). Create a simple 404.html if you want a real error. Confirm this behaviour at the official source.",
  ],
  sPublish: "4. Publish, by destination", recommended: "recommended", limitsTitle: "Limits", sourcesTitle: "Official sources", verifiedOn: "Verified on {date} ({kind}).",
  kindOfficial: "official documentation read on that date", kindGeneral: "general knowledge — confirm at the official source", resultUrl: "Resulting URL",
  steps: {
    workers: [
      "Open a terminal outside the template folder and run {cmdLogin}. Authentication happens through OAuth in your own browser; you do not paste any token.",
      "Publish with {cmdDeploy}.",
      "The result is https://{project}.<subdomain>.workers.dev.",
      "Dashboard route: uploading files directly to Workers is not confirmed in the sources; use Cloudflare Pages (Direct Upload) below.",
    ],
    pages: [
      "In the Cloudflare dashboard open Workers & Pages → Create → Pages → Upload assets and drag the {slug} folder (or the ZIP).",
      "Alternatively, on the command line: {cmdLogin} and then {cmdPages}.",
      "The result is https://{project}.pages.dev.",
    ],
    github: [
      "Create a public GitHub repository named {project}.",
      "Use “Add file → Upload files” and drag the contents of the {slug} folder, with index.html at the root. Commit.",
      "In Settings → Pages choose “Deploy from a branch”, branch main and folder / (root).",
      "The result is https://<user>.github.io/{project}/. Publishing may take a few minutes.",
    ],
    netlify: [
      "Open app.netlify.com/drop.",
      "Drag the {slug} folder (not the ZIP) onto the drop area.",
      "The result is a URL like https://<generated-name>.netlify.app, which you can change in the site settings.",
    ],
    vercel: [
      "Personal, non-commercial use only. At vercel.com use “Add New → Project” and upload the folder, or run npx vercel inside the {slug} folder.",
      "Choose “Other” as the framework, no build command, and the folder root as the output directory.",
      "The result is https://{project}.vercel.app (or a similar free name).",
    ],
  },
  sForms: "5. Demo forms",
  formsList: [
    "On no static host do these forms send data: they are demos, with no action, and the JavaScript calls preventDefault.",
    "Real example, in estrato-startup: the #contact-form form has a disabled submit button, a required “local simulation” consent checkbox and a handler in assets/main.js that blocks submission. You must remove or adapt all three.",
  ],
  formsOptions: "Options",
  formsOptList: [
    "(a) Replace the form with mailto: and tel: links, with no external service.",
    "(b) Use a form service: Netlify Forms (only if the site is on Netlify) or an external service such as Formspree. In either case: method=\"post\", the service's action, a name on every field, remove the demo handler and add a privacy notice (GDPR). Check the free limits at the source; we promise neither delivery nor quotas.",
    "(c) Cloudflare Workers or Pages Functions: needs your own code and is outside this guide.",
  ],
  sVerify: "6. Verify and maintain",
  checklistTitle: "Checklist (not saved)",
  checklist: [
    "I opened the published URL and browsed every page.",
    "I tested a page that does not exist (404).",
    "Remote images and fonts load.",
    "No “demo” text is left, or the form is wired up.",
    "I have licence permission to publish this template.",
  ],
  maintain: "To update, publish the folder again with the same project name. To delete, remove the project in the host's dashboard (or the repository, on GitHub Pages).",
  footer: "Guide v{version} · verified on {date}",
  sourceFor: "Source",
};

export const text = { "pt-PT": pt, en };
export const formSourceList = formSources;
