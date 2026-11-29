function wholeNumber(value, min, max) {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function estimateRange(input) {
  if (!input || typeof input !== 'object') return null;
  const length = wholeNumber(input.length, 1, 300);
  const floors = wholeNumber(input.floors, 1, 8);
  const pipes = wholeNumber(input.pipes, 0, 30);
  if ([length, floors, pipes].includes(null) || !['yes', 'no'].includes(input.cleanup)) return null;

  const materials = { pvc: 14, aluminium: 24, zinc: 34 };
  const factors = { install: 1, clean: 0.25, repair: 0.55, drain: 0.7 };
  if (!Object.hasOwn(materials, input.material) || !Object.hasOwn(factors, input.service)) return null;
  const cleaning = input.cleanup === 'yes' ? length * 5 : 0;
  const base = (40 + length * materials[input.material] * factors[input.service] + pipes * 32 + cleaning)
    * (1 + (floors - 1) * 0.15);
  return { min: Math.floor(base * 0.85), max: Math.ceil(base * 1.25) };
}
