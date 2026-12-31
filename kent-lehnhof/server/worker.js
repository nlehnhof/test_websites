// Runs the parts of the site that need a server:
//   /api/contact   emails the Visits, Contact and Teachers forms to Kent
//   /edit          Kent's editing page (server/editor.js), and the pages he has changed
// Everything else is served straight from this folder.
// Settings are in wrangler.jsonc. There are no passwords or keys.
import { editor, isEditable, showPage, showPhoto } from './editor.js';

const FORMS = {
  contact: { name: [100, true], email: [254, true], message: [5000, true] },
  teachers: { name: [100, true], email: [254, true], school: [200, false] },
  visit: { name: [100, true], email: [254, true], organization: [200, true], date: [10, true], group: [6, false], place: [200, true], details: [5000, true] },
};
const LONG = ['message', 'details'];

const reply = (status, error) => Response.json(error ? { ok: false, error } : { ok: true }, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const validEmail = email => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email);
const oneLine = text => text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();
const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { dateStyle: 'full', timeZone: 'UTC' });

// Up to 5 tries a minute from one place
async function tooMany(request, env, what) {
  if (!env.LIMITER) return false;
  const { success } = await env.LIMITER.limit({ key: `${what}:${request.headers.get('CF-Connecting-IP') || 'unknown'}` });
  return !success;
}

async function form(request, env) {
  if (request.method !== 'POST') return reply(405, 'Use POST');
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403, 'Wrong site');
  let data;
  try {
    const raw = await request.text();
    if (raw.length > 20000) return reply(413, 'That message is too long.');
    data = JSON.parse(raw);
  } catch { return reply(400, 'Could not read the form'); }
  if (!data || typeof data !== 'object' || !Object.hasOwn(FORMS, data.form)) return reply(400, 'Could not read the form');
  if (data.website) return reply(200); // Hidden field that only bots fill in: look successful, send nothing.

  const f = {};
  for (const [field, [max, required]] of Object.entries(FORMS[data.form])) {
    const value = typeof data[field] === 'string' ? data[field].trim() : '';
    if (!value && required) return reply(400, 'Please fill in every required field.');
    if (value.length > max) return reply(400, 'One of the answers is too long.');
    f[field] = LONG.includes(field) ? value : oneLine(value);
  }
  if (!validEmail(f.email)) return reply(400, 'Please check the email address.');
  if (f.date && (!/^\d{4}-\d\d-\d\d$/.test(f.date) || isNaN(new Date(f.date)))) return reply(400, 'Please check the date.');
  if (await tooMany(request, env, 'form')) return reply(429, 'That was a lot of messages at once. Please wait a minute and try again.');

  const visit = data.form === 'visit', teacher = data.form === 'teachers';
  try {
    await env.EMAIL.send({
      to: env.TO_EMAIL,
      from: { email: env.FROM_EMAIL, name: 'Kent Lehnhof website' },
      replyTo: f.email,
      subject: visit ? `Visit request: ${f.organization}, ${f.date}` : teacher ? `Teacher sign-up: ${f.name}` : `Message from ${f.name}`,
      text: [
        `Name: ${f.name}`, `Email: ${f.email}`,
        ...(visit ? [`School or organization: ${f.organization}`, `Preferred date: ${longDate(f.date)}`, `Group size: ${f.group || '(Not given)'}`, `City, or online: ${f.place}`, '', 'What they would like Kent to talk about:'] : []),
        ...(visit ? [f.details] : teacher ? [`School: ${f.school || '(Not given)'}`, '', 'They signed up on the Teachers page to hear from you now and then about teaching Shakespeare, talks and school visits.'] : ['', f.message]),
        '', 'Reply to this email to answer them directly.',
      ].join('\n'),
    });
    return reply(200);
  } catch (error) {
    console.error('Form: email not sent.', error.code || '', error.message);
    return reply(502, 'Your message couldn’t be sent. Your text is still here, so please try again.');
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.hostname.startsWith('www.') && ['GET', 'HEAD'].includes(request.method)) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.href, 301);
    }
    if (isEditable(url.pathname) && ['GET', 'HEAD'].includes(request.method)) return showPage(request, env);
    if (url.pathname.startsWith('/photos/')) return showPhoto(request, env, ctx);
    if (url.pathname.startsWith('/api/edit/')) return editor(request, env, () => tooMany(request, env, 'edit'));
    if (url.pathname === '/api/contact') return form(request, env);
    return env.ASSETS.fetch(request);
  },
};
