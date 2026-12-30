// Turns a photo into a cut-out person. Everything here runs on the owner's own device.
export const TW = 512, TH = 1152, TOP = 8, SOLE = 1144;
const MP = new URL('../vendor/mp/', import.meta.url).href;

export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const c2d = c => c.getContext('2d', { willReadFrequently: true });

const script = src => new Promise((ok, no) => {
  if (document.querySelector(`script[src="${src}"]`)) return ok();
  const s = Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => no(new Error('Could not load ' + src)) });
  document.head.append(s);
});
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg)), ms))]);

let segP, faceP;
const seg = () => segP ??= (async () => {
  await script(MP + 'selfie_segmentation.js');
  const s = new window.SelfieSegmentation({ locateFile: f => MP + f });
  s.setOptions({ modelSelection: 0 });
  return s;
})();
const face = () => faceP ??= (async () => {
  await script(MP + 'face_detection.js');
  const s = new window.FaceDetection({ locateFile: f => MP + f });
  s.setOptions({ model: 'short', minDetectionConfidence: .4 });
  return s;
})();
const run = async (solver, image) => {
  const s = await solver();
  let out; s.onResults(r => { out = r; });
  await withTimeout(s.send({ image }), 90000, 'The photo tool took too long');
  return out;
};

export async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvas(img.naturalWidth * k, img.naturalHeight * k);
    c2d(c).drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

function crop(src, x, y, w, h, outW = w, outH = h) {
  const c = canvas(outW, outH); c2d(c).drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c;
}

// mask of a region, as a Float32Array at region resolution
export async function maskOf(src, x, y, w, h) {
  const r = await run(seg, crop(src, x, y, w, h, 512, 512));
  const m = canvas(w, h); const g = c2d(m); g.imageSmoothingQuality = 'high';
  g.drawImage(r.segmentationMask, 0, 0, m.width, m.height);
  const d = g.getImageData(0, 0, m.width, m.height).data, a = new Float32Array(m.width * m.height);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  return { a, w: m.width, h: m.height };
}

function box(src, w, h, r) { // mean filter
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0, n = 0; const k = y * w;
    for (let x = 0; x < r && x < w; x++) { s += src[k + x]; n++; }
    for (let x = 0; x < w; x++) {
      if (x + r < w) { s += src[k + x + r]; n++; }
      if (x - r - 1 >= 0) { s -= src[k + x - r - 1]; n--; }
      t[k + x] = s / n;
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let y = 0; y < r && y < h; y++) { s += t[y * w + x]; n++; }
    for (let y = 0; y < h; y++) {
      if (y + r < h) { s += t[(y + r) * w + x]; n++; }
      if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; }
      o[y * w + x] = s / n;
    }
  }
  return o;
}
// guided filter: snaps the coarse mask to real edges in the photo
export function refine(mask, w, h, rgba) {
  const n = w * h, I = new Float32Array(n), Ip = new Float32Array(n), II = new Float32Array(n), r = Math.max(4, Math.round(Math.max(w, h) / 110));
  for (let i = 0; i < n; i++) { I[i] = (rgba[i * 4] * .3 + rgba[i * 4 + 1] * .59 + rgba[i * 4 + 2] * .11) / 255; Ip[i] = I[i] * mask[i]; II[i] = I[i] * I[i]; }
  const mI = box(I, w, h, r), mp = box(mask, w, h, r), mIp = box(Ip, w, h, r), mII = box(II, w, h, r), a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + 2e-3); b[i] = mp[i] - a[i] * mI[i]; }
  const A = box(a, w, h, r), B = box(b, w, h, r), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = A[i] * I[i] + B[i]; const t = Math.min(1, Math.max(0, (v - .3) / .42)); o[i] = t * t * (3 - 2 * t); }
  return o;
}
// keep only the biggest connected shape (drops other people and stray bits)
export function biggest(a, w, h) {
  const lab = new Int32Array(w * h), st = new Int32Array(w * h); let best = 0, bestN = 0, id = 0;
  for (let i = 0; i < lab.length; i++) {
    if (lab[i] || a[i] < .5) continue;
    let n = 0, sp = 0; id++; st[sp++] = i; lab[i] = id;
    while (sp) {
      const p = st[--sp], x = p % w; n++;
      if (x && !lab[p - 1] && a[p - 1] >= .5) { lab[p - 1] = id; st[sp++] = p - 1; }
      if (x < w - 1 && !lab[p + 1] && a[p + 1] >= .5) { lab[p + 1] = id; st[sp++] = p + 1; }
      if (p >= w && !lab[p - w] && a[p - w] >= .5) { lab[p - w] = id; st[sp++] = p - w; }
      if (p < lab.length - w && !lab[p + w] && a[p + w] >= .5) { lab[p + w] = id; st[sp++] = p + w; }
    }
    if (n > bestN) { bestN = n; best = id; }
  }
  const near = box(Float32Array.from(lab, v => v === best ? 1 : 0), w, h, 3);
  for (let i = 0; i < a.length; i++) if (near[i] < .02) a[i] = 0;
  return bestN;
}
export function bounds(a, w, h, t = .5) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > t) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const alphaOf = c => { const d = c2d(c).getImageData(0, 0, c.width, c.height).data, a = new Float32Array(c.width * c.height); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255; return a; };

/** photo canvas -> { cut, kind:'full'|'bust', face:{x,y,w,h} } with face in cut pixels */
export async function analyse(photo, say = () => {}) {
  const W = photo.width, H = photo.height, g = c2d(photo), img = g.getImageData(0, 0, W, H);
  let a = alphaOf(photo), clear = 0;
  for (let i = 0; i < a.length; i++) if (a[i] < .1) clear++;
  if (clear / a.length < .04) { // a normal photo: remove the background
    say('Finding you in the photo');
    const m = await maskOf(photo, 0, 0, W, H), b = bounds(m.a, W, H);
    if (!b || b.w * b.h < W * H * .01) throw new Error('I could not find a person in this photo. Try one with better light and a plain background.');
    say('Cutting you out');
    const px = b.w * .12 + 12, py = b.h * .06 + 12, x = Math.max(0, Math.floor(b.x - px)), y = Math.max(0, Math.floor(b.y - py));
    const w = Math.min(W - x, Math.ceil(b.w + 2 * px)), h = Math.min(H - y, Math.ceil(b.h + 2 * py));
    const m2 = await maskOf(photo, x, y, w, h), sub = g.getImageData(x, y, w, h);
    const f = refine(m2.a, w, h, sub.data); biggest(f, w, h);
    a = new Float32Array(W * H);
    for (let j = 0; j < h; j++) a.set(f.subarray(j * w, j * w + w), (y + j) * W + x);
  } else biggest(a, W, H);
  for (let i = 0; i < a.length; i++) img.data[i * 4 + 3] = a[i] * 255;
  const b = bounds(a, W, H);
  if (!b) throw new Error('I could not separate you from the background. Try a plainer wall behind you.');
  const full = canvas(W, H); c2d(full).putImageData(img, 0, 0);
  const cut = crop(full, b.x, b.y, b.w, b.h);

  say('Finding your face');
  // look at the upper part of the person, on the original pixels
  let fb = null;
  const tries = [[0, 0, W, H]];
  if (b.h > b.w * 1.3) { const s = Math.min(W, H, b.w * 1.5, b.h * .5); tries.unshift([Math.max(0, Math.min(W - s, b.x + b.w / 2 - s / 2)), Math.max(0, b.y - s * .12), s, Math.min(s, H - Math.max(0, b.y - s * .12))]); }
  for (const [x, y, w, h] of tries) {
    const r = await run(face, crop(photo, x, y, w, h, 512, 512 * h / w)).catch(() => null);
    const d = r?.detections?.[0]?.boundingBox;
    if (d) { const fw = d.width * w, fh = d.height * h; fb = { x: x + d.xCenter * w - fw / 2 - b.x, y: y + d.yCenter * h - fh / 2 - b.y, w: fw, h: fh }; break; }
  }
  const found = !!fb;
  fb ??= b.h > b.w * 2 ? { x: b.w / 2 - b.h * .045, y: b.h * .04, w: b.h * .09, h: b.h * .09 } : { x: b.w * .3, y: b.h * .15, w: b.w * .4, h: b.w * .4 };
  const kind = b.h / fb.h > 5.6 && b.h > b.w * 1.45 ? 'full' : 'bust';
  return { cut, kind, face: fb, found };
}

// colour helpers
export const rgb = a => `rgb(${a.map(v => Math.round(v)).join(',')})`;
export const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const shade = (c, k) => { const a = typeof c === 'string' ? hex2(c) : c; return rgb(a.map(v => k < 0 ? v * (1 + k) : v + (255 - v) * k)); };
export function sample(c, x, y, w, h) { // median-ish colour of opaque pixels
  x = Math.max(0, Math.floor(x)); y = Math.max(0, Math.floor(y)); w = Math.min(c.width - x, Math.max(1, Math.floor(w))); h = Math.min(c.height - y, Math.max(1, Math.floor(h)));
  if (w < 1 || h < 1) return null;
  const d = c2d(c).getImageData(x, y, w, h).data, px = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
  if (px.length < 4) return null;
  px.sort((p, q) => p[0] + p[1] + p[2] - q[0] - q[1] - q[2]);
  const m = px.slice(px.length * .35, Math.ceil(px.length * .65));
  return [0, 1, 2].map(i => m.reduce((s, p) => s + p[i], 0) / m.length);
}

export const toBlob = (c, type = 'image/webp', q = .9) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not save the image')), type, q));

/** Fit a full-length cut-out, or a bust, on the standard figure sheet */
export function sheetFromPhoto(an) {
  const { cut, face: f, kind } = an, c = canvas(TW, TH), g = c2d(c); g.imageSmoothingQuality = 'high';
  const k = kind === 'full' ? Math.min((SOLE - TOP) / cut.height, (TW - 12) / cut.width) : Math.min((TW - 12) / cut.width, 700 / cut.height);
  const w = cut.width * k, h = cut.height * k, x = Math.max(6, Math.min(TW - 6 - w, TW / 2 - (kind === 'full' ? w / 2 : (f.x + f.w / 2) * k))), y = SOLE - h;
  g.drawImage(cut, x, y, w, h);
  if (kind !== 'full') { // soften the cut at the bottom
    g.globalCompositeOperation = 'destination-out'; const l = g.createLinearGradient(0, SOLE - 60, 0, SOLE); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = l; g.fillRect(0, SOLE - 60, TW, 70); g.globalCompositeOperation = 'source-over';
  }
  return { sheet: c, kind, face: { x: x + f.x * k, y: y + f.y * k, w: f.w * k, h: f.h * k } };
}
