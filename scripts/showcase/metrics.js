// Medição agregada e anónima (ver docs/metricas.md). Só é incluído quando a medição está ativa.
(() => {
  const OPT_OUT_KEY = 'metrics-opt-out';
  const node = document.querySelector('#metrics-config');
  if (!node) return;
  let config;
  try { config = JSON.parse(node.textContent); } catch { return; }
  const optOutButton = document.querySelector('[data-metrics-optout]');
  let optedOut = false;
  try { optedOut = localStorage.getItem(OPT_OUT_KEY) === '1'; } catch {}
  const blocked = () => optedOut || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  if (optOutButton) {
    optOutButton.hidden = blocked();
    optOutButton.addEventListener('click', () => {
      optedOut = true;
      try { localStorage.setItem(OPT_OUT_KEY, '1'); } catch {}
      optOutButton.hidden = true;
      document.querySelectorAll('[data-metrics-feedback]').forEach(button => { button.disabled = true; });
    });
  }
  function send(event, extra = {}) {
    if (blocked() || !config.endpoint) return;
    const payload = JSON.stringify({ event, lang: config.lang, ...extra });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(config.endpoint, payload)) return;
      fetch(config.endpoint, { method: 'POST', body: payload, keepalive: true, credentials: 'omit', headers: { 'content-type': 'text/plain' } }).catch(() => {});
    } catch {}
  }
  const pageEvent = config.kind === 'guide' ? 'guide_view' : 'page_view';
  send(pageEvent, { kind: config.kind, ...(config.slug ? { slug: config.slug } : {}) });
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target.closest('[data-metric]') : null;
    if (target) send(target.dataset.metric, { slug: target.dataset.metricSlug });
  });
  window.addEventListener('elyvan:metric', event => {
    const detail = event.detail || {};
    if (typeof detail.event === 'string') send(detail.event, detail.slug ? { slug: detail.slug } : {});
  });
  // Estado do feedback só em memória: não é guardado nem associado a ninguém.
  document.querySelectorAll('[data-metrics-feedback]').forEach(button => {
    button.addEventListener('click', () => {
      send('feedback', { slug: config.slug, value: button.dataset.metricsFeedback });
      document.querySelectorAll('[data-metrics-feedback]').forEach(other => { other.disabled = true; });
      const thanks = document.querySelector('[data-metrics-thanks]');
      if (thanks) thanks.hidden = false;
    });
  });
})();
