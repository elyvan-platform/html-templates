import { validRecipeParameter } from "./recipe-parameters.mjs";
import { recipeFor } from "./recipe-registry.mjs";

export const supportsRecipe = manifest => Boolean(recipeFor(manifest));

export function recipeNumberPattern({ decimals }) {
  return new RegExp(decimals ? `^\\d+(?:\\.\\d{1,${decimals}})?$` : "^\\d+$");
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
  const descriptor = recipeFor(manifest);
  if (!descriptor || !keys(value, ["id", "version", "enabled", "fields", "parameters", "labels"]) ||
      value.id !== descriptor.id || value.version !== descriptor.version || typeof value.enabled !== "boolean" ||
      !keys(value.fields, Object.keys(descriptor.fields)) || !keys(value.parameters, Object.keys(descriptor.parameters)) ||
      !keys(value.labels, languages)) {
    return [error("enabled", "Configuração da Recipe incompatível ou inválida.", "Incompatible or invalid Recipe configuration.")];
  }
  const errors = [];
  for (const [key, item] of Object.entries(value.fields)) {
    const spec = descriptor.fields[key];
    if (spec.min !== undefined) {
      if (typeof item !== "number" || item < spec.min || item > spec.max || !recipeNumberPattern(spec).test(String(item))) {
        const unit = spec.unit ? ` ${spec.unit}` : "";
        const min = String(spec.min).replace(".", ",");
        errors.push(error(key, `Use ${min} a ${spec.max}${unit}, com até ${spec.decimals} casas decimais.`,
          `Use ${spec.min} to ${spec.max}${unit}, with up to ${spec.decimals} decimal places.`));
      }
    } else if (spec.options ? !spec.options.includes(item) : !text(item, spec.maxLength)) {
      errors.push(error(key, "Valor de campo inválido na Recipe.", "Invalid Recipe field value."));
    }
  }
  for (const [key, item] of Object.entries(value.parameters)) {
    if (validRecipeParameter(key, item, descriptor.parameters)) continue;
    errors.push(descriptor.parameters[key].format === "basisPoints"
      ? error(key, "Use um inteiro de 0 a 10000 pontos base.", "Use an integer from 0 to 10000 basis points.")
      : error(key, "Use 0.00 a 10000000.00, com duas casas decimais.", "Use 0.00 to 10000000.00, with two decimal places."));
  }
  for (const [language, labels] of Object.entries(value.labels)) {
    if (!keys(labels, Object.keys(descriptor.labels))) {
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

// Keep edits inside the form so section layout can move or remove it.
function locateRecipeForm(html, descriptor) {
  const form = /<form id="estimate-form"[^>]*>[\s\S]*?<\/form>/g;
  const matches = [...html.matchAll(form)];
  if (matches.length !== 1) throw new Error("Expected one Recipe form");
  const [{ 0: markup, index: start }] = matches;
  const configPattern = /(<script type="application\/json" id="estimate-config">)([\s\S]*?)(<\/script>)/g;
  const configs = [...markup.matchAll(configPattern)];
  if (configs.length !== 1) throw new Error("Expected one Recipe mapping");
  const config = JSON.parse(configs[0][2]);
  const controls = Object.entries(descriptor.fields).filter(([, spec]) => !spec.maxLength);
  if (config.schemaVersion !== 1 || config.recipe?.id !== descriptor.id || config.recipe?.version !== descriptor.version ||
      !keys(config.fields, controls.map(([key]) => key)) ||
      !controls.every(([key]) => config.fields[key] === key) ||
      !keys(config.constants, ["customer"]) || config.constants.customer !== descriptor.fields.customer.initial) {
    throw new Error("Invalid Recipe mapping");
  }
  return { markup, start, config, configPattern, controls };
}

export function recipeEdit(html, manifest, value) {
  const descriptor = recipeFor(manifest);
  const { markup, start, config, configPattern, controls } = locateRecipeForm(html, descriptor);
  const fields = value?.fields ?? {};
  const labels = value?.labels[manifest.language ?? "pt-PT"] ?? {};
  const escape = value => value.replace(/[&<>]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]);
  let replacement = markup;
  function edit(pattern, replace) {
    if ([...replacement.matchAll(pattern)].length !== 1) throw new Error(`Invalid Recipe anchor: ${pattern}`);
    replacement = replacement.replace(pattern, replace);
  }
  for (const [key, spec] of controls) {
    if (!spec.options) {
      const expected = `min="${spec.min}" max="${spec.max}"${spec.decimals ? ` step="${10 ** -spec.decimals}"` : ""}`;
      edit(new RegExp(`(<input id="estimate-${key}" name="${key}"[^>]* ${expected} value=")([^"]+)(" required>)`, "g"),
        (_, open, initial, close) => {
          if (initial !== String(spec.initial)) throw new Error(`Invalid Recipe default for ${key}`);
          return open + (fields[key] ?? initial) + close;
        });
      continue;
    }
    const select = new RegExp(`(<select id="estimate-${key}" name="${key}"[^>]* required>)([\\s\\S]*?)(</select>)`, "g");
    edit(select, (_, open, options, close) => {
      const pattern = /<option value="([^"]+)">([^<]*)<\/option>/g;
      const keys = [...options.matchAll(pattern)].map(([, value]) => value);
      if (keys.length !== spec.options.length || keys.some((value, i) => value !== spec.options[i])) {
        throw new Error(`Invalid Recipe options for ${key}`);
      }
      return open + options.replace(pattern, (_, value, label) =>
        `<option value="${value}"${fields[key] === value ? " selected" : ""}>${labels[value] === undefined ? label : escape(labels[value])}</option>`) + close;
    });
  }
  for (const key of [...controls.map(([key]) => key), "action"]) {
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
