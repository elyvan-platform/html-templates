import { recipeParameters as parameters } from "./recipe-parameters.mjs";

const labels = {
  width: ["Largura (m)", "Width (m)"],
  length: ["Comprimento (m)", "Length (m)"],
  finish: ["Nível de acabamento", "Finish level"],
  standard: ["Padrão", "Standard"],
  premium: ["Superior", "Premium"],
  action: ["Calcular total com IVA", "Calculate total including VAT"],
};

export default {
  slug: "traco-remodelacoes",
  id: "construction-estimator",
  version: 1,
  title: "Construction Estimator v1",
  unit: "m²",
  fields: {
    width: { initial: 4, min: 0.1, max: 1000, decimals: 2, unit: "m" },
    length: { initial: 5, min: 0.1, max: 1000, decimals: 2, unit: "m" },
    finish: { initial: "standard", options: ["standard", "premium"] },
    customer: { initial: "—", maxLength: 200 },
  },
  parameters,
  labels,
};
