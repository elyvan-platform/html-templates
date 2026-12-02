export function validRecipeParameter(key, value) {
  switch (key) {
    case "standardRate":
    case "premiumRate":
      // Quote accepts up to 1e9 minor units. Keep the public value decimal.
      return typeof value === "string" && /^(?:0|[1-9]\d{0,7})\.\d{2}$/.test(value) && Number(value) <= 10000000;
    case "vatRateBp":
      return Number.isInteger(value) && value >= 0 && value <= 10000;
    default:
      return false;
  }
}

export function configureComposition(definition, parameters) {
  if (parameters === null || typeof parameters !== "object" || Array.isArray(parameters) ||
      Reflect.ownKeys(parameters).some(key => !validRecipeParameter(key, parameters[key]))) {
    throw new Error("Invalid Construction Estimator parameters");
  }
  const copy = JSON.parse(JSON.stringify(definition));
  for (const key of ["standardRate", "premiumRate"]) {
    if (Object.hasOwn(parameters, key)) copy.state[key] = parameters[key];
  }
  if (Object.hasOwn(parameters, "vatRateBp")) {
    const tax = copy.steps.find(step => step.id === "quote").config.taxRates[0];
    tax.rateBp = parameters.vatRateBp;
    tax.label = `${tax.rateBp / 100}%`;
  }
  return copy;
}
