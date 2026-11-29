const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#navegacao');
document.documentElement.classList.add('js');
menuButton.hidden = false;

function closeMenu() {
  menuButton.setAttribute('aria-expanded', 'false');
  navigation.classList.remove('open');
}

menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') === 'false';
  menuButton.setAttribute('aria-expanded', String(open));
  navigation.classList.toggle('open', open);
});

navigation.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  closeMenu();
  document.querySelector(link.hash).focus();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});

const estimate = document.querySelector('#estimate-form');
const output = document.querySelector('#estimate-output');
const currency = new Intl.NumberFormat(document.documentElement.lang, {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

estimate.addEventListener('input', () => {
  output.textContent = '';
});

estimate.addEventListener('submit', event => {
  event.preventDefault();
  const range = estimateRange(Object.fromEntries(new FormData(estimate)));
  output.textContent = range ? `${currency.format(range.min)} – ${currency.format(range.max)}` : '';
});

const request = document.querySelector('#request-form');
const status = document.querySelector('#request-status');
const emailDraft = document.querySelector('#email-draft');
const fields = Array.from(request.querySelectorAll('input, select, textarea'));
const contactEmail = document.querySelector('#contactos a[href^="mailto:"]');

function setError(field, message) {
  const error = document.getElementById(field.getAttribute('aria-describedby'));
  error.textContent = message;
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

function validateRequest() {
  const email = request.elements.email.value.trim();
  const phone = request.elements.phone.value.trim();
  const preference = request.elements.preference.value;
  for (const field of fields) {
    let message = '';
    if (field.required && !field.value.trim()) {
      message = 'Preencha este campo.';
    } else if (field.validity.typeMismatch) {
      message = 'Introduza um endereço de email válido.';
    } else if (field.name === 'phone' && phone && !/^\+?[0-9]{7,15}$/.test(phone.replace(/\s/g, ''))) {
      message = 'Introduza um telefone com 7 a 15 algarismos, com indicativo opcional.';
    } else if (field.name === 'phone' && !phone && !email) {
      message = 'Indique o telefone ou o email.';
    } else if (field.name === 'preference' && ((preference === 'phone' && !phone) || (preference === 'email' && !email))) {
      message = 'Indique o contacto para a opção escolhida.';
    }
    setError(field, message);
  }
  return fields.find(field => field.hasAttribute('aria-invalid'));
}

request.addEventListener('input', () => {
  status.textContent = '';
  emailDraft.hidden = true;
  emailDraft.removeAttribute('href');
  if (fields.some(field => field.hasAttribute('aria-invalid'))) validateRequest();
});

request.addEventListener('submit', event => {
  event.preventDefault();
  const firstError = validateRequest();
  if (firstError) {
    firstError.focus();
    return;
  }

  const lines = fields.filter(field => field.value.trim()).map(field => {
    const label = field.labels[0].textContent;
    const value = field.selectedOptions?.[0]?.textContent ?? field.value.trim();
    return `${label}: ${value}`;
  });
  const subject = encodeURIComponent('Pedido de visita técnica');
  const body = encodeURIComponent(lines.join('\r\n'));
  emailDraft.href = `${contactEmail.getAttribute('href')}?subject=${subject}&body=${body}`;
  emailDraft.hidden = false;
  status.textContent = 'Pedido preparado — ainda não enviado';
});

estimate.querySelector('fieldset').disabled = false;
request.querySelector('fieldset').disabled = false;
