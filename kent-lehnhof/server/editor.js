// Kent's editing page (/edit): sign-in, saving, photos, and showing his changes on the live site.
// Called by worker.js. How it works: HOW-EDITING-WORKS.md
import { blocks, isLink, photo, rich } from '../render.js';

const PAGES = { '/': 'home', '/about': 'about', '/library': 'library', '/visits': 'visits', '/contact': 'contact', '/cv': 'cv', '/understanding-shakespeares-plays': 'book', '/teachers': 'teachers' };
// The lists Kent can add to. Must match data-items and data-kind in the pages.
const LISTS = { 'home.news': 'text', 'about.honors': 'line', 'about.interviews': 'link', 'visits.prices': 'price', 'book.inside': 'line', 'book.formats': 'line',
  'cv.positions': 'line', 'cv.books': 'line', 'cv.coverage': 'link', 'cv.collections': 'line', 'cv.articles': 'line', 'cv.reprints': 'line', 'cv.reviews': 'line', 'cv.nonfiction': 'line' };
const MINUTE = 60e3, DAY = 864e5, SESSION_DAYS = 30;

export const isEditable = path => Object.hasOwn(PAGES, path);

const json = (status, body, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const fail = (status, error) => json(status, { ok: false, error });
const random = bytes => [...crypto.getRandomValues(new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
const hash = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
const cookie = (request, name) => (request.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1) || '';
const setCookie = (name, value, seconds) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`;
const editors = env => (env.EDITORS || '').toLowerCase().split(',').map(e => e.trim()).filter(Boolean);

let ready;
const setUp = db => ready ??= db.batch([
  `CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, data TEXT NOT NULL, editor TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', saved_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS versions_page ON versions (page, id)`,
  `CREATE TABLE IF NOT EXISTS codes (start TEXT PRIMARY KEY, email TEXT NOT NULL, code TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, sent_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL)`,
].map(sql => db.prepare(sql))).catch(error => { ready = undefined; throw error; });

// ---------- The live site ----------

const latest = (db, page) => db.prepare('SELECT id, data FROM versions WHERE page = ? ORDER BY id DESC LIMIT 1').bind(page).first();

export async function showPage(request, env) {
  const page = PAGES[new URL(request.url).pathname];
  let data;
  try {
    const row = env.SITE_DB && await latest(env.SITE_DB, page);
    if (row) data = JSON.parse(row.data);
  } catch (error) {
    if (!/no such table/.test(error.message)) console.error('Editor: showing the original page.', error.message);
  }
  if (!data || !Object.values(data).some(part => Object.keys(part).length)) return env.ASSETS.fetch(request);

  const headers = new Headers(request.headers);
  for (const h of ['If-None-Match', 'If-Modified-Since', 'Range']) headers.delete(h);
  const original = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers }));
  if (original.status !== 200) return original;
  const res = new Response(original.body, original);
  res.headers.delete('ETag');
  res.headers.delete('Last-Modified');
  return new HTMLRewriter()
    .on('[data-edit]', { element(el) {
      const text = data.text?.[el.getAttribute('data-edit')];
      if (text === undefined) return;
      if (text) el.setInnerContent(rich(text), { html: true }); else el.setAttribute('hidden', '');
    } })
    .on('img[data-photo]', { element(el) {
      const p = data.photo?.[el.getAttribute('data-photo')];
      if (!p) return;
      el.setAttribute('alt', p.alt);
      if (!p.id) return;
      const u = photo(p);
      el.setAttribute('src', u.large); el.setAttribute('srcset', u.set); el.setAttribute('sizes', el.getAttribute('data-sizes') || '18rem');
      el.setAttribute('width', String(p.w)); el.setAttribute('height', String(p.h));
    } })
    .on('[data-blocks]', { element(el) {
      const list = data.blocks?.[el.getAttribute('data-blocks')];
      if (list?.length) el.removeAttribute('hidden'); else if (list) el.setAttribute('hidden', '');
    } })
    .on('[data-items]', { element(el) {
      const list = data.blocks?.[el.getAttribute('data-items')];
      if (list?.length) el.setInnerContent(blocks(el.getAttribute('data-kind'), list), { html: true });
    } })
    .transform(res);
}

export async function showPhoto(request, env, ctx) {
  const name = new URL(request.url).pathname.match(/^\/photos\/([0-9a-f]{20}-[sml])\.jpg$/)?.[1];
  if (!name || !env.PHOTOS) return new Response('Not found', { status: 404 });
  const cached = await caches.default.match(request);
  if (cached) return cached;
  const body = await env.PHOTOS.get(name, 'stream');
  if (!body) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const res = new Response(body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } });
  if (request.method === 'GET') ctx.waitUntil(caches.default.put(request, res.clone()));
  return res;
}

// ---------- Checking what gets saved ----------

const bad = message => { throw Object.assign(new Error(message), { user: true }); };
const text = (value, max, what) => {
  if (typeof value !== 'string') bad(`${what} is missing`);
  const clean = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (clean.length > max) bad(`${what} is too long. The limit is ${max} characters.`);
  return clean;
};
const size = n => Number.isInteger(n) && n > 0 && n <= 6000 ? n : bad('A photo has a wrong size');
function onePhoto(p) {
  if (!p || typeof p !== 'object') bad('A photo is missing');
  const out = { alt: text(p.alt ?? '', 400, 'The photo description') };
  if (typeof p.id === 'string') {
    if (!/^[0-9a-f]{20}$/.test(p.id) || !Array.isArray(p.s) || p.s.length !== 3) bad('A photo did not upload correctly');
    return { ...out, id: p.id, s: p.s.map(size), w: size(p.w), h: size(p.h) };
  }
  return out;
}
export function check(page, data) {
  if (!data || typeof data !== 'object') bad('Nothing to save');
  const part = (name, each) => Object.fromEntries(Object.entries(data[name] ?? {}).map(([key, value]) => {
    if (!/^[a-z]+\.[a-z0-9-]{1,40}$/.test(key) || !key.startsWith(page + '.')) bad('That part of the page can’t be edited');
    return [key, each(value, key)];
  }));
  return {
    text: part('text', v => text(v, 3000, 'One of the texts')),
    photo: part('photo', onePhoto),
    blocks: part('blocks', (list, key) => {
      if (!Object.hasOwn(LISTS, key)) bad('That part of the page can’t be edited');
      if (!Array.isArray(list) || list.length > 40) bad('That section has too many items');
      const items = list.map(i => ({ a: text(i?.a ?? '', 2000, 'One of the texts'), b: text(i?.b ?? '', 6000, 'One of the texts') })).filter(i => i.a || i.b);
      if (LISTS[key] === 'link' && items.some(i => !i.a || !isLink(i.b))) bad('Each link needs a name and a full web address that starts with https://');
      return items;
    }),
  };
}

// ---------- Signing in and saving ----------

async function sendCode(data, env) {
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const start = random(24), code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e8).padStart(8, '0');
  const headers = { 'Set-Cookie': setCookie('__Host-edit-start', start, 600) };
  if (!editors(env).includes(email)) return json(200, { ok: true }, headers);

  const now = Date.now(), db = env.SITE_DB;
  await db.batch([db.prepare('DELETE FROM codes WHERE sent_at < ?').bind(now - DAY), db.prepare('DELETE FROM sessions WHERE expires < ?').bind(now)]);
  const sent = await db.prepare('SELECT COUNT(*) AS day, COALESCE(SUM(sent_at > ?), 0) AS hour FROM codes WHERE email = ?').bind(now - 60 * MINUTE, email).first();
  if (sent.hour >= 5 || sent.day >= 20) return fail(429, 'Too many codes were sent. Please wait an hour and try again.');
  await db.prepare('INSERT INTO codes (start, email, code, sent_at) VALUES (?, ?, ?, ?)').bind(await hash(start), email, await hash(start + code), now).run();
  try {
    await env.EMAIL.send({
      to: email,
      from: { email: env.FROM_EMAIL, name: 'Kent Lehnhof website' },
      subject: `${code.slice(0, 4)} ${code.slice(4)} is your website sign-in code`,
      text: `Your code to edit the website: ${code.slice(0, 4)} ${code.slice(4)}\n\nIt works for 10 minutes, in the browser where you asked for it.\n\nNobody will ever ask you for this code. If you didn't request it, ignore this email and nothing will change.`,
    });
  } catch (error) {
    console.error('Editor: code not sent.', error.message);
    return fail(502, 'The code couldn’t be emailed. Please try again in a few minutes.');
  }
  return json(200, { ok: true }, headers);
}

async function signIn(data, request, env) {
  const start = cookie(request, '__Host-edit-start'), code = String(data.code ?? '').replace(/\D/g, ''), db = env.SITE_DB;
  const wrong = () => fail(403, 'That code didn’t work. Check it, or ask for a new one.');
  if (!start || code.length !== 8) return wrong();
  const key = await hash(start);
  const row = await db.prepare('UPDATE codes SET tries = tries + 1 WHERE start = ? AND tries < 5 AND sent_at > ? RETURNING email, code').bind(key, Date.now() - 10 * MINUTE).first();
  if (!row || row.code !== await hash(start + code) || !editors(env).includes(row.email)) return wrong();
  const token = random(32);
  await db.batch([
    // Used up: it can't sign in again, but still counts toward the hourly limit
    db.prepare('UPDATE codes SET tries = 99 WHERE start = ?').bind(key),
    db.prepare('INSERT INTO sessions (token, email, expires) VALUES (?, ?, ?)').bind(await hash(token), row.email, Date.now() + SESSION_DAYS * DAY),
  ]);
  return json(200, { ok: true, email: row.email }, { 'Set-Cookie': setCookie('__Host-edit', token, SESSION_DAYS * 86400) });
}

async function whoIs(request, env) {
  const token = cookie(request, '__Host-edit');
  if (!token) return null;
  const row = await env.SITE_DB.prepare('SELECT email FROM sessions WHERE token = ? AND expires > ?').bind(await hash(token), Date.now()).first();
  return row && editors(env).includes(row.email) ? row.email : null;
}

async function uploadPhoto(request, env) {
  if (+request.headers.get('Content-Length') > 12e6) return fail(413, 'That photo is too large');
  const form = await request.formData(), files = ['s', 'm', 'l'].map(k => [k, form.get(k)]);
  const parts = [];
  for (const [k, file] of files) {
    if (!file || typeof file === 'string' || file.size > 5e6) return fail(400, 'That photo couldn’t be read');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return fail(400, 'That photo couldn’t be read');
    parts.push([k, bytes]);
  }
  const id = random(10);
  await Promise.all(parts.map(([k, bytes]) => env.PHOTOS.put(`${id}-${k}`, bytes)));
  return json(200, { ok: true, id });
}

export async function editor(request, env, tooMany) {
  if (request.method !== 'POST') return fail(405, 'Use POST');
  if (request.headers.get('Origin') !== new URL(request.url).origin) return fail(403, 'Wrong site');
  if (!env.SITE_DB || !env.PHOTOS || !env.EMAIL) return fail(503, 'Editing isn’t set up yet');
  const action = new URL(request.url).pathname.slice('/api/edit/'.length), db = env.SITE_DB;
  try {
    await setUp(db);
    if (action === 'photo') return await whoIs(request, env) ? await uploadPhoto(request, env) : fail(401, 'Please sign in again');

    const raw = await request.text();
    if (raw.length > 400000) return fail(413, 'That’s too much to save at once');
    let data;
    try { data = JSON.parse(raw || '{}'); } catch { return fail(400, 'Could not read that'); }
    if (!data || typeof data !== 'object') return fail(400, 'Could not read that');

    if (action === 'code') return await tooMany() ? fail(429, 'Too many tries. Please wait a minute and try again.') : await sendCode(data, env);
    if (action === 'sign-in') return await tooMany() ? fail(429, 'Too many tries. Please wait a minute and try again.') : await signIn(data, request, env);

    const email = await whoIs(request, env);
    if (!email) return fail(401, 'Please sign in again');
    if (action === 'sign-out') {
      await db.prepare('DELETE FROM sessions WHERE token = ?').bind(await hash(cookie(request, '__Host-edit'))).run();
      return json(200, { ok: true }, { 'Set-Cookie': setCookie('__Host-edit', '', 0) });
    }
    if (!Object.values(PAGES).includes(data.page)) return fail(400, 'Unknown page');
    if (action === 'page') {
      const now = await latest(db, data.page);
      const { results } = await db.prepare('SELECT id, editor, note, saved_at FROM versions WHERE page = ? ORDER BY id DESC LIMIT 50').bind(data.page).all();
      return json(200, { ok: true, email, version: now?.id ?? 0, data: now ? JSON.parse(now.data) : {}, history: results });
    }
    if (action === 'publish') {
      let content, note = '';
      if (data.restore === 0) { content = check(data.page, {}); note = 'Went back to the original page'; }
      else if (data.restore) {
        const old = await db.prepare('SELECT data, saved_at FROM versions WHERE id = ? AND page = ?').bind(data.restore, data.page).first();
        if (!old) return fail(404, 'That version wasn’t found');
        content = JSON.parse(old.data); note = `Went back to an earlier version`;
      } else content = check(data.page, data.data);
      // Saves only if nobody else published since this person opened the page
      const done = await db.prepare(
        `INSERT INTO versions (page, data, editor, note, saved_at) SELECT ?1, ?2, ?3, ?4, ?5
         WHERE COALESCE((SELECT MAX(id) FROM versions WHERE page = ?1), 0) = ?6`
      ).bind(data.page, JSON.stringify(content), email, note, Date.now(), Number(data.version) || 0).run();
      if (!done.meta.changes) return fail(409, 'Someone else published changes to this page while you were editing. Reload to see them.');
      return json(200, { ok: true });
    }
    return fail(404, 'Not found');
  } catch (error) {
    if (error.user) return fail(400, error.message);
    console.error('Editor:', error.message);
    return fail(500, 'Something went wrong. Your changes are still here, so please try again.');
  }
}
