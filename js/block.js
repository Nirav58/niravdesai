// The block look: your own front, side and back, rebuilt from cubes with crisp pixels.
import * as T from '../vendor/three.module.min.js';
import { canvas, shade } from './photo.js';

// average the see-through picture down to n x m pixels, then tidy the colours
function pixels(src, x, y, w, h, n, m, { fill = [90, 80, 75], punch = 1.12, flip = false, levels = 26, sharp = .5, bright = true } = {}) {
  const s = src.getContext('2d', { willReadFrequently: true }).getImageData(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), W = s.width, H = s.height, o = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { let r = 0, g = 0, b = 0, k = 0; for (let yy = Math.floor(j * H / m); yy < Math.max(Math.floor(j * H / m) + 1, (j + 1) * H / m); yy++) for (let xx = Math.floor(i * W / n); xx < Math.max(Math.floor(i * W / n) + 1, (i + 1) * W / n); xx++) { const q = (Math.min(H - 1, yy) * W + Math.min(W - 1, xx)) * 4; if (s.data[q + 3] > 150) { r += s.data[q]; g += s.data[q + 1]; b += s.data[q + 2]; k++; } } o.push(k ? [r / k, g / k, b / k] : null); }
  for (let pass = 0; pass < 24; pass++) for (let i = 0; i < o.length; i++) if (!o[i]) { const x2 = i % n, nb = [x2 && o[i - 1], x2 < n - 1 && o[i + 1], o[i - n], o[i + n]].filter(Boolean); if (nb.length) o[i] = nb[0].slice(); }
  const have = o.filter(Boolean), ml = have.reduce((a, q) => a + (q[0] + q[1] + q[2]) / 3, 0) / (have.length || 1), dim = Math.min(1, 122 / Math.max(1, ml)) ** .8;
  const raw = o.map(p => (p || fill).map(q => bright ? q : q * dim)), soft = raw.map((p, i) => [0, 1, 2].map(k => { let s2 = 0, q = 0; for (let j = -1; j <= 1; j++) for (let e = -1; e <= 1; e++) { const X = i % n + e, Y2 = Math.floor(i / n) + j; if (X < 0 || Y2 < 0 || X >= n || Y2 >= m) continue; s2 += raw[Y2 * n + X][k]; q++; } return s2 / q; }));
  const c = canvas(n, m), g = c.getContext('2d', { willReadFrequently: true }); raw.forEach((p0, i) => { const p = p0.map((v, k) => v + (v - soft[i][k]) * sharp); const l = (p[0] + p[1] + p[2]) / 3, v = p.map(q => { q = l + (q - l) * 1.18; q = (q - 110) * punch + 116; return Math.min(255, Math.max(0, Math.round(q / levels * 2) * levels / 2)); }); g.fillStyle = `rgb(${v})`; g.fillRect(flip ? n - 1 - i % n : i % n, Math.floor(i / n), 1, 1); }); return c;
}
const avg = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, a = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) a[k] += d[i + k]; return a.map(v => v / (d.length / 4)); };
let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const noise = (col, n, m, amt = .09) => { const c = canvas(n, m), g = c.getContext('2d', { willReadFrequently: true }); for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { g.fillStyle = shade(col, (rnd() - .5) * 2 * amt); g.fillRect(x, y, 1, 1); } return c; };
const mat = c => { const t = new T.CanvasTexture(c); t.magFilter = T.NearestFilter; t.minFilter = T.LinearMipmapLinearFilter; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return new T.MeshStandardMaterial({ map: t, roughness: .88 }); };

/** views: {front, back, side} canvases, b: figure box {x,y,w,h} in front view, f: body landmarks as fractions of height */
export function buildBlock({ front, back, side }, b, bb, sb, f) {
  const Y = v => b.y + b.h * v, cx = f.cx, H = b.h, hw = f.head * H; // hw: head half width
  const head = pixels(front, cx - hw, Y(0), hw * 2, H * f.chin, 18, 18, { punch: 1.2, levels: 16, sharp: 1.5, bright: false }), hb = back && pixels(back, bb.cx - hw, bb.y, hw * 2, bb.h * f.chin, 8, 8), hs = side && pixels(side, sb.cx - hw * 1.05, sb.y, hw * 2.1, sb.h * f.chin, 8, 8);
  const hair = avg(pixels(front, cx - hw * .5, Y(.004), hw, H * .02, 4, 2, { punch: 1 })), skin = avg(pixels(front, cx - hw * .45, Y(f.chin * .62), hw * .9, H * f.chin * .16, 4, 2, { punch: 1 }));
  const tw = f.torso * H, t0 = f.chin + .025, t1 = f.hip, chest = pixels(front, cx - tw, Y(t0), tw * 2, H * (t1 - t0), 16, 20, { levels: 16 }), rear = back ? pixels(back, bb.cx - tw, bb.y + bb.h * t0, tw * 2, bb.h * (t1 - t0), 16, 20, { levels: 16 }) : noise(avg(chest), 16, 20);
  const lw = tw * .92, legs = [0, 1].map(i => pixels(front, cx - lw + i * lw, Y(t1), lw, H * (.955 - t1), 8, 16, { levels: 14 })), lb = back ? [1, 0].map(i => pixels(back, bb.cx - lw + i * lw, bb.y + bb.h * t1, lw, bb.h * (.955 - t1), 8, 16, { levels: 14 })) : legs;
  const shoe = avg(pixels(front, cx - lw, Y(.962), lw * 2, H * .03, 6, 1, { punch: 1 })), aw = f.arm * H, arm = s => pixels(front, cx + s * (tw + aw * .5) - aw * .5, Y(t0 + .03), aw, H * .30, 6, 14, { levels: 14, fill: avg(chest) }), arms = [arm(-1), arm(1)];
  const top = noise(hair, 8, 8), sideM = pixelsOr(hs, hair, skin), geo = (w, h, d) => new T.BoxGeometry(w, h, d), root = new T.Group(), P = {};
  const box = (w, h, d, m, x, y, z = 0) => { const q = new T.Mesh(geo(w, h, d), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; return q; };
  const flip = c => { const o = canvas(c.width, c.height), g = o.getContext('2d', { willReadFrequently: true }); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return o; };
  const L = (i, s) => { const p = new T.Group(); p.position.set(s * .128, .66, 0); const c = avg(legs[i]), sd = mat(noise(c, 8, 16, .12)); p.add(box(.25, .58, .25, [sd, sd, sd, sd, mat(legs[i]), mat(lb[i])], 0, -.29), box(.256, .085, .32, mat(noise(shoe, 6, 3, .1)), 0, -.6175, .032)); root.add(p); return p; };
  P.legL = L(0, -1); P.legR = L(1, 1); const tor = P.torso = new T.Group(); tor.position.y = .66; root.add(tor); const ts = mat(noise(avg(chest), 8, 20, .12)); tor.add(box(.51, .62, .27, [ts, ts, ts, ts, mat(chest), mat(rear)], 0, .31));
  for (const [n, s, i] of [['armL', -1, 0], ['armR', 1, 1]]) { const p = new T.Group(); p.position.set(s * .355, .56, 0); const a = arms[i], up = canvas(6, 8), lo = canvas(6, 6); up.getContext('2d').drawImage(a, 0, 0, 6, 8, 0, 0, 6, 8); lo.getContext('2d').drawImage(a, 0, 8, 6, 6, 0, 0, 6, 6); const c = avg(up); p.add(box(.198, .33, .24, [mat(noise(c, 6, 8, .12)), mat(noise(c, 6, 8, .12)), mat(noise(c, 6, 6)), mat(noise(c, 6, 6)), mat(up), mat(flip(up))], 0, -.125)); const e = new T.Group(); e.position.y = -.27; const c2 = avg(lo), z2 = mat(noise(c2, 6, 6, .12)); e.add(box(.194, .21, .235, [z2, z2, z2, z2, mat(lo), mat(lo)], 0, -.105), box(.19, .115, .23, mat(noise(skin, 5, 4, .05)), 0, -.267)); p.add(e); tor.add(p); P[n] = p; P[n + 'e'] = e; }
  const hd = P.head = new T.Group(); hd.position.y = .62; const jaw = mat(noise(skin, 8, 8, .05)); hd.add(box(.52, .52, .5, [mat(sideM), mat(flip(sideM)), mat(top), jaw, mat(head), mat(hb || top)], 0, .26));
  const cap = box(.548, .15, .528, mat(noise(hair, 10, 4, .13)), 0, .462, -.006); hd.add(cap); const nape = box(.546, .27, .16, mat(noise(hair, 10, 6, .13)), 0, .32, -.19); hd.add(nape); if (f.bare) { cap.visible = nape.visible = false; } tor.add(hd);
  root.userData = { P, top: 1.8 }; return root;
}
function pixelsOr(c, hair, skin) { if (c) return c; const o = canvas(8, 8), g = o.getContext('2d', { willReadFrequently: true }); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = shade(y < 3 || (y < 6 && x > 4) ? hair : skin, (rnd() - .5) * .14); g.fillRect(x, y, 1, 1); } return o; }
