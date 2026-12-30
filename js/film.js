// Real footage of you: a turn-around clip becomes a spin you can drag, talking clips become see-through video.
import * as T from '../vendor/three.module.min.js';
import { canvas, maskOf, refine, biggest, bounds, toBlob } from './photo.js';
import { HEIGHT } from './figure.js';

const once = (e, n, ms = 15000) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('This video could not be read. Try an MP4 from your camera.')), ms); e.addEventListener(n, () => { clearTimeout(t); ok(); }, { once: true }); });
async function open(file) {
  const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: URL.createObjectURL(file) }); v.load(); await once(v, 'loadeddata', 30000);
  if (!isFinite(v.duration)) { v.currentTime = 1e6; await once(v, 'seeked').catch(() => {}); } return v;
}
const seek = async (v, t) => { t = Math.min(Math.max(0, t), Math.max(0, v.duration - .04)); if (Math.abs(v.currentTime - t) < .001) return; const p = once(v, 'seeked'); v.currentTime = t; await p; };

// find the area you move in, so every frame is cut from the same window
async function scan(v, t0, t1) {
  const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), W = Math.round(v.videoWidth * k), H = Math.round(v.videoHeight * k), f = canvas(W, H), g = f.getContext('2d', { willReadFrequently: true }); let b = null; const hs = [];
  for (let i = 0; i < 6; i++) { await seek(v, t0 + (t1 - t0) * i / 6); g.drawImage(v, 0, 0, W, H); const m = await maskOf(f, 0, 0, W, H); biggest(m.a, W, H); const q = bounds(m.a, W, H); if (!q || q.w * q.h < W * H * .015) continue; hs.push(q.h); b = b ? { x: Math.min(b.x, q.x), y: Math.min(b.y, q.y), r: Math.max(b.r, q.x + q.w), b: Math.max(b.b, q.y + q.h) } : { x: q.x, y: q.y, r: q.x + q.w, b: q.y + q.h }; }
  if (!b) throw new Error('I could not see a person in this video. Stand in front of a plain wall in good light.');
  const px = (b.r - b.x) * .08 + 10, py = (b.b - b.y) * .03 + 8, x = Math.max(0, Math.floor(b.x - px)), y = Math.max(0, Math.floor(b.y - py)); return { f, g, W, H, x, y, w: Math.min(W, Math.ceil(b.r + px)) - x, h: Math.min(H, Math.ceil(b.b + py)) - y };
}
async function cut(v, s, t, cw, ch) { // one cut-out frame at cell size
  await seek(v, t); s.g.drawImage(v, 0, 0, s.W, s.H); const c = canvas(cw, ch), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(s.f, s.x, s.y, s.w, s.h, 0, 0, cw, ch);
  const m = await maskOf(c, 0, 0, cw, ch), im = g.getImageData(0, 0, cw, ch), a = refine(m.a, cw, ch, im.data); biggest(a, cw, ch); for (let i = 0; i < a.length; i++) im.data[i * 4 + 3] = a[i] * 255; return { im, b: bounds(a, cw, ch) };
}
const median = a => a.sort((p, q) => p - q)[a.length >> 1];

export async function makeSpin(file, say) {
  say('Watching your turn', 0); const v = await open(file), D = v.duration; if (D < 2.5) throw new Error('This clip is too short. Take about 10 seconds to turn once.'); const s = await scan(v, 0, D);
  const n = 60, ch = 680, cw = Math.min(340, Math.max(200, Math.round(ch * s.w / s.h / 2) * 2)), cols = Math.floor(4096 / cw), rows = Math.ceil(n / cols), at = canvas(cols * cw, rows * ch), g = at.getContext('2d'), tops = [], feet = [], mids = [];
  for (let i = 0; i < n; i++) { say('Cutting you out of the video', i / n); const r = await cut(v, s, D * i / n, cw, ch); if (r.b) { tops.push(r.b.y); feet.push(r.b.y + r.b.h); mids.push(r.b.x + r.b.w / 2); } g.putImageData(r.im, (i % cols) * cw, Math.floor(i / cols) * ch); }
  if (feet.length < n * .7) throw new Error('I lost you in part of this video. Keep your whole body in the picture.');
  return { blob: await toBlob(at, 'image/webp', .86), canvas: at, meta: { n, cols, rows, cw, ch, sx: cw / s.w * s.h / ch, top: median(tops), foot: median(feet), mid: median(mids) } };
}

export async function makeTalk(file, say) {
  say('Reading your video', 0); const v = await open(file), D = Math.min(v.duration, 25), s = await scan(v, 0, D), fps = 15, n = Math.max(1, Math.floor(D * fps)), ch = 640, cw = Math.min(480, Math.round(ch * s.w / s.h / 16) * 16) || 240;
  const M = await import('../vendor/mediabunny.mjs'), two = canvas(cw * 2, ch), g = two.getContext('2d'), tc = canvas(cw, ch), tg = tc.getContext('2d'), mc = canvas(cw, ch), mg = mc.getContext('2d'); let mp4 = true;
  const codec = await M.getFirstEncodableVideoCodec(['avc', 'vp8', 'vp9'], { width: cw * 2, height: ch }).catch(() => null); if (!codec) throw new Error('This browser cannot save video. Please use a recent Chrome or Safari.'); mp4 = codec === 'avc';
  const out = new M.Output({ format: mp4 ? new M.Mp4OutputFormat({ fastStart: 'in-memory' }) : new M.WebMOutputFormat(), target: new M.BufferTarget() }), src = new M.CanvasSource(two, { codec, bitrate: 1.7e6, keyFrameInterval: 2 }); out.addVideoTrack(src, { frameRate: fps }); await out.start(); let top = [], foot = [], mid = [];
  for (let i = 0; i < n; i++) { say('Cutting you out of the video', i / n); const r = await cut(v, s, i / fps, cw, ch); if (r.b) { top.push(r.b.y); foot.push(r.b.y + r.b.h); if (i < 20) mid.push(r.b.x + r.b.w / 2); }
    const m = mg.createImageData(cw, ch); for (let k = 0; k < r.im.data.length; k += 4) { m.data[k] = m.data[k + 1] = m.data[k + 2] = r.im.data[k + 3]; m.data[k + 3] = 255; } tg.putImageData(r.im, 0, 0); mg.putImageData(m, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, cw * 2, ch); g.drawImage(tc, 0, 0); g.drawImage(mc, cw, 0); await src.add(i / fps, 1 / fps); }
  await out.finalize(); return { blob: new Blob([out.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }), meta: { cw, ch, sx: cw / s.w * s.h / ch, top: median(top), foot: median(foot), mid: median(mid.length ? mid : [cw / 2]), secs: D } };
}

const VERT = 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
export class Film { // a flat screen that always faces you and shows the right frame
  constructor(sheet, m) {
    this.m = m; const t = this.tex = new T.CanvasTexture(sheet); t.colorSpace = T.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter;
    this.u = { a: { value: t }, c: { value: new T.Vector4(0, 0, 1 / m.cols, 1 / m.rows) }, w: { value: null }, on: { value: 0 } };
    this.root = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: this.u, transparent: true, vertexShader: VERT, fragmentShader: `uniform sampler2D a,w;uniform vec4 c;uniform float on;varying vec2 v;void main(){vec4 k;if(on>.5){vec2 q=clamp(v,.003,.997);k=vec4(texture2D(w,vec2(q.x*.5,q.y)).rgb,smoothstep(.12,.85,texture2D(w,vec2(q.x*.5+.5,q.y)).r));}else k=texture2D(a,vec2(c.x+(v.x*.99+.005)*c.z,1.-(c.y+(1.-v.y)*c.w)));if(k.a<.03)discard;gl_FragColor=vec4(pow(k.rgb,vec3(2.2)),k.a);
    #include <colorspace_fragment>
    }` })); this.root.frustumCulled = false; this.place(m); this.angle(0);
  }
  place(m) { const k = HEIGHT / (m.foot - m.top), w = m.cw * k / (m.sx || 1), h = m.ch * k; this.root.scale.set(w, h, 1); this.root.position.set((.5 - m.mid / m.cw) * w, h / 2 - (m.ch - m.foot) * k, 0); }
  angle(yaw) { const { n, cols, rows, dir = 1 } = this.m, i = ((Math.round(yaw / (Math.PI * 2) * n * dir) % n) + n) % n; this.u.c.value.set((i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows); }
  async play(url, m) { this.stop(); const v = this.v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, src: url }); await v.play(); if (this.v !== v) return; const t = this.vt = new T.VideoTexture(v); t.colorSpace = T.NoColorSpace; this.u.w.value = t; await new Promise(r => v.readyState >= 2 ? r() : v.addEventListener('loadeddata', r, { once: true })); if (this.v !== v) return; this.place(m); this.u.on.value = 1; }
  stop() { if (this.v) { this.v.pause(); this.v.removeAttribute('src'); this.v = null; } this.vt?.dispose(); this.vt = null; this.u.on.value = 0; this.place(this.m); }
  dispose() { this.stop(); this.tex.dispose(); }
}
