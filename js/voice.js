// Speaks an answer: your own recording if there is one, otherwise the phone's built-in voice.
let audio, ctx, raf, token = 0;
export function stop() { token++; cancelAnimationFrame(raf); audio?.pause(); audio = null; try { speechSynthesis.cancel(); } catch { /* no speech engine */ } }
export function speak({ text, src, lang = 'en-IN', pitch = 1, level = () => {}, done = () => {} }) {
  stop(); const me = token, end = () => { if (me !== token) return; token++; cancelAnimationFrame(raf); level(0); done(); };
  if (src) {
    audio = new Audio(src); audio.onended = audio.onerror = end; const t0 = performance.now(); let an, buf;
    try { ctx ??= new AudioContext(); ctx.resume(); const s = ctx.createMediaElementSource(audio); an = ctx.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(512); s.connect(an); an.connect(ctx.destination); } catch { an = null; }
    const f = () => { if (me !== token) return; let v = .5 + .4 * Math.sin((performance.now() - t0) / 90); if (an) { an.getByteTimeDomainData(buf); v = 0; for (const b of buf) v = Math.max(v, Math.abs(b - 128) / 60); } level(Math.min(1, v)); raf = requestAnimationFrame(f); }; f();
    audio.play().catch(end); return;
  }
  const secs = Math.max(2.5, text.split(/\s+/).length / 2.5), t0 = performance.now(); let spoke = false;
  const f = () => { if (me !== token) return; const t = (performance.now() - t0) / 1000; level(.45 + .4 * Math.sin(t * 13) * Math.sin(t * 3.1)); if (!spoke && t > secs) return end(); if (t > secs * 4) return end(); raf = requestAnimationFrame(f); }; f();
  try {
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.pitch = pitch; u.rate = 1; const v = speechSynthesis.getVoices(), low = pitch < 1, want = v.filter(x => x.lang.replace('_', '-').toLowerCase().startsWith(lang.toLowerCase())).concat(v.filter(x => x.lang.slice(0, 2) === lang.slice(0, 2)));
    u.voice = (low && want.find(x => /male|ravi|prabhat|daniel|david|hemant/i.test(x.name) && !/female/i.test(x.name))) || want[0] || null; u.onstart = () => { spoke = true; }; u.onend = end; u.onerror = () => { spoke = false; }; speechSynthesis.speak(u);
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
