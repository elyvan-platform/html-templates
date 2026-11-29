function wholeNumber(value, min, max) {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function estimateRange(input) {
  if (!input || typeof input !== 'object') return null;
  const area = wholeNumber(input.area, 1, 500);
  if (area === null || !['yes', 'no'].includes(input.demolition)) return null;

  const rates = { kitchen: 360, bath: 410, floor: 42, paint: 16, full: 295 };
  const finishes = { base: 1, mid: 1.35, premium: 1.8 };
  if (!Object.hasOwn(rates, input.service) || !Object.hasOwn(finishes, input.finish)) return null;
  const demolition = input.demolition === 'yes' ? 28 * area : 0;
  const base = 100 + area * rates[input.service] * finishes[input.finish] + demolition;
  return { min: Math.floor(base * 0.85), max: Math.ceil(base * 1.25) };
}
