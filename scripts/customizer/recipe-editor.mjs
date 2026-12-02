import { recipeNumberPattern, validateRecipe } from "./recipe.mjs";
import { recipeFor } from "./recipe-registry.mjs";

const languages = ["pt-PT", "en"];

export function createRecipeEditor(panel) {
  let descriptor;
  let explicit = new Set();
  panel.addEventListener("input", ({ target }) => {
    const key = target.id.slice("recipe-".length);
    if (descriptor && Object.hasOwn(descriptor.parameters, key)) explicit.add(key);
  });
  function render(manifest, draft = {}) {
    explicit = new Set(Object.keys(draft));
    descriptor = recipeFor(manifest);
    panel.hidden = !descriptor;
    panel.replaceChildren();
    if (panel.hidden) return;
    panel.lang = manifest.language ?? "pt-PT";
    const en = Number(panel.lang === "en");
    function control(parent, id, label, options = {}) {
      const row = document.createElement("div");
      row.className = "custom-field";
      const caption = document.createElement("label");
      const input = document.createElement(options.choices ? "select" : "input");
      input.id = caption.htmlFor = `recipe-${id}`;
      caption.textContent = label;
      if (options.choices) {
        for (const [value, text] of options.choices) input.add(new Option(text, value));
      } else {
        for (const [key, value] of Object.entries(options)) input.setAttribute(key, value);
      }
      const error = document.createElement("small");
      error.id = `${input.id}-error`;
      error.className = "custom-error";
      input.setAttribute("aria-describedby", error.id);
      if (input.type === "checkbox") {
        input.checked = draft[id] ?? true;
        caption.prepend(input, " ");
        row.append(caption, error);
      } else {
        input.value = draft[id] ?? descriptor.fields[id]?.initial ?? descriptor.parameters[id]?.default ?? "";
        row.append(caption, input, error);
      }
      parent.append(row);
    }

    const legend = document.createElement("legend");
    legend.textContent = descriptor.title;
    panel.append(legend);
    control(panel, "enabled", en ? "Enable estimator" : "Ativar estimador", { type: "checkbox" });
    for (const [key, spec] of Object.entries(descriptor.fields)) {
      const label = descriptor.labels[key]?.[en] ?? (en ? "Customer name" : "Nome do cliente");
      const options = spec.options
        ? { choices: spec.options.map(value => [value, descriptor.labels[value][en]]) }
        : spec.maxLength ? { maxlength: spec.maxLength }
          : { type: "number", min: spec.min, max: spec.max, step: 10 ** -spec.decimals };
      control(panel, key, label, options);
    }
    const commercial = document.createElement("fieldset");
    commercial.className = "custom-group";
    const commercialLegend = document.createElement("legend");
    commercialLegend.textContent = en ? "Pricing rules" : "Tarifas e regras comerciais";
    const units = document.createElement("p");
    units.textContent = en ? `Measured in ${descriptor.unit}. 100 basis points = 1%.` : `Medição em ${descriptor.unit}. 100 pontos base = 1%.`;
    commercial.append(commercialLegend, units);
    for (const [key, spec] of Object.entries(descriptor.parameters)) {
      control(commercial, key, spec.labels[en], { inputmode: spec.format === "rate" ? "decimal" : "numeric" });
    }
    panel.append(commercial);
    for (const language of languages) {
      const group = document.createElement("fieldset");
      group.className = "custom-group";
      group.lang = language;
      group.hidden = language !== (manifest.language ?? "pt-PT");
      const label = document.createElement("legend");
      label.textContent = en ? "Form labels" : "Rótulos do formulário";
      group.append(label);
      for (const [key, translations] of Object.entries(descriptor.labels)) {
        control(group, `label-${language}-${key}`, translations[en], { maxlength: 120, placeholder: translations[en] });
      }
      panel.append(group);
    }
  }

  function snapshot() {
    if (panel.hidden) return undefined;
    const overrides = {};
    for (const input of panel.querySelectorAll("input, select")) {
      const key = input.id.slice("recipe-".length);
      const value = input.type === "checkbox" ? input.checked : input.value;
      const fallback = key === "enabled" ? true : String(descriptor.fields[key]?.initial ?? descriptor.parameters[key]?.default ?? "");
      if (value !== fallback || (explicit.has(key) && !key.startsWith("label-"))) overrides[key] = value;
    }
    return Object.keys(overrides).length ? overrides : undefined;
  }

  function config(manifest, draft = snapshot()) {
    const descriptor = recipeFor(manifest);
    if (!draft || !descriptor) return { recipe: undefined, errors: [] };
    const recipe = { id: descriptor.id, version: descriptor.version, enabled: draft.enabled ?? true, fields: {}, parameters: {}, labels: {} };
    for (const [key, spec] of Object.entries(descriptor.fields)) {
      if (Object.hasOwn(draft, key)) {
        recipe.fields[key] = spec.min !== undefined ? parseNumber(draft[key], recipeNumberPattern(spec)) : draft[key];
      }
    }
    for (const [key, spec] of Object.entries(descriptor.parameters)) {
      if (!Object.hasOwn(draft, key)) continue;
      recipe.parameters[key] = spec.format === "basisPoints"
        ? parseNumber(draft[key], /^\d+(?![\s\S])/) : decimalRate(draft[key]);
    }
    for (const language of languages) {
      for (const key of Object.keys(descriptor.labels)) {
        const value = draft[`label-${language}-${key}`];
        if (value !== undefined) (recipe.labels[language] ??= {})[key] = value;
      }
    }
    return { recipe, errors: validateRecipe(manifest, recipe) };
  }

  function restore(manifest, recipe, draft) {
    if (draft || !recipe) return render(manifest, draft);
    render(manifest, {
      enabled: recipe.enabled,
      ...recipe.fields,
      ...recipe.parameters,
      ...Object.fromEntries(Object.entries(recipe.labels).flatMap(([language, labels]) =>
        Object.entries(labels).map(([key, value]) => [`label-${language}-${key}`, value]))),
    });
  }

  function showErrors(errors) {
    for (const input of panel.querySelectorAll("input, select")) {
      const message = errors.find(error => error.field === input.id)?.message ?? "";
      document.getElementById(`${input.id}-error`).textContent = message;
      input.setAttribute("aria-invalid", String(Boolean(message)));
    }
  }
  return { snapshot, config, restore, showErrors };
}

function parseNumber(value, pattern) {
  return pattern.test(value) ? Number(value) : NaN;
}

function decimalRate(value) {
  const match = /^(0|[1-9]\d{0,7})(?:[.,](\d{1,2}))?$/.exec(value);
  return match ? `${match[1]}.${(match[2] ?? "").padEnd(2, "0")}` : value;
}
