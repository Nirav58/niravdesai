import { Stage } from './scene.js';
import { canvas } from './photo.js';
import { store, live, framed, state, LINKS, safeUrl } from './store.js';
import { speak, stop } from './voice.js';

export const $ = s => document.querySelector(s);
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k === 'class' ? e.className = v : k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v); e.append(...kids.filter(k => k != null)); return e; };
const I = { // simple line icons
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"/>', stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>', camera: '<path d="M4 8.5h3.2L8.8 6h6.4l1.6 2.5H20v10H4z"/><circle cx="12" cy="13.2" r="3.2"/>', lock: '<rect x="6" y="11" width="12" height="8.5" rx="2"/><path d="M8.7 11V8.3a3.3 3.3 0 0 1 6.6 0V11"/>', open: '<rect x="6" y="11" width="12" height="8.5" rx="2"/><path d="M8.7 11V8.3a3.3 3.3 0 0 1 6.3-1.3"/>', close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', gear: '<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>', share: '<path d="M12 15V4.5M8 8l4-3.8L16 8M6 12v7.5h12V12"/>', save: '<circle cx="10" cy="8.5" r="3.4"/><path d="M3.8 19.5c.5-3.6 3-5.4 6.2-5.4s5.7 1.8 6.2 5.4M18.5 7v6M15.5 10h6"/>',
  youtube: '<rect x="3.5" y="6" width="17" height="12" rx="3"/><path d="M10.5 9.5v5l4-2.5z" fill="currentColor"/>', instagram: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/>', website: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c5 5 5 11 0 16M12 4c-5 5-5 11 0 16"/>', whatsapp: '<path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18z"/><path d="M9.5 9.5c0 3 2 5 5 5"/>', calendar: '<rect x="4.5" y="6" width="15" height="13.5" rx="2"/><path d="M4.5 10.5h15M9 4v3.5M15 4v3.5"/>', other: '<path d="M10 14l4-4M9 10.5l-2 2a3.2 3.2 0 0 0 4.5 4.5l2-2M15 13.5l2-2A3.2 3.2 0 0 0 12.500 7l-2 2"/>'
};
const LET = { facebook: 'f', linkedin: 'in', x: 'X' };
export const icon = n => { const s = el('span', { class: 'i' }); s.innerHTML = LET[n] ? `<b>${LET[n]}</b>` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || I.other}</svg>`; return s; };
let toastT; export const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 4200); };

export const app = { card: null, stage: null, img: {} }; // img: pictures already in memory, by what they are
const ACC = { real: '#ff8a5c', block: '#ffd23f' };
export const accentOf = c => c.theme === 'holo' ? c.accent : ACC[c.theme];

const imageCanvas = async ref => { const im = new Image(); im.src = store.url(ref); await im.decode(); const c = canvas(im.naturalWidth, im.naturalHeight); c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0); return c; };
const pic = async (k, ref) => { const c = app.img[k]; if (c?.ref === ref) return c.canvas; const v = await imageCanvas(ref); app.img[k] = { ref, canvas: v }; return v; };
export async function source() { // what the stage needs to draw this card
  const c = app.card, a = c.avatar; if (c.glb && app.glbRef !== c.glb) { app.glb = await store.bytes(c.glb).catch(() => null); app.glbRef = c.glb; }
  const src = { mode: 'person', person: a.person, glb: c.glb ? app.glb : null };
  try {
    if (a.mode === 'film' && a.film) Object.assign(src, { mode: 'film', sheet: await pic('film', a.film), meta: a.filmMeta });
    else if (a.mode === 'photo' && a.sheet) Object.assign(src, { mode: 'photo', sheet: await pic('sheet', a.sheet), meta: { kind: a.kind, face: a.face } });
    else if (a.selfie && a.lm) src.face = { img: await pic('selfie', a.selfie), lm: Array.from({ length: a.lm.length / 3 }, (_, i) => a.lm.slice(i * 3, i * 3 + 3)) };
  } catch { src.mode = 'person'; }
  return src;
}
export async function showFigure({ animate = true } = {}) {
  const c = app.card; document.body.dataset.theme = c.theme; document.body.style.setProperty('--accent', accentOf(c)); $('meta[name=theme-color]').content = { holo: '#050808', real: '#d9cfc3', block: '#6fb9ea' }[c.theme];
  app.stage.setLabel(c.name || 'Your name', c.tagline, c.theme, c.accent); document.body.classList.add('busy');
  try { await app.stage.setFigure({ src: await source(), theme: c.theme, accent: accentOf(c), animate }); } catch (e) { console.warn(e); toast(e.message); } finally { document.body.classList.remove('busy'); }
  app.stage.frame();
}

export function renderText() {
  const c = app.card; document.title = c.name ? `${c.name} · ${c.tagline || 'Hologram card'}` : 'Hologram card';
  app.stage.setLabel(c.name || 'Your name', c.tagline, c.theme, c.accent);
  const s = $('#social'); s.replaceChildren(...c.links.filter(l => safeUrl(l.url)).slice(0, 8).map(l => { const k = LINKS[l.type] || LINKS.other; return el('a', { href: safeUrl(l.url), target: '_blank', rel: 'noopener', title: k[0], 'aria-label': k[0], style: `--c:${k[1]}` }, icon(l.type)); }));
  $('#qa').replaceChildren(...c.qa.filter(q => q.q.trim()).map(q => el('button', { type: 'button', onclick: e => say(q, e.currentTarget) }, q.q))); layout();
}
export function layout() {
  const st = app.stage, h = st.cv.parentElement.clientHeight; if (!h) return;
  st.setPads(document.body.classList.contains('editing') ? 12 : 26, $('#dock').offsetHeight + 14);
  const kids = [...$('#social').children]; if (!st.ar) { const half = Math.ceil(kids.length / 2), l = st.project(-.72, 0, .2), r = st.project(.72, 0, .2), base = st.project(0, .34, 0).y, gap = Math.min(58, Math.max(44, h * .075)); kids.forEach((k, i) => { const left = i < half, n = left ? i : i - half, x = left ? Math.max(28, l.x) : Math.min(st.w - 28, r.x); k.style.transform = `translate(${x - 23}px,${base - (left ? half : kids.length - half) * gap + n * gap + 8}px)`; }); }
}
function say(o, btn) {
  const was = btn?.classList.contains('on'); hush(); if (was || (!o.a && !o.t)) return; const c = app.card, t = o.a || o.t;
  btn?.classList.add('on'); $('#caption').textContent = t; $('#caption').hidden = false; app.stage.talking = true; $('#hear .t').textContent = 'Stop'; layout();
  const v = o.clip && c.avatar.mode === 'film'; if (v) app.stage.playClip(store.url(o.clip), o.clipMeta).catch(() => {});
  speak({ text: t, src: o.audio ? store.url(o.audio) : '', lang: c.lang, pitch: c.pitch, level: v => { app.stage.level = v; }, done: hush });
}
function hush() { stop(); app.stage.talking = false; app.stage.level = 0; app.stage.stopClip(); document.querySelectorAll('#qa .on').forEach(b => b.classList.remove('on')); $('#caption').hidden = true; $('#hear .t').textContent = 'Tap to hear me'; layout(); }
$('#hear').onclick = () => { if (app.stage.talking) return hush(); document.body.classList.add('asked'); say(app.card.intro); };

// ---- save contact
async function vcard() {
  const c = app.card, x = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n'), p = c.name.trim().split(/\s+/), last = p.length > 1 ? p.pop() : '', L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${x(last)};${x(p.join(' '))};;;`, `FN:${x(c.name)}`];
  if (c.company) L.push('ORG:' + x(c.company)); if (c.title) L.push('TITLE:' + x(c.title)); if (c.phone) L.push('TEL;TYPE=CELL:' + c.phone.replace(/[^\d+]/g, '')); if (c.email) L.push('EMAIL:' + x(c.email));
  for (const u of new Set([c.website, ...c.links.map(l => l.url)].map(safeUrl).filter(Boolean))) L.push('URL:' + u); if (live) L.push('NOTE:' + x('Hologram card: ' + store.link()));
  if (c.icon) try { const im = await imageCanvas(c.icon), k = canvas(320, 320), g = k.getContext('2d'); g.fillStyle = '#12201f'; g.fillRect(0, 0, 320, 320); g.drawImage(im, 0, 0, 320, 320); L.push(('PHOTO;ENCODING=b;TYPE=JPEG:' + k.toDataURL('image/jpeg', .82).split(',')[1]).match(/.{1,74}/g).join('\r\n ')); } catch { /* without photo */ }
  return new Blob([L.join('\r\n') + '\r\nEND:VCARD\r\n'], { type: 'text/vcard' });
}
$('#save').onclick = async () => {
  const b = await vcard(), f = (app.card.name || 'contact').replace(/[^\p{L}\p{N} _-]/gu, '').trim() + '.vcf';
  if (window.claude?.use) { const d = await claude.use('downloads'); if (!d) return toast('Saving a contact works on your own site. This preview cannot download here.'); try { await d.save({ filename: f, data: b }); } catch (e) { toast('The contact was not saved: ' + (e.message || 'declined')); } return; }
  const a = el('a', { href: URL.createObjectURL(b), download: f }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); toast('Open the downloaded contact to add it to your phone.');
};

// ---- camera mode
let stream, hinted; const vid = $('#cam');
const onOrient = e => { if (e.alpha == null) return; app.stage.orient(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0); };
$('#ar').onclick = async () => {
  if (app.stage.ar) return exitAR(); hush();
  try {
    if (window.claude?.use) await (await claude.use('permissions'))?.request(['camera', 'motion']).catch(() => {});
    const ask = window.DeviceOrientationEvent?.requestPermission; if (ask) await ask.call(DeviceOrientationEvent).catch(() => {});
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('insecure');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
  } catch (e) { return toast(!isSecureContext ? 'The camera needs an https:// address.' : 'The camera is not available here. Allow camera access and try again.'); }
  vid.srcObject = stream; vid.play().catch(() => {}); addEventListener('deviceorientation', onOrient); document.body.classList.add('ar', 'asked'); app.stage.startAR(); $('#size').value = app.stage.ar.scale; $('#ar .t').textContent = 'Exit'; arText(); layout();
};
function exitAR() { hush(); stream?.getTracks().forEach(t => t.stop()); vid.srcObject = null; removeEventListener('deviceorientation', onOrient); document.body.classList.remove('ar'); $('#ar .t').textContent = ''; app.stage.stopAR(); app.stage.dev = null; layout(); }
function arText() { const a = app.stage.ar; if (!a) return; const l = $('#lock'); l.querySelector('.t').textContent = a.locked ? 'Move me' : 'Lock me here'; l.classList.toggle('on', a.locked); l.querySelector('.i').replaceWith(icon(a.locked ? 'lock' : 'open')); $('#hint').textContent = a.locked ? (app.stage.dev ? 'Locked. Look around' : 'Locked in place') : 'Drag me onto your desk, then lock'; }
$('#lock').onclick = () => { app.stage.lock(!app.stage.ar.locked); arText(); };
$('#size').oninput = e => app.stage.setScale(+e.target.value);
setInterval(() => { const d = app.stage?.offscreen(); if (d) { $('#hint').textContent = `Turn ${{ left: 'left', right: 'right', up: 'up', down: 'down' }[d]} to find me`; hinted = true; } else if (hinted) { hinted = false; arText(); } }, 250);

// ---- share
$('#share').onclick = async () => (await import('./editor.js')).openShare();
$('#gear').onclick = async () => (await import('./editor.js')).openEditor();
export const signIn = async () => (await import('./editor.js')).openSignIn();

(async () => {
  for (const [s, n] of [['#hear', 'sound'], ['#ar', 'camera'], ['#lock', 'open'], ['#share', 'share'], ['#gear', 'gear']]) $(s).prepend(icon(n));
  app.card = await store.load(); document.fonts?.load('800 40px Sora').catch(() => {});
  try { app.stage = new Stage($('#gl')); } catch (e) { console.error(e); $('#nogl').hidden = false; document.body.classList.add('ready'); return; }
  app.stage.onframe = () => clearTimeout(app.lt) || (app.lt = setTimeout(layout, 30)); app.stage.onscale = v => { $('#size').value = v; }; app.stage.ondrag = () => document.body.classList.add('spun');
  document.body.classList.toggle('owner', state.owner && (!framed || !live)); await Promise.race([document.fonts?.load('800 40px Sora'), new Promise(r => setTimeout(r, 900))]).catch(() => {});
  renderText(); await showFigure(); layout(); document.body.classList.add('ready');
  addEventListener('resize', () => setTimeout(layout, 60)); new ResizeObserver(layout).observe($('#dock'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && app.stage.ar) exitAR(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.stage.talking) hush(); });
  const route = () => { if (location.hash === '#edit' && !framed && live) state.owner ? $('#gear').click() : signIn(); }; addEventListener('hashchange', () => { if (!live && location.hash === '#edit' && !state.owner) location.reload(); else route(); }); if (live && !state.exists && !framed) signIn(); else route();
  if (live && 'serviceWorker' in navigator && !framed) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
