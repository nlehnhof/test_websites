// Where form messages go: server/worker.js emails them to Kent.
// If this is empty, the forms say plainly that nothing was sent.
const FORM_ENDPOINT = "/api/contact";

const failed = "Your message wasn’t sent. Your text is still here, so please try again.";

const problems = {
  valueMissing: "Please fill this in.",
  typeMismatch: "Enter an email address like name@example.com.",
  rangeUnderflow: "Choose a date from today onward.",
  badInput: "Check this entry.",
};

for (const form of document.querySelectorAll("form")) {
  form.noValidate = true;
  const status = form.querySelector(".status");
  const button = form.querySelector("button");
  const fields = [...form.querySelectorAll("input:not([name=website]), textarea")];

  if (!FORM_ENDPOINT) status.textContent = "This form isn’t connected yet, so it can’t send messages.";

  const date = form.querySelector("[type=date]");
  if (date) {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    date.min = now.toISOString().slice(0, 10);
  }

  const check = (field) => {
    if (field.required && field.type !== "date") field.value = field.value.trimStart();
    const kind = Object.keys(problems).find((k) => field.validity[k]);
    form.querySelector(`#${field.id}-error`).textContent = kind ? problems[kind] : "";
    field.setAttribute("aria-invalid", String(Boolean(kind)));
    return !kind;
  };

  fields.forEach((field) =>
    field.addEventListener("input", () => {
      if (field.getAttribute("aria-invalid") === "true") check(field);
    })
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    const bad = fields.filter((field) => !check(field));
    if (bad.length) return bad[0].focus();
    if (form.elements.website.value) return; // Hidden field: only spam bots fill it in.

    if (!FORM_ENDPOINT) {
      status.textContent = "Nothing was sent. This form isn’t connected yet.";
      return;
    }

    button.disabled = true;
    status.textContent = "Sending...";
    try {
      const reply = await fetch(FORM_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: form.id, ...Object.fromEntries(new FormData(form)) }),
      });
      if (!reply.ok) {
        const { error } = await reply.json().catch(() => ({}));
        status.textContent = error || failed;
        button.disabled = false;
        return;
      }
      form.reset();
      status.textContent = form.dataset.sent;
    } catch {
      status.textContent = failed;
    }
    button.disabled = false;
  });
}
