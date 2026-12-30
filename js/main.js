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
Object.assign(I, { eye: '<path d="M2.8 12S6.2 5.8 12 5.800 21.200 12 21.200 12 17.800 18.200 12 18.200 2.800 12 2.800 12z"/><circle cx="12" cy="12" r="2.7"/>', send: '<path d="M20.500 3.500L3.500 10.200l6.700 3.600 3.600 6.700z"/><path d="M20.500 3.500L10.200 13.800"/>', home: '<path d="M4 11l8-6.800L20 11v7.300a1.700 1.700 0 0 1-1.700 1.700H5.700A1.700 1.700 0 0 1 4 18.300z"/>', user: '<circle cx="12" cy="8" r="3.700"/><path d="M4.800 20c.6-4 3.400-6 7.200-6s6.600 2 7.200 6"/>', plus: '<path d="M12 5.500v13M5.500 12h13"/>', chat: '<path d="M4.500 5.500h15v10.500h-8.200L7 19.700V16H4.500z"/><path d="M8.500 9.300h7M8.500 12.300h4.500"/>', look: '<path d="M12 3.800l1.900 5.300 5.300 1.900-5.300 1.900L12 18.200l-1.900-5.300L4.800 11l5.300-1.900z"/><path d="M18.500 16.500v4M16.500 18.500h4"/>', back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>', play: '<path d="M8.500 6v12l9.500-6z" fill="currentColor"/>', pen: '<path d="M4.500 19.500l.8-3.900L15.800 5.100a1.600 1.600 0 0 1 2.300 0l.8.8a1.600 1.600 0 0 1 0 2.300L8.400 18.700z"/>', mic: '<rect x="9" y="3.500" width="6" height="10.500" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v2.800"/>', film: '<rect x="3.500" y="6" width="11.500" height="12" rx="2.500"/><path d="M15 10.500l5.500-3v9l-5.500-3z"/>', search: '<circle cx="10.800" cy="10.800" r="6"/><path d="M15.300 15.300l4.700 4.700"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', trash: '<path d="M5.500 7.500h13M9.500 7.500V5h5v2.500M7 7.500l.8 12h8.400l.8-12"/>', shirt: '<path d="M8.500 4.500L3.500 7.500l2 4 2-1v9h9v-9l2 1 2-4-5-3a3.500 3.500 0 0 1-7 0z"/>', image: '<rect x="4" y="5" width="16" height="14" rx="3"/><circle cx="9" cy="10" r="1.600"/><path d="M4.500 17l5-4 3 2.300 3-2.800 4.300 4"/>' });
const LET = { facebook: 'f', linkedin: 'in', x: 'X' };
export const icon = n => { const s = el('span', { class: 'i' }); s.innerHTML = LET[n] ? `<b>${LET[n]}</b>` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || I.other}</svg>`; return s; };
let toastT; export const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 4200); };

export const app = { card: null, stage: null, img: {} }; // img: pictures already in memory, by what they are
const ACC = { real: '#ff6b1a', block: '#ff6b1a' };
export const accentOf = c => c.theme === 'holo' ? c.accent : ACC[c.theme];

const imageCanvas = async ref => { const im = new Image(); im.src = store.url(ref); await im.decode(); const c = canvas(im.naturalWidth, im.naturalHeight); c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0); return c; };
const pic = async (k, ref) => { const c = app.img[k]; if (c?.ref === ref) return c.canvas; const v = await imageCanvas(ref); app.img[k] = { ref, canvas: v }; return v; };
export async function source() { // what the stage needs to draw this card
  const c = app.card, a = c.avatar; if (c.glb && app.glbRef !== c.glb) { app.glb = await store.bytes(c.glb).catch(() => null); app.glbRef = c.glb; }
  const src = { mode: 'person', person: a.person, color: a.top || '', glb: c.glb ? app.glb : null };
  try {
    if (a.mode === 'film' && a.film) Object.assign(src, { mode: 'film', sheet: await pic('film', a.film), meta: a.filmMeta });
    else if (a.mode === 'photo' && a.sheet) Object.assign(src, { mode: 'photo', sheet: await pic('sheet', a.sheet), meta: { kind: a.kind, face: a.face } });
    else if (a.selfie && a.lm) src.face = { hair: a.hair && a.ownHair !== false ? { img: await pic('hair', a.hair), color: a.hairColor } : null, img: await pic('selfie', a.selfie), lm: Array.from({ length: a.lm.length / 3 }, (_, i) => a.lm.slice(i * 3, i * 3 + 3)) };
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
  st.setPads(document.body.classList.contains('editing') ? 6 : 26, document.body.classList.contains('editing') ? 8 : $('#dock').offsetHeight + 14);
  const kids = [...$('#social').children]; if (!st.ar) { const half = Math.ceil(kids.length / 2), l = st.project(-.72, 0, .2), r = st.project(.72, 0, .2), base = st.project(0, .34, 0).y, gap = document.body.classList.contains('editing') ? 39 : Math.min(58, Math.max(50, h * .075)); kids.forEach((k, i) => { const left = i < half, n = left ? i : i - half, x = left ? Math.max(28, l.x) : Math.min(st.w - 28, r.x); k.style.transform = `translate(${x - 23}px,${base - (left ? half : kids.length - half) * gap + n * gap + 8}px)${document.body.classList.contains('editing') ? ' scale(.72)' : ''}`; }); }
}
function say(o, btn) {
  const was = btn?.classList.contains('on'); hush(); if (was || (!o.a && !o.t)) return; const c = app.card, t = o.a || o.t;
  btn?.classList.add('on'); const parts = t.match(/[^.!?]+[.!?]*\s*/g) || [t], sum = parts.reduce((a, q) => a + q.length, 0); let shown = -1; const cap = p => { let a = 0, i = 0; while (i < parts.length - 1 && (a + parts[i].length) / sum <= p) a += parts[i++].length; if (i !== shown) { shown = i; $('#caption').textContent = parts[i].trim(); } }; cap(0); $('#caption').hidden = false; app.stage.talking = true; $('#hear .t').textContent = 'Stop'; layout();
  const v = o.clip && c.avatar.mode === 'film'; if (v) app.stage.playClip(store.url(o.clip), o.clipMeta).catch(() => {});
  speak({ text: t, src: o.audio ? store.url(o.audio) : '', lang: c.lang, pitch: c.pitch, level: (v, m, p) => { app.stage.level = v; app.stage.shape = m; if (p != null) cap(p); }, done: hush });
}
function hush() { stop(); app.stage.talking = false; app.stage.level = 0; app.stage.stopClip(); document.querySelectorAll('#qa .on').forEach(b => b.classList.remove('on')); $('#caption').hidden = true; $('#hear .t').textContent = 'Tap to hear me'; layout(); }
$('#hear').onclick = () => { if (app.stage.talking) return hush(); document.body.classList.add('asked'); say(app.card.intro); };

// ---- the greeting bubble follows the head
let hiT; function hello() { const b = $('#hi'), n = (app.card.name || '').trim().split(/\s+/)[0]; if (document.body.classList.contains('editing')) return; b.textContent = n ? `Hi, I'm ${n}!` : 'Hi there!'; b.classList.add('on'); const end = performance.now() + 3400; clearInterval(hiT); const f = () => { const p = app.stage.project(.16, (app.stage.topY || 1.8) - .10, 0); b.style.transform = `translate(${Math.min(app.stage.w - b.offsetWidth - 10, p.x + 14)}px,${p.y - 20}px)`; if (performance.now() > end || p.behind) { clearInterval(hiT); b.classList.remove('on'); } }; f(); hiT = setInterval(f, 33); }

// ---- save contact
async function vcard() {
  const c = app.card, x = s => String(s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n'), p = c.name.trim().split(/\s+/), last = p.length > 1 ? p.pop() : '', L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${x(last)};${x(p.join(' '))};;;`, `FN:${x(c.name)}`];
  if (c.company) L.push('ORG:' + x(c.company)); if (c.title) L.push('TITLE:' + x(c.title)); if (c.phone) L.push('TEL;TYPE=CELL:' + c.phone.replace(/[^\d+]/g, '')); if (c.email) L.push('EMAIL:' + x(c.email));
  for (const u of new Set([c.website, ...c.links.map(l => l.url)].map(safeUrl).filter(Boolean))) L.push('URL:' + u); if (live) L.push('NOTE:' + x('Hologram card: ' + store.link()));
  if (c.icon) try { const im = await imageCanvas(c.icon), k = canvas(320, 320), g = k.getContext('2d'); g.fillStyle = '#12201f'; g.fillRect(0, 0, 320, 320); g.drawImage(im, 0, 0, 320, 320); L.push(('PHOTO;ENCODING=b;TYPE=JPEG:' + k.toDataURL('image/jpeg', .82).split(',')[1]).match(/.{1,74}/g).join('\r\n ')); } catch { /* without photo */ }
  return new Blob([L.join('\r\n') + '\r\nEND:VCARD\r\n'], { type: 'text/vcard' });
}
$('#save').onclick = async () => {
  app.stage?.gesture('yes');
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
$('#share').onclick = async () => { app.stage?.gesture('open'); (await import('./editor.js')).openShare(); };
$('#gear').onclick = async () => (await import('./editor.js')).openEditor('home');
export const signIn = async () => (await import('./editor.js')).openSignIn();

(async () => {
  for (const [s, n] of [['#hear', 'sound'], ['#ar', 'camera'], ['#lock', 'open'], ['#share', 'share'], ['#gear', 'gear']]) $(s).prepend(icon(n));
  app.card = await store.load(); document.fonts?.load('800 40px Sora').catch(() => {});
  try { app.stage = new Stage($('#gl')); } catch (e) { console.error(e); $('#nogl').hidden = false; document.body.classList.add('ready'); return; }
  app.stage.onframe = () => clearTimeout(app.lt) || (app.lt = setTimeout(layout, 30)); app.stage.onscale = v => { $('#size').value = v; }; app.stage.ondrag = () => document.body.classList.add('spun'); app.stage.greetOn = app.card.greet !== false; app.stage.ongreet = hello;
  { let n = 0; const G = ['clap', 'open', 'yes', 'hello']; app.stage.ontap = () => { if (!app.stage.talking) app.stage.gesture(G[n++ % G.length]); }; }
  document.body.classList.toggle('owner', state.owner && (!framed || !live)); await Promise.race([document.fonts?.load('800 40px Sora'), new Promise(r => setTimeout(r, 900))]).catch(() => {});
  renderText(); await showFigure(); layout(); document.body.classList.add('ready');
  addEventListener('resize', () => setTimeout(layout, 60)); new ResizeObserver(layout).observe($('#dock'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && app.stage.ar) exitAR(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.stage.talking) hush(); });
  const route = () => { if (location.hash === '#edit' && (!framed || !live)) state.owner ? $('#gear').click() : live && signIn(); }; addEventListener('hashchange', () => { if (!live && location.hash === '#edit' && !state.owner) location.reload(); else route(); }); if (live && !state.exists && !framed) signIn(); else if (state.fresh && !live && location.hash !== '#edit') (await import('./editor.js')).openWelcome(); else route();
  if (live && 'serviceWorker' in navigator && !framed) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
