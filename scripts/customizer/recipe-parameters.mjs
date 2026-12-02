export const recipeParameters = {
  standardRate: { format: "rate", default: "12.50", labels: ["Tarifa padrão (EUR/m²)", "Standard rate (EUR/m²)"] },
  premiumRate: { format: "rate", default: "18.00", labels: ["Tarifa superior (EUR/m²)", "Premium rate (EUR/m²)"] },
  vatRateBp: {
    format: "basisPoints", default: 2000,
    labels: ["IVA fictício (pontos base)", "Fictional VAT (basis points)"],
  },
  globalDiscountBp: {
    format: "basisPoints", default: 0,
    labels: ["Desconto global antes do IVA (pontos base)", "Global discount before VAT (basis points)"],
  },
};

export function validRecipeParameter(key, value) {
  if (!Object.hasOwn(recipeParameters, key)) return false;
  if (recipeParameters[key].format === "rate") {
    // Quote accepts up to 1e9 minor units. Keep the public value decimal.
    return typeof value === "string" && /^(?:0|[1-9]\d{0,7})\.\d{2}(?![\s\S])/.test(value) &&
      Number(value) <= 10000000;
  }
  return Number.isInteger(value) && value >= 0 && value <= 10000;
}

export function configureComposition(definition, parameters) {
  if (parameters === null || typeof parameters !== "object" || Array.isArray(parameters) ||
      Reflect.ownKeys(parameters).some(key => !validRecipeParameter(key, parameters[key]))) {
    throw new Error("Invalid Construction Estimator parameters");
  }
  const copy = JSON.parse(JSON.stringify(definition));
  for (const [key, value] of Object.entries(parameters)) {
    if (recipeParameters[key].format === "rate") copy.state[key] = value;
  }
  const quote = copy.steps.find(step => step.id === "quote");
  if (Object.hasOwn(parameters, "vatRateBp")) {
    const tax = quote.config.taxRates[0];
    tax.rateBp = parameters.vatRateBp;
    tax.label = `${tax.rateBp / 100}%`;
  }
  if (Object.hasOwn(parameters, "globalDiscountBp")) {
    const digits = String(parameters.globalDiscountBp).padStart(3, "0");
    quote.inputs.object.globalDiscountPercent = { value: `${digits.slice(0, -2)}.${digits.slice(-2)}` };
  }
  return copy;
}
