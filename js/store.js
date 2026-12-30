// Where the card lives. On your own server: api.php. Without a server (preview): this browser only.
const boot = JSON.parse(document.getElementById('boot')?.textContent || 'null');
export const live = !!boot, framed = (() => { try { return self !== top; } catch { return true; } })();
export const slug = boot?.slug || '', state = { owner: boot ? !!boot.owner : true, exists: boot ? !!boot.card : true };

export const LINKS = {
  youtube: ['YouTube', '#ff3b30', 'https://youtube.com/@yourname'], instagram: ['Instagram', '#e8467c', 'https://instagram.com/yourname'], facebook: ['Facebook', '#2d7bf4', 'https://facebook.com/yourname'],
  linkedin: ['LinkedIn', '#2b86d9', 'https://linkedin.com/in/yourname'], x: ['X', '#ffffff', 'https://x.com/yourname'], whatsapp: ['WhatsApp', '#2fd46b', 'https://wa.me/919800000000'],
  website: ['Website', '#7ff0e0', 'https://yoursite.com'], calendar: ['Book a call', '#ffb84d', 'https://cal.com/yourname'], other: ['Link', '#c9b8ff', 'https://']
};
export const guessLink = u => [[/youtu\.?be/i, 'youtube'], [/instagram/i, 'instagram'], [/facebook|fb\.com/i, 'facebook'], [/linkedin/i, 'linkedin'], [/(^|\/\/|www\.)(x|twitter)\.com/i, 'x'], [/wa\.me|whatsapp/i, 'whatsapp'], [/cal\.com|calendly/i, 'calendar']].find(([r]) => r.test(u))?.[1];
export const starter = {
  v: 1, theme: 'holo', accent: '#7ff0e0', name: 'Nirav Desai', tagline: '360 Inc. WebDesign', title: 'Founder', company: '360 Inc. WebDesign LLC', phone: '', email: '', website: 'https://wewant360.com', lang: 'en-IN', pitch: 1, greet: true,
  links: [{ type: 'youtube', url: 'https://www.youtube.com/@NiravCreatives' }, { type: 'website', url: 'https://wewant360.com' }],
  intro: { t: 'Hi, I am Nirav, from 360 Inc. WebDesign. Tap a question, or save my contact.' },
  qa: [{ q: 'What do you do?', a: 'I run 360 Inc. WebDesign, a digital agency in Ahmedabad. We build websites and web apps, set up Odoo ERP, and handle SEO and Google Ads.' }, { q: 'How can you help me?', a: 'Tell me what is slowing your business down. We can plan it, build it, and help people find it online.' }, { q: 'Where can I find you?', a: 'Visit wewant360.com, or tap any of the icons on this card.' }, { q: 'Where do I start?', a: 'Tap Save contact, then send me one line about your project.' }],
  avatar: { mode: 'person', person: 'sweater', top: '', selfie: '', hair: '', hairColor: null, ownHair: true, lm: null, sheet: '', kind: null, face: null, film: '', filmMeta: null }, glb: '', icon: ''
};
export const clone = o => JSON.parse(JSON.stringify(o));
const merge = c => { const s = clone(starter); if (!c) return s; const o = { ...s, ...c }; o.avatar = { ...s.avatar, ...c.avatar }; if (!c.avatar?.mode && c.avatar?.sheet && c.avatar.kind !== 'body') o.avatar.mode = 'photo'; if (c.qa) o.qa = [0, 1, 2, 3].map(i => c.qa[i] || { q: '', a: '' }); return o; };

// ---- preview storage
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('holocard', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (m, f) => { const d = await idb(); return new Promise((ok, no) => { const r = f(d.transaction('c', m).objectStore('c')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };

async function api(action, body, headers = {}, query = '') {
  const raw = body instanceof Blob, r = await fetch(`api.php?a=${action}&c=${encodeURIComponent(slug || body?.slug || '')}${query}`, { method: 'POST', credentials: 'same-origin', headers: { 'X-Holocard': '1', 'Content-Type': raw ? 'application/octet-stream' : 'application/json', ...headers }, body: raw ? body : JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({ error: 'The server gave an unexpected answer (' + r.status + ').' })); if (!r.ok || j.error) throw Object.assign(new Error(j.error || 'Something went wrong'), { status: r.status }); return j;
}
const dataURL = b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); });

export const store = {
  api,
  async load() { if (live) return merge(boot.card);
    // no server (GitHub Pages): visitors get card.json, and the owner edits at #edit in their own browser
    const pub = await fetch('card.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null); state.published = !!pub; state.owner = !pub || location.hash === '#edit' || !!window.claude?.use;
    if (!state.owner) return merge(pub); state.fresh = !pub; const mine = await tx('readonly', s => s.get('card')).catch(() => null); if (mine) state.fresh = false; return merge(mine || pub); },
  async save(card) { if (live) return api('save', card); try { await tx('readwrite', s => s.put(clone(card), 'card')); } catch { throw new Error('This browser does not allow saving here. Your changes stay until you close the page.'); } },
  async upload(kind, blob) { return live ? (await api('upload', blob, {}, '&kind=' + kind)).file : dataURL(blob); },
  url(ref) { return !ref ? '' : ref.startsWith('data:') ? ref : `media/${encodeURIComponent(slug)}/${encodeURIComponent(ref)}`; },
  async bytes(ref) { if (ref.startsWith('data:')) { const s = atob(ref.slice(ref.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; } const r = await fetch(this.url(ref)); if (!r.ok) throw new Error('File missing'); return r.arrayBuffer(); },
  link() { return live ? new URL('.', location.href).href + (boot.pretty ? slug : '?c=' + slug) : location.href.split('#')[0]; }
};
export const safeUrl = u => { try { const x = new URL(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : 'https://' + u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
