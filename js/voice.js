// Speaks an answer: your own recording if there is one, otherwise the phone's built-in voice.
let audio, ctx, raf, token = 0;
const LETTER = { a: 'aa', e: 'E', i: 'E', y: 'E', o: 'O', u: 'U', w: 'U', q: 'U', m: 'PP', b: 'PP', p: 'PP', f: 'FF', v: 'FF', s: 'SS', z: 'SS', c: 'SS', j: 'SS', t: 'SS', d: 'SS', n: 'SS', l: 'E', r: 'O', h: 'aa', k: 'aa', g: 'aa' };
const fromText = (text, at) => { const c = (text[Math.floor(at)] || ' ').toLowerCase(), k = LETTER[c]; return k ? { [k]: 1 } : {}; };
function fromSound(an, f) { // loudness by pitch band tells open, round and hissing sounds apart
  an.getByteFrequencyData(f); const hz = an.context.sampleRate / an.fftSize, band = (a, b) => { let s = 0, n = 0; for (let i = Math.round(a / hz); i < b / hz && i < f.length; i++) { s += f[i]; n++; } return n ? s / n / 255 : 0; }, lo = band(180, 480), md = band(550, 1050), up = band(1500, 2700), hi = band(4200, 8000), sum = lo + md + up + .001;
  const r = { aa: Math.max(0, md / sum * 2.6 - .35), E: Math.max(0, up / sum * 2.6 - .45), O: Math.max(0, (lo + md * .5) / sum * 1.5 - .62), U: Math.max(0, lo / sum * 2.1 - .85), SS: Math.max(0, hi / (sum) * 2.2 - .5), FF: 0, PP: sum < .35 ? .7 : 0 }; for (const k in r) r[k] = Math.min(1, r[k]); return r;
}
export function stop() { token++; cancelAnimationFrame(raf); audio?.pause(); audio = null; try { speechSynthesis.cancel(); } catch { /* no speech engine */ } }
export function speak({ text, src, lang = 'en-IN', pitch = 1, level = () => {}, done = () => {} }) {
  stop(); const me = token, end = () => { if (me !== token) return; token++; cancelAnimationFrame(raf); level(0); done(); };
  if (src) {
    audio = new Audio(src); audio.onended = audio.onerror = end; const t0 = performance.now(); let an, buf, fr;
    try { ctx ??= new AudioContext(); ctx.resume(); const s = ctx.createMediaElementSource(audio); an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .45; buf = new Uint8Array(1024); fr = new Uint8Array(512); s.connect(an); an.connect(ctx.destination); } catch { an = null; }
    const f = () => { if (me !== token) return; let v = .5 + .4 * Math.sin((performance.now() - t0) / 90), shp = fromText(text || '', (audio?.currentTime || 0) * 14); if (an) { shp = fromSound(an, fr); an.getByteTimeDomainData(buf); v = 0; for (const b of buf) v = Math.max(v, Math.abs(b - 128) / 60); } level(Math.min(1, v), shp, audio ? audio.currentTime / (audio.duration || 1) : 0); raf = requestAnimationFrame(f); }; f();
    audio.play().catch(end); return;
  }
  const secs = Math.max(2.5, text.split(/\s+/).length / 2.5), t0 = performance.now(); let spoke = false, ch = 0, ct = performance.now();
  const f = () => { if (me !== token) return; const t = (performance.now() - t0) / 1000; { const p = ch + (performance.now() - ct) / 1000 * 14.5, s = fromText(text, p); level(Object.keys(s).length ? .5 + .3 * Math.abs(Math.sin(t * 3.1)) : .06, s, Math.min(1, p / text.length)); } if (!spoke && t > secs) return end(); if (t > secs * 4) return end(); raf = requestAnimationFrame(f); }; f();
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.pitch = pitch; u.rate = 1; const v = speechSynthesis.getVoices(), low = pitch < 1, want = v.filter(x => x.lang.replace('_', '-').toLowerCase().startsWith(lang.toLowerCase())).concat(v.filter(x => x.lang.slice(0, 2) === lang.slice(0, 2)));
    u.voice = (low && want.find(x => /male|ravi|prabhat|daniel|david|hemant/i.test(x.name) && !/female/i.test(x.name))) || want[0] || null; u.onstart = () => { spoke = true; ct = performance.now(); }; u.onboundary = e => { ch = e.charIndex; ct = performance.now(); }; u.onend = end; u.onerror = () => { spoke = false; }; speechSynthesis.speak(u);
  } catch { /* captions still show */ }
}
// Any recording or audio file -> small mono WAV that plays on every phone
export async function toWav(blob, max = 45) {
  ctx ??= new AudioContext(); const b = await ctx.decodeAudioData(await blob.arrayBuffer()), rate = 16000, n = Math.floor(Math.min(max, b.duration) * rate), off = new OfflineAudioContext(1, n, rate), s = off.createBufferSource(); s.buffer = b; s.connect(off.destination); s.start();
  const d = (await off.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + n * 2)), str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); let pk = .05; for (const x of d) pk = Math.max(pk, Math.abs(x));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, d[i] / pk * .92 * 32767, true); return new Blob([v.buffer], { type: 'audio/wav' });
}
export async function record() {
  const st = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(st), parts = []; r.ondataavailable = e => parts.push(e.data); r.start();
  return { stop: () => new Promise(ok => { r.onstop = () => { st.getTracks().forEach(t => t.stop()); ok(new Blob(parts, { type: r.mimeType })); }; r.stop(); }) };
}
