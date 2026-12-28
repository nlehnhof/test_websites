// Turns edited content into HTML. Used by the live site (server/editor.js) and by the preview on /edit,
// so what Kent sees while editing matches what visitors get.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// *stars* make italics, and a new line stays a new line. A little extra space follows an italic ? or !, which lean right.
export const rich = s => esc(s).replace(/\*([^*\n]+)\*/g, '<em>$1</em>').replace(/([?!]<\/em>) /g, '$1 \u2009').replace(/\n/g, '<br>');
// The reverse: reads the text back out of a page, for the editor
export const plain = el => {
  const c = el.cloneNode(true);
  for (const em of c.querySelectorAll('em')) em.replaceWith('*' + em.textContent + '*');
  for (const br of c.querySelectorAll('br')) br.replaceWith('\u0001');
  return c.textContent.replace(/\u2009/g, '').replace(/\s+/g, ' ').replace(/ ?\u0001 ?/g, '\n').trim();
};

const paras = s => String(s ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${rich(p)}</p>`).join('');
export const isLink = s => /^https:\/\/[^\s"'<>\\]+$/.test(s);

// An uploaded photo: {id, s: [widths], w, h, alt}
export const photo = p => ({ large: `/photos/${p.id}-l.jpg`, set: `/photos/${p.id}-s.jpg ${p.s[0]}w, /photos/${p.id}-m.jpg ${p.s[1]}w, /photos/${p.id}-l.jpg ${p.s[2]}w` });

// Repeating lists: each item has up to two parts, a and b
const KINDS = {
  price: i => `<div><dt>${rich(i.a)}</dt><dd>${rich(i.b)}</dd></div>`,
  line: i => `<p>${rich(i.a)}</p>`,
  link: i => `<p>${isLink(i.b) ? `<a href="${esc(i.b)}">${rich(i.a)}</a>` : rich(i.a)}</p>`,
  text: i => `<div>${i.a ? `<h3>${rich(i.a)}</h3>` : ''}${paras(i.b)}</div>`,
};
export const readBlocks = (kind, box) => [...box.children].map(c => {
  if (kind === 'price') return { a: plain(c.querySelector('dt')), b: plain(c.querySelector('dd')) };
  if (kind === 'line') return { a: plain(c), b: '' };
  if (kind === 'link') return { a: plain(c), b: c.querySelector('a')?.getAttribute('href') ?? '' };
  const h = c.querySelector('h3');
  return { a: h ? plain(h) : '', b: [...c.children].filter(e => e !== h).map(plain).join('\n\n') };
});
export const blocks = (kind, items) => items.map(KINDS[kind] || KINDS.text).join('\n');
