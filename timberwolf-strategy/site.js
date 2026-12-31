/* SETTINGS
   web3formsKey: paste the free key from web3forms.com to send the form without opening an email app.
   Update privacy.html at the same time (the wording is in README.md). */
const SETTINGS = { web3formsKey: '', email: 'n.lehnhof01@gmail.com' };

// "Would it pay for itself?"
const calc = document.getElementById('calc');
if (calc) {
  const out = calc.querySelector('output');
  const update = () => {
    const profit = Number(calc.profit.value);
    const fee = Number(calc.plan.value);
    if (!(profit > 0)) { out.textContent = 'Enter what you usually keep from one job after costs.'; return; }
    const jobs = Math.ceil((fee * 12) / profit);
    const year = '$' + (fee * 12).toLocaleString('en-US');
    if (jobs > 12) out.textContent = `A year costs ${year}. You’d need ${jobs} extra jobs to cover it, so I’d tell you not to hire me.`;
    else out.textContent = `A year costs ${year}. ${jobs === 1 ? 'One extra job' : jobs + ' extra jobs'} a year would cover it.`;
  };
  calc.addEventListener('input', update);
  calc.addEventListener('submit', event => event.preventDefault());
  update();
}

// Plan cards: the button names the chosen plan.
const plans = document.getElementById('plans');
if (plans) {
  const book = document.getElementById('book');
  const choose = () => {
    const plan = plans.elements.plan.value;
    book.textContent = `Schedule a call about ${plan}`;
  };
  plans.addEventListener('change', choose);
  plans.addEventListener('submit', event => event.preventDefault());
  choose();
}

const form = document.getElementById('check-form');
if (form) {
  const status = document.getElementById('status');
  const button = form.querySelector('button');
  const direct = Boolean(SETTINGS.web3formsKey);
  if (direct) {
    button.textContent = 'Ask for my free check';
    form.querySelector('.note').firstChild.textContent = 'I’ll reply by email. ';
  }

  const showError = (field, text) => {
    const box = document.getElementById(field.id + '-error');
    box.textContent = text;
    if (text) field.setAttribute('aria-invalid', 'true'); else field.removeAttribute('aria-invalid');
  };
  const check = field => {
    const value = field.value.trim();
    if (!value) return field.dataset.missing;
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Enter an email address like name@company.com.';
    return '';
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.website_url_2.value) return; // Hidden field that only spam bots fill in.
    const fields = [...form.querySelectorAll('[data-missing]')];
    fields.forEach(field => showError(field, check(field)));
    const wrong = fields.find(field => check(field));
    if (wrong) { wrong.focus(); return; }

    const value = name => form.elements[name].value.trim();
    const lines = [
      `Business: ${value('business')}`, `City: ${value('city')}`, `Website: ${value('site') || 'None given'}`,
      `Name: ${value('name')}`, `Email: ${value('email')}`, `Heard about you from: ${value('source') || 'Not given'}`,
    ];
    if (!direct) {
      location.href = `mailto:${SETTINGS.email}?subject=${encodeURIComponent('Free check for ' + value('business'))}&body=${encodeURIComponent(lines.join('\n'))}`;
      status.textContent = `Your email app should open with your answers filled in. Press send there to finish. If nothing opened, write to ${SETTINGS.email}.`;
      return;
    }
    button.disabled = true;
    status.textContent = 'Sending…';
    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ access_key: SETTINGS.web3formsKey, subject: 'Free check for ' + value('business'), email: value('email'), message: lines.join('\n') }),
      });
      if (!response.ok) throw new Error(response.status);
      form.reset();
      status.textContent = 'Sent. I’ll email you what I find.';
    } catch {
      status.textContent = `That didn’t send. Please email ${SETTINGS.email} instead.`;
    }
    button.disabled = false;
  });
}
