export const entryPage = manifest => manifest.entry ?? "index.html";
export const editablePages = manifest => manifest.pages ?? [entryPage(manifest)];
export const variantFile = manifest => manifest.variantFile ?? "assets/style.css";

export function relativeFile(from, to) {
  const source = from.split("/").slice(0, -1);
  const destination = to.split("/");
  while (source.length && source[0] === destination[0]) {
    source.shift();
    destination.shift();
  }
  return "../".repeat(source.length) + destination.join("/");
}
