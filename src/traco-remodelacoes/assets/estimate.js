(() => {
  const form = document.getElementById('estimate-form');
  const message = document.getElementById('estimate-error');
  const output = document.getElementById('estimate-output');
  const fieldset = form.querySelector('fieldset');
  const invalid = 'Verifique as medidas e o acabamento.';
  const unavailable = 'Estimativa indisponível.';

  function connect(config, recipe) {
    if (config.schemaVersion !== 1 || !recipe?.valid ||
        config.recipe?.id !== recipe.id || config.recipe?.version !== recipe.version) {
      throw new Error('Incompatible recipe configuration');
    }

    const { fields, constants } = config;
    if (Object.keys(fields).length + Object.keys(constants).length !== Object.keys(recipe.inputs).length) {
      throw new Error('Incomplete recipe mapping');
    }
    const controls = new Map();
    for (const [key, spec] of Object.entries(recipe.inputs)) {
      const control = fieldset.elements.namedItem(fields[key]);
      if (spec.type === 'text' && Object.hasOwn(constants, key) && typeof constants[key] === 'string' &&
          constants[key].trim() && !Object.hasOwn(fields, key)) continue;
      if (!control?.required || controls.has(control) || Object.hasOwn(constants, key)) {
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
    const currency = new Intl.NumberFormat(document.documentElement.lang, { style: 'currency', currency: 'EUR' });

    function clear() {
      output.textContent = '';
      message.textContent = '';
      for (const control of controls.keys()) control.removeAttribute('aria-invalid');
    }

    form.addEventListener('input', clear);
    form.addEventListener('invalid', event => {
      output.textContent = '';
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
        const result = recipe.run(input);
        if (result.status === 'completed' && typeof result.outputs.total === 'string' &&
            /^\d+\.\d{2}$/.test(result.outputs.total)) {
          output.textContent = currency.format(result.outputs.total);
          return;
        }
        const invalidFields = new Set(result.steps.form?.issues?.map(issue => issue.path?.[0]));
        const invalidControls = [...controls].filter(([, key]) => invalidFields.has(key));
        for (const [control] of invalidControls) control.setAttribute('aria-invalid', 'true');
        message.textContent = invalidControls.length ? invalid : unavailable;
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
  } catch {
    message.textContent = unavailable;
  }
})();
