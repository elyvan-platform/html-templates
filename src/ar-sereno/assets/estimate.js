(() => {
  const form = document.getElementById('estimate-form');
  if (!form) return;
  const message = document.getElementById('estimate-error');
  const output = document.getElementById('estimate-output');
  const breakdown = document.getElementById('estimate-breakdown');
  const fieldset = form.querySelector('fieldset');
  const en = document.documentElement.lang === 'en';
  const unavailable = en ? 'Estimate unavailable.' : 'Estimativa indisponível.';
  const units = { m2: 'm²', m: 'm', unit: en ? 'unit' : 'un.' };
  const descriptions = {
    'Split and multi-split installation': 'Instalação split e multisplit',
    'Maintenance and cleaning': 'Manutenção e limpeza',
    'Fault diagnosis': 'Diagnóstico de avarias',
    'Replacement': 'Substituição',
    'Installation area': 'Área de instalação',
    'Pipework': 'Tubagem',
    'Restricted access': 'Acesso condicionado',
    'New gutters': 'Caleiros novos',
    'Gutter cleaning': 'Limpeza de caleiros',
    'Leak repairs': 'Reparação de fugas',
    'Roof channels and downpipes': 'Algerozes e tubos de queda',
    'Downpipes': 'Tubos de queda',
    'Additional cleanup': 'Limpeza adicional',
    'Additional storey': 'Piso adicional',
    'Call-out': 'Deslocação',
  };

  function connect(config, recipe) {
    if (config.schemaVersion !== 1 || !recipe?.valid ||
        (Object.hasOwn(config, 'enabled') && typeof config.enabled !== 'boolean') ||
        config.recipe?.id !== recipe.id || config.recipe?.version !== recipe.version) {
      throw new Error('Incompatible recipe configuration');
    }

    const { fields, constants } = config;
    const record = value => value && typeof value === 'object' && !Array.isArray(value);
    if (!record(fields) || !record(constants) ||
        Object.keys(fields).length + Object.keys(constants).length !== Object.keys(recipe.inputs).length) {
      throw new Error('Incomplete recipe mapping');
    }
    const controls = new Map();
    for (const [key, spec] of Object.entries(recipe.inputs)) {
      if (spec.type === 'text' && Object.hasOwn(constants, key) && typeof constants[key] === 'string' &&
          constants[key].trim() && constants[key].length <= 200 && !Object.hasOwn(fields, key)) continue;
      const control = Object.hasOwn(fields, key) && fieldset.elements.namedItem(fields[key]);
      if (fields[key] !== key || !control?.required || controls.has(control) || Object.hasOwn(constants, key)) {
        throw new Error('Invalid recipe field mapping');
      }
      if (spec.type === 'number' && (control.type !== 'number' ||
          Number(control.min) !== spec.min || Number(control.max) !== spec.max)) {
        throw new Error('Incompatible recipe dimensions');
      }
      if (spec.type === 'select' && (control.type !== 'select-one' ||
          JSON.stringify(Array.from(control.options, option => option.value)) !== JSON.stringify(spec.options))) {
        throw new Error('Incompatible recipe options');
      }
      controls.set(control, key);
    }
    return controls;
  }

  try {
    const config = JSON.parse(document.getElementById('estimate-config').textContent);
    const engine = globalThis.blocksRecipes;
    const recipe = engine?.recipes[config.recipe?.id];
    const construction = recipe?.id === 'construction-estimator';
    const invalid = en ? 'Check the estimator fields.' :
      construction ? 'Verifique as medidas e o acabamento.' : 'Verifique os campos da estimativa.';
    const controls = connect(config, recipe);
    if (config.enabled === false) return;
    const locale = document.documentElement.lang;
    if (form.dataset.preview === 'invalid') {
      message.textContent = en ? 'Check the estimator settings in the editor.' : 'Verifique as definições do estimador no editor.';
      return;
    }
    const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
    const quantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

    function showBreakdown(result) {
      const { rows, lines, display } = result.steps.quote.output;
      const entries = construction ? [
        [en ? 'Quantity' : 'Quantidade', `${quantity.format(result.outputs.area)} m²`],
        [en ? 'Rate' : 'Tarifa', `${currency.format(rows[0].unitPrice)}/m²`],
      ] : rows.flatMap((line, index) => {
        if (line.net === '0.00') return [];
        const label = en ? line.description : descriptions[line.description] ?? line.description;
        return [[label, `${quantity.format(line.quantity)} ${units[lines[index].unit]} × ${currency.format(line.unitPrice)}`]];
      });
      entries.push(
        [en ? 'Global discount' : 'Desconto global', currency.format(display.globalDiscount)],
        [en ? 'Net' : 'Líquido', currency.format(result.outputs.net)],
        [en ? `VAT (${rows[0].vat})` : `IVA (${rows[0].vat})`, currency.format(result.outputs.tax)],
      );
      for (const [label, value] of entries) {
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        breakdown.append(term, detail);
      }
      breakdown.hidden = false;
    }

    function clear() {
      output.textContent = '';
      breakdown.replaceChildren();
      breakdown.hidden = true;
      message.textContent = '';
      for (const control of controls.keys()) control.removeAttribute('aria-invalid');
    }

    form.addEventListener('input', clear);
    form.addEventListener('invalid', event => {
      output.textContent = '';
      breakdown.hidden = true;
      event.target.setAttribute('aria-invalid', 'true');
      message.textContent = invalid;
    }, true);
    // The editor sandbox blocks form submission but allows local calculation.
    function calculate() {
      clear();
      if (!form.reportValidity()) return;
      try {
        const input = { ...config.constants };
        for (const [control, key] of controls) input[key] = control.value;
        const result = recipe.run(input, config.parameters);
        if (result.status === 'completed' && typeof result.outputs.total === 'string' &&
            /^\d+\.\d{2}$/.test(result.outputs.total)) {
          showBreakdown(result);
          output.textContent = currency.format(result.outputs.total);
          return;
        }
        const invalidFields = new Set(result.steps.form?.issues?.map(issue => issue.path?.[0]));
        const invalidControls = [...controls].filter(([, key]) => invalidFields.has(key));
        for (const [control] of invalidControls) control.setAttribute('aria-invalid', 'true');
        message.textContent = invalidControls.length ? invalid :
          (en ? 'These values exceed the limits of the estimator.' : 'Estes valores excedem os limites do estimador.');
        invalidControls[0]?.[0].focus();
      } catch {
        message.textContent = unavailable;
      }
    }

    form.querySelector('button').addEventListener('click', calculate);
    form.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.type === 'number' && !event.isComposing) {
        event.preventDefault();
        calculate();
      }
    });
    form.addEventListener('submit', event => event.preventDefault());
    fieldset.disabled = false;
    if (form.dataset.preview === 'example') calculate();
  } catch {
    message.textContent = unavailable;
  }
})();
