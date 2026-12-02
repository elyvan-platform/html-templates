import { recipeParameters, validRecipeParameter } from "./recipe-parameters.mjs";

export const recipeId = "construction-estimator";
export const recipeVersion = 1;
export const finishOptions = ["standard", "premium"];
export const recipeLabels = {
  width: ["Largura (m)", "Width (m)"],
  length: ["Comprimento (m)", "Length (m)"],
  finish: ["Nível de acabamento", "Finish level"],
  standard: ["Padrão", "Standard"],
  premium: ["Superior", "Premium"],
  action: ["Calcular total com IVA", "Calculate total including VAT"],
};
export const initialFields = { width: 4, length: 5, finish: "standard", customer: "—" };
export const initialParameters = Object.fromEntries(
  Object.entries(recipeParameters).map(([key, spec]) => [key, spec.default]));

export function supportsRecipe(manifest) {
  return manifest.slug === "traco-remodelacoes" && manifest.recipe?.id === recipeId &&
    manifest.recipe.version === recipeVersion;
}

const record = value => value !== null && typeof value === "object" &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const keys = (value, allowed) => record(value) && Reflect.ownKeys(value).every(key => allowed.includes(key));
const languages = ["pt-PT", "en"];
const text = (value, max) => typeof value === "string" && value.trim() && value.length <= max &&
  !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(value);

export function validateRecipe(manifest, value) {
  const en = manifest.language === "en";
  const error = (field, pt, english) => ({ field: `recipe-${field}`, message: en ? english : pt });
  if (value === undefined) return [];
  if (!supportsRecipe(manifest) || !keys(value, ["id", "version", "enabled", "fields", "parameters", "labels"]) ||
      value.id !== recipeId || value.version !== recipeVersion || typeof value.enabled !== "boolean" ||
      !keys(value.fields, Object.keys(initialFields)) || !keys(value.parameters, Object.keys(initialParameters)) ||
      !keys(value.labels, languages)) {
    return [error("enabled", "Configuração da Recipe incompatível ou inválida.", "Incompatible or invalid Recipe configuration.")];
  }
  const errors = [];
  for (const [key, item] of Object.entries(value.fields)) {
    if (key === "width" || key === "length") {
      if (typeof item !== "number" || item < 0.1 || item > 1000 || !/^\d+(?:\.\d{1,2})?$/.test(String(item))) {
        errors.push(error(key, "Use 0,1 a 1000 m, com até duas casas decimais.", "Use 0.1 to 1000 m, with up to two decimal places."));
      }
    } else if (key === "finish" ? !finishOptions.includes(item) : !text(item, 200)) {
      errors.push(error(key, "Use um acabamento válido ou um nome de 1 a 200 caracteres numa linha.", "Use a valid finish or a single-line name of 1 to 200 characters."));
    }
  }
  for (const [key, item] of Object.entries(value.parameters)) {
    if (validRecipeParameter(key, item)) continue;
    errors.push(recipeParameters[key].format === "basisPoints"
      ? error(key, "Use um inteiro de 0 a 10000 pontos base.", "Use an integer from 0 to 10000 basis points.")
      : error(key, "Use 0.00 a 10000000.00, com duas casas decimais.", "Use 0.00 to 10000000.00, with two decimal places."));
  }
  for (const [language, labels] of Object.entries(value.labels)) {
    if (!keys(labels, Object.keys(recipeLabels))) {
      errors.push(error("enabled", "Rótulos da Recipe inválidos.", "Invalid Recipe labels."));
    } else {
      for (const [key, item] of Object.entries(labels)) {
        if (!text(item, 120)) errors.push(error(`label-${language}-${key}`, "Use 1 a 120 caracteres numa linha.", "Use 1 to 120 characters on one line."));
      }
    }
  }
  return errors;
}

export function readRecipe(manifest, config) {
  if (!Object.hasOwn(config, "recipe")) return undefined;
  if (config.recipe === undefined) throw new Error("Configuração da Recipe em falta.");
  const errors = validateRecipe(manifest, config.recipe);
  if (errors.length) throw new Error(errors.map(({ message }) => message).join(" "));
  return structuredClone(config.recipe);
}

// These anchors belong to the Traço adapter. Keep mutations inside the form
// so section layout can still move or remove the entire estimator.
function locateRecipeForm(html) {
  const form = /<form id="estimate-form"[^>]*>[\s\S]*?<\/form>/g;
  const matches = [...html.matchAll(form)];
  if (matches.length !== 1) throw new Error("Expected one Construction Estimator form");
  const [{ 0: markup, index: start }] = matches;
  const configPattern = /(<script type="application\/json" id="estimate-config">)([\s\S]*?)(<\/script>)/g;
  const configs = [...markup.matchAll(configPattern)];
  if (configs.length !== 1) throw new Error("Expected one Construction Estimator mapping");
  const config = JSON.parse(configs[0][2]);
  if (config.schemaVersion !== 1 || config.recipe?.id !== recipeId || config.recipe?.version !== recipeVersion ||
      !keys(config.fields, ["width", "length", "finish"]) ||
      !["width", "length", "finish"].every(key => config.fields[key] === key) ||
      !keys(config.constants, ["customer"]) || config.constants.customer !== initialFields.customer) {
    throw new Error("Invalid Construction Estimator mapping");
  }
  return { markup, start, config, configPattern };
}

export function recipeEdit(html, manifest, value) {
  const { markup, start, config, configPattern } = locateRecipeForm(html);
  const fields = value?.fields ?? {};
  const labels = value?.labels[manifest.language ?? "pt-PT"] ?? {};
  const escape = value => value.replace(/[&<>]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]);
  let replacement = markup;
  function edit(pattern, replace) {
    if ([...replacement.matchAll(pattern)].length !== 1) throw new Error(`Invalid Construction Estimator anchor: ${pattern}`);
    replacement = replacement.replace(pattern, replace);
  }
  for (const key of ["width", "length"]) {
    edit(new RegExp(`(<input id="estimate-${key}" name="${key}"[^>]* min="0.1" max="1000" step="0.01" value=")${initialFields[key]}(" required>)`, "g"),
      (_, open, close) => open + (fields[key] ?? initialFields[key]) + close);
  }
  const finish = /<select id="estimate-finish" name="finish"[^>]* required>([\s\S]*?)<\/select>/.exec(markup);
  const options = [...(finish?.[1] ?? "").matchAll(/<option value="([^"]+)">/g)].map(([, key]) => key);
  if (options.length !== finishOptions.length || options.some((key, index) => key !== finishOptions[index])) {
    throw new Error("Invalid Construction Estimator finish options");
  }
  for (const key of finishOptions) {
    edit(new RegExp(`<option value="${key}">([^<]*)</option>`, "g"), (original, label) =>
      `<option value="${key}"${fields.finish === key ? " selected" : ""}>${labels[key] === undefined ? label : escape(labels[key])}</option>`);
  }
  for (const key of ["width", "length", "finish", "action"]) {
    const tag = key === "action" ? 'button type="button"' : `label for="estimate-${key}"`;
    const close = key === "action" ? "button" : "label";
    edit(new RegExp(`(<${tag}>)([^<]*)(</${close}>)`, "g"),
      (original, open, label, end) => labels[key] === undefined ? original : open + escape(labels[key]) + end);
  }
  edit(/<fieldset disabled>/g, value?.enabled === false ? "<fieldset disabled hidden>" : "$&");
  if (value?.enabled === false) {
    edit(/<output id="estimate-output"/g, '<output hidden id="estimate-output"');
    edit(/<dl id="estimate-breakdown"/g, '<dl hidden id="estimate-breakdown"');
    edit(/<p id="estimate-note"/g, '<p hidden id="estimate-note"');
  }
  if (value) {
    config.constants.customer = fields.customer ?? config.constants.customer;
    if (!value.enabled) config.enabled = false;
    if (Object.keys(value.parameters).length) config.parameters = value.parameters;
    edit(configPattern, (_, open, original, close) => open + JSON.stringify(config).replaceAll("<", "\\u003c") + close);
  }
  return { start, end: start + markup.length, replacement: replacement === markup ? null : replacement };
}
