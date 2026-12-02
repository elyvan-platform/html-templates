const decoder = new TextDecoder();
const scriptValue = value => JSON.stringify(value).replace(/</g, "\\u003c");

function cssUrls(css, base) {
  const absolute = value => !value || value.startsWith("#") ? value : new URL(value, base).href;
  return css
    .replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)/gi,
      (_, double, single, bare) => `url(${JSON.stringify(absolute(double ?? single ?? bare))})`)
    .replace(/(@import\s+)(["'])(.*?)\2/gi,
      (_, keyword, quote, value) => keyword + JSON.stringify(absolute(value)));
}

export function previewDocument(files, originals, page, root, pages, fragment = "", recipeInvalid = false) {
  const pageUrl = new URL(page, root);
  const rootPath = new URL(root).pathname;
  const doc = new DOMParser().parseFromString(decoder.decode(files.get(page)), "text/html");
  const estimator = doc.querySelector("#estimate-form:has(#estimate-config)");
  if (estimator) estimator.dataset.preview = recipeInvalid ? "invalid" : "example";
  const base = doc.createElement("base");
  base.href = pageUrl.href;
  doc.head.prepend(base);

  // External sheets keep their URL and cascade position. Inline only sheets changed by the editor.
  for (const link of doc.querySelectorAll('link[rel~="stylesheet"][href]')) {
    const url = new URL(link.getAttribute("href"), pageUrl);
    if (!url.href.startsWith(root)) continue;
    const file = url.pathname.slice(rootPath.length);
    if (!files.has(file) || files.get(file) === originals.get(file)) continue;
    const style = doc.createElement("style");
    for (const attr of ["media", "title"]) if (link.hasAttribute(attr)) style.setAttribute(attr, link.getAttribute(attr));
    style.textContent = cssUrls(decoder.decode(files.get(file)), url).replace(/<\/style/gi, "<\\/style");
    link.replaceWith(style);
  }

  const navigation = doc.createElement("script");
  navigation.textContent = `
    const previewPages = new Map(${scriptValue(pages.map(file => [new URL(file, root).href, file]))});
    window.addEventListener("click", event => {
      const link = event.target.closest?.("a[href]");
      if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
          link.hasAttribute("target") || link.hasAttribute("download")) return;
      const href = link.getAttribute("href");
      const url = new URL(href, document.baseURI);
      const hash = url.hash;
      url.hash = "";
      const page = previewPages.get(url.href);
      if (href.startsWith("#") || (page === ${scriptValue(page)} && hash)) {
        event.preventDefault();
        if (href === "#") window.scrollTo(0, 0);
        else location.hash = hash;
      } else if (page) {
        event.preventDefault();
        parent.postMessage({ page, fragment: hash }, "*");
      }
    });
    const previewFragment = ${scriptValue(fragment)};
    if (previewFragment) document.addEventListener("DOMContentLoaded", () => {
      location.hash = previewFragment;
    });
  `;
  // Keep preview variables separate from any script globals declared by the template.
  navigation.textContent = `(() => {${navigation.textContent}})();`;
  doc.body.append(navigation);
  return "<!doctype html>\n" + doc.documentElement.outerHTML;
}
