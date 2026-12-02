import construction from "./recipe-construction.mjs";
import hvac from "./recipe-hvac.mjs";
import gutter from "./recipe-gutter.mjs";
import { recipeParameters } from "./recipe-parameters.mjs";

const { vatRateBp, globalDiscountBp } = recipeParameters;
for (const descriptor of [hvac, gutter]) {
  descriptor.parameters.vatRateBp = { ...vatRateBp, default: 2300 };
  descriptor.parameters.globalDiscountBp = globalDiscountBp;
}

export const recipeDescriptors = [construction, hvac, gutter];

export function recipeFor(manifest) {
  return recipeDescriptors.find(({ slug, id, version }) =>
    slug === manifest.slug && id === manifest.recipe?.id && version === manifest.recipe?.version);
}
