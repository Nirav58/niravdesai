// Turns the flat figure sheet into a rounded 3D body, plus the block character and .glb models.
import * as T from '../vendor/three.module.min.js';
import { TW, TH, TOP, SOLE, canvas, sample, shade, rgb } from './photo.js';

export const HEIGHT = 1.75;
const PX = HEIGHT / (SOLE - TOP); // world units per sheet pixel

export const uniforms = () => ({ uTime: { value: 0 }, uTint: { value: new T.Color('#7ff0e0') }, uReveal: { value: 1.2 }, uGest: { value: new T.Vector2() }, uNod: { value: 0 }, uTurn: { value: 0 }, uNeck: { value: 1.5 }, uPx: { value: 1 } });

function depths(a, w, h, face, kind) {
  const z = new Float32Array(w * h), cap = kind === 'bust' ? w * .3 : h * .072;
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (a[y * w + x] < .45) { x++; continue; }
      const s = x; while (x < w && a[y * w + x] >= .45) x++;
      const r = (x - s) / 2, c = s + r; if (r < 1) continue;
      const t = Math.min(r * .95, cap), p = r > cap ? 3 : 2.1;
      for (let i = s; i < x; i++) z[y * w + i] = t * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(i + .5 - c) / r, p)), 1 / p);
    }
  }
  let o = z; // smooth the rows together
  for (let pass = 0; pass < 3; pass++) { const n = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, k = 0; for (let j = -2; j <= 2; j++) for (let i = -1; i <= 1; i++) { const yy = y + j, xx = x + i; if (yy < 0 || yy >= h || xx < 0 || xx >= w || a[yy * w + xx] < .45) continue; s += o[yy * w + xx]; k++; } n[y * w + x] = k ? s / k : 0; } o = n; }
  return o;
}

export function buildFigure(sheet, meta, U) {
  const { kind, face } = meta, st = 4, gw = TW / st, gh = TH / st;
  const small = canvas(gw, gh), sg = small.getContext('2d', { willReadFrequently: true }); sg.imageSmoothingQuality = 'high'; sg.drawImage(sheet, 0, 0, gw, gh);
  const d = sg.getImageData(0, 0, gw, gh).data, a = new Float32Array(gw * gh); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  const z = depths(a, gw, gh, face, kind), f = { x: (face.x + face.w / 2) / st, y: (face.y + face.h * .58) / st, w: face.w / st };
  // Solid body: inside cells give the front and back, and a skirt around the outline joins them.
  const vw = gw + 1, V = [], idx = [], id = new Int32Array(vw * (gh + 1)).fill(-1), inside = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && a[y * gw + x] >= .5;
  const vert = (x, y) => { const k = y * vw + x; if (id[k] >= 0) return id[k]; let dz = 0, n = 0; for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (inside(x + i, y + j)) { dz += z[(y + j) * gw + x + i]; n++; } V.push({ x, y, z: dz / (n || 1), nb: null }); return id[k] = V.length - 1; };
  const rim = [], edge = (p, q) => { rim.push([p, q]); (V[p].nb ??= []).push(q); (V[q].nb ??= []).push(p); };
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (!inside(x, y)) continue; const p = vert(x, y), q = vert(x + 1, y), r = vert(x, y + 1), s = vert(x + 1, y + 1); idx.push(p, r, q, q, r, s);
    if (!inside(x, y - 1)) edge(q, p); if (!inside(x, y + 1)) edge(r, s); if (!inside(x - 1, y)) edge(p, r); if (!inside(x + 1, y)) edge(s, q);
  }
  for (let k = 0; k < 5; k++) { const mv = V.map(v => v.nb && [v.nb.reduce((t, i) => t + V[i].x, 0) / v.nb.length, v.nb.reduce((t, i) => t + V[i].y, 0) / v.nb.length]); V.forEach((v, i) => { if (mv[i]) { v.x += (mv[i][0] - v.x) * .5; v.y += (mv[i][1] - v.y) * .5; } }); }
  for (const [p, q] of rim) { const dx = V[q].x - V[p].x, dy = V[q].y - V[p].y; for (const v of [V[p], V[q]]) { v.ox = (v.ox || 0) - dy; v.oy = (v.oy || 0) + dx; } }
  const n0 = V.length, mid = new Map(); V.slice().forEach((v, i) => { if (!v.nb) return; const l = Math.hypot(v.ox, v.oy) || 1; mid.set(i, V.length); V.push({ x: v.x + v.ox / l * .45, y: v.y + v.oy / l * .45, z: 0, ux: v.x - v.ox / l * 1.1, uy: v.y - v.oy / l * 1.1, n: [v.ox / l, -v.oy / l] }); });
  for (const [p, q] of rim) idx.push(p, mid.get(p), q, q, mid.get(p), mid.get(q));
  const el = 440, make = back => {
    const n = V.length, P = new Float32Array(n * 3), T2 = new Float32Array(n * 2), A = new Float32Array(n);
    V.forEach((v, i) => {
      const nx = (v.x - f.x) / (f.w * .13), ny = (v.y - f.y) / (f.w * .2), nose = back || i >= n0 ? 0 : f.w * .1 * Math.exp(-(nx * nx + ny * ny)), foot = kind !== 'bust' && v.y > gh * .955 ? Math.min(1, (v.y - gh * .955) / (gh * .035)) * gh * .03 : 0;
      P.set([(v.x * st - TW / 2) * PX, (SOLE - v.y * st) * PX, ((back ? -v.z * .92 : v.z + nose) + foot * (back ? .15 : i < n0 ? 1 : .5)) * st * PX], i * 3); T2.set([(v.ux ?? v.x) / gw, 1 - (v.uy ?? v.y) / gh], i * 2);
      const side = v.x * st - TW / 2; if (kind === 'body' && Math.abs(side) > 131 * (meta.build || 1) && v.y * st > el - 30 && v.y * st < 700) A[i] = Math.min(1, (v.y * st - el + 30) / 70) * Math.sign(side);
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('uv', new T.BufferAttribute(T2, 2)); g.setAttribute('aArm', new T.BufferAttribute(A, 1));
    const ix = idx.slice(); if (back) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal; for (let i = n0; i < n; i++) N.setXYZ(i, V[i].n[0], V[i].n[1], 0); return g;
  };
  const tex = c => { const t = c; t.colorSpace = T.NoColorSpace; t.anisotropy = 4; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
  const mat = c => new T.ShaderMaterial({ uniforms: { ...U, uMap: { value: tex(c) } }, vertexShader: VERT, fragmentShader: FRAG, side: T.FrontSide });
  const grp = new T.Group(); U.uNeck.value = (SOLE - (face.y + face.h * 1.05)) * PX;
  for (const back of [true, false]) { const m = new T.Mesh(make(back), mat(bleed(back ? backOf(sheet, face) : sheet))); m.frustumCulled = false; grp.add(m); }
  grp.userData.top = topOf(a, gw, gh, st); return grp;
}
// Push the edge colours outwards so the outline never shows background colour
function bleed(src) {
  const c = canvas(TW, TH), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); const im = g.getImageData(0, 0, TW, TH), d = im.data, ok = new Uint8Array(TW * TH); for (let i = 0; i < ok.length; i++) ok[i] = d[i * 4 + 3] > 225 ? 1 : 0;
  for (let pass = 0; pass < 9; pass++) { const add = []; for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) { const i = y * TW + x; if (ok[i]) continue; for (const j of [i - 1, i + 1, i - TW, i + TW]) if (ok[j]) { add.push(i, j); break; } } for (let k = 0; k < add.length; k += 2) { const i = add[k], j = add[k + 1]; ok[i] = 1; for (let q = 0; q < 3; q++) d[i * 4 + q] = d[j * 4 + q]; d[i * 4 + 3] = Math.min(d[i * 4 + 3], Math.max(3, 200 - pass * 26)); } }
  const t = new T.DataTexture(new Uint8Array(d.buffer), TW, TH, T.RGBAFormat); t.flipY = true; t.needsUpdate = true; return t; // raw bytes, so nearly clear pixels keep their colour
}
const topOf = (a, w, h, st) => { for (let i = 0; i < a.length; i++) if (a[i] > .5) return (SOLE - Math.floor(i / w) * st) * PX; return HEIGHT; };

// Invent a believable back: hair where the face was, plain cloth where the front detail was
function backOf(sheet, face) {
  const c = canvas(TW, TH), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(sheet, 0, 0);
  const im = g.getImageData(0, 0, TW, TH), d = im.data, src = d.slice(), cx = face.x + face.w / 2;
  const hair = sample(sheet, cx - face.w * .3, Math.max(0, face.y - face.h * .28), face.w * .6, face.h * .16) || [40, 32, 28], chin = face.y + face.h;
  const cloth = []; let L = null, R = null;
  for (let y = Math.floor(TH * .53); y >= 0; y--) {
    let s = -1, e = -1; for (let x = 0; x < TW; x++) if (src[(y * TW + x) * 4 + 3] > 140) { if (s < 0) s = x; e = x; }
    if (s >= 0 && y > chin + face.h * .7) { const pick = u => { const i = (y * TW + Math.round(s + (e - s) * u)) * 4; return src[i + 3] > 140 ? [src[i], src[i + 1], src[i + 2]] : null; }, mix = (p, q) => p && q ? p.map((v, i) => v + (q[i] - v) * .06) : p || q; L = mix(L, pick(.27)); R = mix(R, pick(.73)); }
    cloth[y] = [L, R];
  }
  for (let y = 0; y < TH; y++) {
    let s = -1, e = -1; for (let x = 0; x < TW; x++) if (src[(y * TW + x) * 4 + 3] > 140) { if (s < 0) s = x; e = x; }
    if (s < 0) continue; const w = e - s;
    const [L, R] = cloth[y] || [];
    const head = y < chin - face.h * .12 ? 1 : y < chin ? (chin - y) / (face.h * .12) : 0, torso = y < TH * .53 ? 1 : 0;
    for (let x = s; x <= e; x++) {
      const i = (y * TW + x) * 4; if (!src[i + 3]) continue;
      const u = (x - s) / (w || 1), n = (Math.sin(x * 1.7 + Math.sin(y * .11) * 3) + Math.sin(x * .63 + y * .05)) * 5, sh = 1 - .5 * Math.pow(Math.abs(u - .5) * 2, 3);
      const near = Math.abs(x - cx) < face.w * 1.1 ? head : 0, body = torso * (1 - near) * Math.max(0, 1 - Math.pow(Math.abs(u - .5) * 2.6, 6));
      for (let k = 0; k < 3; k++) { let v = src[i + k]; const cl = L && R ? (L[k] + (R[k] - L[k]) * u) * (.86 + .14 * sh) : v; v += (cl - v) * body; v += ((hair[k] + n) * sh - v) * near; d[i + k] = v; }
    }
  }
  g.putImageData(im, 0, 0); return c;
}

const VERT = `
attribute float aArm; uniform float uTime,uNod,uTurn,uNeck; uniform vec2 uGest; varying vec2 vUv; varying vec3 vN,vV; varying float vY;
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
void main(){ vec3 p=position,n=normal; vUv=uv; vY=p.y;
 if(abs(aArm)>.001){ float w=abs(aArm),a=(aArm>0.?uGest.y:uGest.x)*w; float e=1.08; vec2 q=rot(a)*vec2(p.y-e,p.z); p.y=e+q.x; p.z=q.y; vec2 m=rot(a)*n.yz; n.yz=m; p.x-=sign(aArm)*sin(a)*w*.13*smoothstep(1.08,.8,position.y); }
 p.z+=.012*sin(uTime*1.7)*smoothstep(.95,1.2,vY)*smoothstep(1.5,1.3,vY)*sign(n.z);
 float h=smoothstep(uNeck-.05,uNeck+.05,vY); if(h>0.){ p.y-=uNeck; p.yz=mix(p.yz,rot(-uNod)*p.yz,h); p.xz=mix(p.xz,rot(uTurn)*p.xz,h); n.xz=mix(n.xz,rot(uTurn)*n.xz,h); p.y+=uNeck; }
 p.x+=sin(uTime*.8)*.006*vY*vY; p.z+=sin(uTime*.55)*.005*vY*vY;
 vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*n); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;

const FRAG = `
precision highp float; uniform sampler2D uMap; varying vec2 vUv; varying vec3 vN,vV; varying float vY;
void main(){ vec3 c=texture2D(uMap,vUv).rgb,n=normalize(vN); float f=1.-clamp(dot(n,normalize(vV)),0.,1.),k=max(dot(n,normalize(vec3(-.35,.5,.8))),0.);
 c=pow(c,vec3(2.2))*(.62+.5*k)*(1.-.35*f*f*f); gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;

export async function buildModel(buf) {
  const { GLTFLoader } = await import('../vendor/GLTFLoader.js');
  const gltf = await new GLTFLoader().parseAsync(buf, ''), o = gltf.scene, g = new T.Group(); o.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(o), s = b.getSize(new T.Vector3()), k = HEIGHT / (s.y || 1);
  if (s.x * k > 2.6) throw new Error('This model is very wide. Please use a standing person.');
  o.scale.multiplyScalar(k); const c = b.getCenter(new T.Vector3()); o.position.set(-c.x * k, -b.min.y * k, -c.z * k); g.add(o);
  o.traverse(m => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = true; } });
  if (gltf.animations.length) { const mx = new T.AnimationMixer(o); mx.clipAction(gltf.animations.find(a => /idle|stand/i.test(a.name)) || gltf.animations[0]).play(); g.userData.mixer = mx; }
  g.userData.top = HEIGHT; g.userData.model = true; return g;
}
