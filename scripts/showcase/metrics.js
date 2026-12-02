(() => {
  const OPT_OUT_KEY = 'metrics-opt-out';
  const config = JSON.parse(document.querySelector('#metrics-config').textContent);
  const optOutButton = document.querySelector('[data-metrics-optout]');
  const feedback = document.querySelectorAll('[data-metrics-feedback]');
  let optedOut = false;
  let answered = false;

  function blocked() {
    try {
      return optedOut || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1'
        || window.doNotTrack === '1' || localStorage.getItem(OPT_OUT_KEY) === '1';
    } catch { return true; }
  }

  function updateControls() {
    const off = blocked();
    optOutButton.hidden = off;
    const message = document.querySelector('[data-metrics-blocked]');
    if (message) message.hidden = !off;
    feedback.forEach(button => { button.disabled = off || answered; });
  }
  updateControls();
  optOutButton.addEventListener('click', () => {
    optedOut = true;
    try { localStorage.setItem(OPT_OUT_KEY, '1'); } catch {}
    updateControls();
  });
  window.addEventListener('storage', updateControls);

  function send(event, fields) {
    if (blocked()) return;
    try {
      fetch(config.endpoint, {
        method: 'POST', body: JSON.stringify({ event, lang: config.lang, ...fields }),
        keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
        mode: 'same-origin', redirect: 'error', headers: { 'content-type': 'text/plain' },
      }).catch(() => {});
    } catch {}
  }

  send(config.kind === 'guide' ? 'guide_view' : 'page_view', {
    kind: config.kind, ...(config.slug ? { slug: config.slug } : {}),
  });
  for (const action of document.querySelectorAll('[data-metric]')) {
    const { metric, metricSlug } = action.dataset;
    if (metric === 'demo_open' || metric === 'download_click') {
      action.addEventListener('click', () => send(metric, { slug: metricSlug }));
    }
  }
  if (config.kind === 'customizer') {
    window.addEventListener('elyvan:metric', event => {
      if (event.detail?.event === 'customizer_download') send('customizer_download', { slug: config.slug });
    });
  }
  for (const button of feedback) {
    const value = button.dataset.metricsFeedback;
    if (!['useful', 'not_useful', 'using_now'].includes(value)) continue;
    button.addEventListener('click', () => {
      if (blocked() || answered) return;
      send('feedback', { slug: config.slug, value });
      answered = true;
      updateControls();
      document.querySelector('[data-metrics-thanks]').hidden = false;
    });
  }
})();
