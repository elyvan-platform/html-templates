(() => {
  const form = document.getElementById('estimate-form');
  if (!form) return;
  const message = document.getElementById('estimate-error');
  const output = document.getElementById('estimate-output');
  const breakdown = document.getElementById('estimate-breakdown');
  const fieldset = form.querySelector('fieldset');
  const invalid = 'Verifique as medidas e o acabamento.';
  const unavailable = 'Estimativa indisponível.';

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
    const recipe = globalThis.constructionRecipe;
    const controls = connect(config, recipe);
    if (config.enabled === false) return;
    const locale = document.documentElement.lang;
    const en = locale === 'en';
    if (form.dataset.preview === 'invalid') {
      message.textContent = en ? 'Check the estimator settings in the editor.' : 'Verifique as definições do estimador no editor.';
      return;
    }
    const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' });
    const quantity = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });

    function showBreakdown(result) {
      const { rows: [line], display } = result.steps.quote.output;
      const entries = [
        [en ? 'Quantity' : 'Quantidade', `${quantity.format(result.outputs.area)} m²`],
        [en ? 'Rate' : 'Tarifa', `${currency.format(line.unitPrice)}/m²`],
        [en ? 'Global discount' : 'Desconto global', currency.format(display.globalDiscount)],
        [en ? 'Net' : 'Líquido', currency.format(result.outputs.net)],
        [en ? `VAT (${line.vat})` : `IVA (${line.vat})`, currency.format(result.outputs.tax)],
      ];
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
