function wholeNumber(value, min, max) {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function estimateRange(input) {
  if (!input || typeof input !== 'object') return null;
  const units = wholeNumber(input.units, 1, 20);
  const area = wholeNumber(input.area, 1, 500);
  if (units === null || area === null || !['yes', 'no'].includes(input.prepared)
      || !['easy', 'limited'].includes(input.access)) return null;

  const rates = { install: 375, maintain: 45, repair: 65, replace: 325 };
  if (!Object.hasOwn(rates, input.service)) return null;
  const installation = ['install', 'replace'].includes(input.service);
  const pipework = installation && input.prepared === 'no' ? 105 * units : 0;
  const access = input.access === 'limited' ? 95 : 0;
  const base = rates[input.service] * units + area * (installation ? 2 : 0.25) + pipework + access;
  return { min: Math.floor(base * 0.85), max: Math.ceil(base * 1.25) };
}
