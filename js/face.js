// Puts a selfie on a 3D head: finds 468 face points, reshapes the head to match, then paints the face on.
import * as T from '../vendor/three.module.min.js';
import { wearHair, cutHair } from './hair.js';
import { canvas } from './photo.js';
const MP = new URL('../vendor/mp/', import.meta.url).href;
let solver, topo;
const OVAL = new Set([10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]);
const NEAR = new Set([151, 337, 299, 333, 298, 301, 368, 264, 447, 366, 401, 435, 367, 364, 394, 395, 369, 396, 175, 171, 140, 170, 169, 135, 138, 215, 177, 137, 227, 34, 139, 71, 68, 104, 69, 108]);

export async function points(cv) { // canvas -> [[x,y,z]…] in pixels, or null
  solver ??= (async () => { await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: MP + 'face_mesh.js', onload: ok, onerror: no }))); const s = new window.FaceMesh({ locateFile: f => MP + f }); s.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: .4, staticImageMode: true }); return s; })();
  const s = await solver; let r; s.onResults(x => { r = x; }); s.reset?.(); await s.send({ image: cv }); const l = r?.multiFaceLandmarks?.[0]; return l ? l.slice(0, 468).map(p => [p.x * cv.width, p.y * cv.height, p.z * cv.width]) : null;
}
// any selfie -> square crop with room for the hair, face points and the cut-out hair
export async function prepare(ph, say = () => {}) {
  say('Finding your face'); let lm = await points(ph);
  if (!lm) { const s = Math.min(ph.width, ph.height), c = canvas(s, s), ox = (ph.width - s) / 2; c.getContext('2d').drawImage(ph, ox, 0, s, s, 0, 0, s, s); lm = await points(c); if (lm) lm = lm.map(q => [q[0] + ox, q[1], q[2]]); }
  if (!lm) throw new Error('I could not see a face. Look straight at the camera in good light, without sunglasses.');
  const xs = lm.map(q => q[0]), ys = lm.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), sz = Math.max(x1 - x0, y1 - y0) * 1.95, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - sz * .10; if (y1 - y0 < 110) throw new Error('Your face is too small in this photo. Come closer to the camera.');
  const N = 960, k = N / sz, img = canvas(N, N), g = img.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(ph, cx - sz / 2, cy - sz / 2, sz, sz, 0, 0, N, N); lm = lm.map(q => [(q[0] - cx + sz / 2) * k, (q[1] - cy + sz / 2) * k, q[2] * k].map(v => Math.round(v * 10) / 10));
  say('Cutting out your hair'); const hair = await cutHair(img, lm).catch(e => (console.warn(e), null)); return { img, lm, hair, turned: Math.abs((lm[1][0] - (x0 - cx + sz / 2) * k) / ((x1 - x0) * k) - .5) > .13 };
}
const topology = async () => topo ??= (await fetch(new URL('../people/faces.json', import.meta.url))).json();

// similarity transform (rotation + scale) that lays the selfie points over the head points
function fit(src, dst) {
  const n = src.length, c = a => [0, 1, 2].map(k => a.reduce((s, p) => s + p[k], 0) / n), cs = c(src), cd = c(dst), H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let ss = 0;
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const u = src[i][a] - cs[a]; ss += u * u; for (let b = 0; b < 3; b++) H[a][b] += u * (dst[i][b] - cd[b]); }
  const [x, y, z] = H, N = [[x[0] + y[1] + z[2], y[2] - z[1], z[0] - x[2], x[1] - y[0]], [y[2] - z[1], x[0] - y[1] - z[2], x[1] + y[0], z[0] + x[2]], [z[0] - x[2], x[1] + y[0], y[1] - x[0] - z[2], y[2] + z[1]], [x[1] - y[0], z[0] + x[2], y[2] + z[1], z[2] - x[0] - y[1]]];
  let q = [1, .01, .01, .01]; const sh = Math.max(...N.flat().map(Math.abs)) * 4; for (let k = 0; k < 300; k++) { const r = N.map((row, i) => row.reduce((s, v, j) => s + v * q[j], 0) + sh * q[i]), l = Math.hypot(...r); q = r.map(v => v / l); } // Horn's method
  const Q = new T.Quaternion(q[1], q[2], q[3], q[0]), rs = src.map(p => new T.Vector3(p[0] - cs[0], p[1] - cs[1], p[2] - cs[2]).applyQuaternion(Q)); let num = 0; rs.forEach((v, i) => { num += v.x * (dst[i][0] - cd[0]) + v.y * (dst[i][1] - cd[1]) + v.z * (dst[i][2] - cd[2]); }); const k = num / ss;
  return rs.map(v => [v.x * k + cd[0], v.y * k + cd[1], v.z * k + cd[2]]);
}
const mean = a => a.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map(v => v / a.length);
const lin = v => { v /= 255; return v < .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };

export async function applyFace(renderer, person, face, look = {}) { // face: { img: canvas, lm: [[x,y,z]], hair: { img, color } }
  const F = await topology(), A = F.people[person.key], tri = F.tri, { img, lm } = face, head = person.parts.head, W = img.width, Hh = img.height;
  const flip = lm.map(p => [p[0], -p[1], -p[2]]), al = fit(flip, A), amt = .8, D = al.map((p, i) => [(p[0] - A[i][0]) * amt, (p[1] - A[i][1]) * amt]);
  // --- geometry: soft push of every head vertex towards the selfie's proportions
  const g = head.geometry, P = g.attributes.position; g.userData.base ??= P.array.slice(); const base = g.userData.base, S = F.unit, zc = Math.max(...A.map(p => p[2])), xs = A.map(p => p[0]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, hw = (Math.max(...xs) - Math.min(...xs)) / 2, ytop = Math.max(...A.map(p => p[1]));
  const warp = (arr, out, n, hair) => { for (let i = 0; i < n; i++) { const x = arr[i * 3] * S, y = arr[i * 3 + 1] * S, z = arr[i * 3 + 2] * S; if (y < A[152][1] - .06) { out[i * 3] = arr[i * 3]; out[i * 3 + 1] = arr[i * 3 + 1]; continue; }
    let sx = 0, sy = 0, sw = 1e-6; for (let j = 0; j < 468; j++) { const dx = x - A[j][0], dy = y - A[j][1], w = Math.exp(-(dx * dx + dy * dy) / (2 * .009 * .009)) + 2e-4 / (1 + (dx * dx + dy * dy) * 4000); sx += D[j][0] * w; sy += D[j][1] * w; sw += w; }
    const back = Math.min(1, Math.max(0, 1 - (zc - z - .10) / .08)), below = Math.min(1, Math.max(0, (y - A[152][1] + .06) / .05)), above = y > ytop ? Math.max(.25, 1 - (y - ytop) / .09) : 1, k = below * (.35 + .65 * back) * above * (hair ? .9 : 1);
    out[i * 3] = arr[i * 3] + sx / sw * k / S; out[i * 3 + 1] = arr[i * 3 + 1] + sy / sw * k * back / S; } };
  warp(base, P.array, P.count); P.needsUpdate = true; const op = person.parts.opacity; if (op) { const q = op.geometry.attributes.position; op.geometry.userData.base ??= q.array.slice(); warp(op.geometry.userData.base, q.array, q.count, true); q.needsUpdate = true; }

  // --- colours
  const ictx = img.getContext('2d', { willReadFrequently: true }), d = ictx.getImageData(0, 0, W, Hh).data, at = i => { const x = Math.round(lm[i][0]), y = Math.round(lm[i][1]); if (x < 2 || y < 2 || x > W - 3 || y > Hh - 3) return null; const o = []; for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const q = ((y + j) * W + x + k) * 4; o.push([lin(d[q]), lin(d[q + 1]), lin(d[q + 2])]); } return mean(o); };
  const raw = mean([50, 101, 118, 205, 187, 280, 330, 347, 425, 411, 9, 151, 107, 336].map(at).filter(Boolean)), lum = raw[0] * .3 + raw[1] * .59 + raw[2] * .11, gain = Math.min(1.5, Math.max(.6, Math.min(.25, Math.max(.06, lum)) / lum)), own = F.skin[person.key], ol = own[0] * .3 + own[1] * .59 + own[2] * .11, skin = raw.map((v, i) => v * gain * .88 + own[i] / ol * lum * gain * .12), ratio = skin.map((v, i) => Math.min(3, Math.max(.2, v / own[i])));
  // --- pass 1: selfie warped to the front view of this head
  const x0 = Math.min(...xs) - .01, x1 = Math.max(...xs) + .01, ys = A.map(p => p[1]), y0 = Math.min(...ys) - .01, y1 = Math.max(...ys) + .01, wp = new Float32Array(468 * 3), wu = new Float32Array(468 * 2), wa = new Float32Array(468);
  for (let i = 0; i < 468; i++) { wp[i * 3] = (A[i][0] - x0) / (x1 - x0) * 2 - 1; wp[i * 3 + 1] = (A[i][1] - y0) / (y1 - y0) * 2 - 1; wu[i * 2] = lm[i][0] / W; wu[i * 2 + 1] = 1 - lm[i][1] / Hh; wa[i] = OVAL.has(i) ? 0 : NEAR.has(i) ? .72 : 1;
    if (A[i][1] > A[9][1] + .008) { const c = at(i); if (c) { const t = c[0] + c[1] + c[2] + .001, q = raw[0] + raw[1] + raw[2], e = Math.hypot(c[0] / t - raw[0] / q, c[1] / t - raw[1] / q) * 9 + Math.abs(Math.log2(t / q)) * .55; wa[i] *= Math.max(0, 1 - Math.max(0, e - .45) * 2.2); } } } // no fringe of hair on the forehead
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.BufferAttribute(wp, 3)); wg.setAttribute('uv', new T.BufferAttribute(wu, 2)); wg.setAttribute('a', new T.BufferAttribute(wa, 1)); wg.setIndex(tri);
  const it = new T.CanvasTexture(img); it.colorSpace = T.SRGBColorSpace; it.generateMipmaps = true; const rt = (s, o = {}) => new T.WebGLRenderTarget(s, s, { type: T.HalfFloatType, ...o }), r1 = rt(1024, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), cam = new T.Camera(), sc = new T.Scene();
  const run = (mesh, target) => { sc.clear(); mesh.frustumCulled = false; sc.add(mesh); const t = renderer.getRenderTarget(), c = new T.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(c); const ac = renderer.autoClear; renderer.autoClear = true; renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(t); renderer.setClearColor(c, ca); renderer.autoClear = ac; };
  run(new T.Mesh(wg, new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, uniforms: { m: { value: it } }, vertexShader: 'attribute float a;varying float k;varying vec2 v;void main(){k=a;v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D m;varying float k;varying vec2 v;void main(){gl_FragColor=vec4(texture2D(m,v).rgb,k);}' })), r1);
  // front depth, so the inside of the mouth and back of the head are not painted
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(base, 3)); fg.setAttribute('uv', g.attributes.uv); fg.setAttribute('normal', g.attributes.normal); fg.setIndex(g.index); const box = { value: new T.Vector4(x0, y0, x1, y1) }, u = { value: S }, r2 = rt(512, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  run(new T.Mesh(fg, new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { b: box, S: u }, vertexShader: 'uniform vec4 b;uniform float S;varying float z;void main(){vec3 p=position*S;z=p.z;gl_Position=vec4((p.xy-b.xy)/(b.zw-b.xy)*2.-1.,-p.z,1.);}', fragmentShader: 'varying float z;void main(){gl_FragColor=vec4(z,0.,0.,1.);}' })), r2);
  // --- pass 2: into the head's own texture
  const SKIN = 'float isSkin(vec3 c,vec3 s){vec3 a=c/(c.r+c.g+c.b+.001),b=s/(s.r+s.g+s.b);float l=dot(c,vec3(.33))/dot(s,vec3(.33));return (1.-smoothstep(.05,.13,distance(a,b)))*smoothstep(.12,.42,l);}';
  const bm = person.parts.body.material, hm = head.material; bm.userData.src ??= bm.map; hm.userData.src ??= hm.map;
  hm.map = paint(run, fg, hm.userData.src, own, ratio, SKIN, { hc: face.hair ? face.hair.color.map(lin) : null, f: r1.texture, z: r2.texture, b: box, S: u, g: new T.Vector3(...skin.map((v, i) => v / raw[i])), l: lum }); hm.normalScale.set(.45, .45); hm.needsUpdate = true; 
  r1.dispose(); r2.dispose(); it.dispose();
  if (face.hair) { // flat fit of photo pixels to the finished head
    const Q = A.map((p, i) => [p[0] + D[i][0], p[1] + D[i][1]]), mx = lm.reduce((q, p) => q + p[0], 0) / 468, my = lm.reduce((q, p) => q - p[1], 0) / 468, qx = Q.reduce((q, p) => q + p[0], 0) / 468, qy = Q.reduce((q, p) => q + p[1], 0) / 468; let nu = 0, de = 0; lm.forEach((p, i) => { nu += (p[0] - mx) * (Q[i][0] - qx) + (-p[1] - my) * (Q[i][1] - qy); de += (p[0] - mx) ** 2 + (-p[1] - my) ** 2; }); const k = nu / de;
    const dark = face.hair.color.map(v => lin(v)); tintHair(person, dark); wearHair(person, face.hair, { k, x: qx - mx * k, y: qy - my * k, brow: (Q[105][1] + Q[334][1]) / 2 });
  }
  return { skin, ratio };
}
function paint(run, geo, map, own, ratio, SKIN, face) {
  const out = new T.WebGLRenderTarget(1024, 1024, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 8 }); out.texture.wrapS = out.texture.wrapT = T.RepeatWrapping;
  const u = { t: { value: map }, s: { value: new T.Vector3(...own) }, r: { value: new T.Vector3(...ratio) }, hc: { value: new T.Vector3(...(face?.hc || [0, 0, 0])) }, ho: { value: face?.hc ? 1 : 0 } }, grp = new T.Group(), CO = 'uniform sampler2D t;uniform vec3 s,r,hc;uniform float ho;float hz=0.;varying vec2 v;' + SKIN + 'vec3 tone(vec2 q){vec3 c=texture2D(t,q).rgb;float k=isSkin(c,s),l=dot(c,vec3(.33));vec3 h=hc/(max(.001,dot(hc,vec3(.33))))*min(l,.06);return mix(c*mix(vec3(1.),r,k),h,hz*ho*(1.-k)*(1.-smoothstep(.08,.16,l)));}';
  // every texture here is read and written with v pointing the same way, so uv maps straight to the target
  grp.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, uniforms: u, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: CO + 'void main(){gl_FragColor=vec4(tone(v),1.);}' })));
  if (face) { const m = new T.Mesh(geo, new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, transparent: true, uniforms: { ...u, f: { value: face.f }, z: { value: face.z }, b: face.b, S: face.S, g: { value: face.g }, l: { value: face.l } }, vertexShader: 'uniform float S;varying vec3 p,n;varying vec2 v;void main(){v=uv;p=position*S;n=normal;gl_Position=vec4(uv*2.-1.,0.,1.);}', fragmentShader: CO + 'uniform sampler2D f,z;uniform vec3 g;uniform float l;uniform vec4 b;varying vec3 p,n;void main(){vec2 q=(p.xy-b.xy)/(b.zw-b.xy);hz=max(step(b.w-.035,p.y),step(p.z,.02));vec3 bc=tone(v);if(q.x<0.||q.x>1.||q.y<0.||q.y>1.){gl_FragColor=vec4(bc,1.);return;}vec4 w=texture2D(f,q);float vis=1.-smoothstep(.006,.011,texture2D(z,q).r-p.z);float a=smoothstep(0.,.72,w.a)*vis*smoothstep(.05,.35,n.z);vec4 lo=textureLod(f,clamp(q,.16,.84),7.4);float even=l/max(.02,dot(lo.rgb,vec3(.3,.59,.11)));gl_FragColor=vec4(mix(bc,w.rgb*g*clamp(mix(1.,even,.55),.55,2.6),a),1.);}' })); m.renderOrder = 2; m.frustumCulled = false; grp.add(m); }
  grp.children.forEach(m => { m.frustumCulled = false; }); run(grp, out); return out.texture;
}
function tintHair(person, col) { const o = person.parts.opacity; if (!o) return; const l = (col[0] + col[1] + col[2]) / 3; o.material.color.setRGB(...col.map(v => Math.min(1, v / l * Math.min(1, l * 9)))); }

// Hands follow the skin tone, the top follows the chosen colour. Regions come from the skeleton, so a beige jumper is never taken for skin.
export async function dress(renderer, person, ratio, color) {
  if (!ratio && !color) return; const b = person.parts.body, g = b.geometry, S = b.skeleton.bones, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, P = g.attributes.position, n = P.count, reg = new Float32Array(n * 2), own = (await topology()).skin[person.key], m = b.material; m.userData.src ??= m.map;
  for (let i = 0; i < n; i++) { let h = 0, t = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k), nm = S[si.getComponent(i, k)]?.name || ''; if (/Hand|Finger/.test(nm)) h += w; else if (/Spine|Clavicle|UpperArm|Forearm|Neck|Pelvis/.test(nm)) t += w; } reg[i * 2] = h > .86 ? 1 : 0; reg[i * 2 + 1] = t > .4 || (h > 0 && h <= .86) ? 1 : 0; }
  // colour of the cloth on the chest
  let chest = null; { const im = m.userData.src.image, c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 256, 256); const U = g.attributes.uv, a = []; for (let i = 0; i < n; i++) if (Math.abs(P.getX(i)) < .16 && Math.abs(P.getX(i)) > .06 && P.getY(i) > 1.12 && P.getY(i) < 1.34 && P.getZ(i) > .04) { const d = x.getImageData(Math.floor(U.getX(i) * 255.9), Math.floor(U.getY(i) * 255.9), 1, 1).data; a.push([lin(d[0]), lin(d[1]), lin(d[2])]); } a.sort((p, q) => p[1] - q[1]); chest = a[a.length >> 1] || [.5, .5, .5]; }
  const ge = new T.BufferGeometry(); ge.setAttribute('position', P); ge.setAttribute('uv', g.attributes.uv); ge.setAttribute('reg', new T.BufferAttribute(reg, 2)); ge.setIndex(g.index); const cam = new T.Camera(), sc = new T.Scene(), run = (o, t) => { sc.clear(); sc.add(o); const pt = renderer.getRenderTarget(), cc = new T.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc); renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(pt); renderer.setClearColor(cc, ca); }, rt = s => { const t = new T.WebGLRenderTarget(s, s, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 8 }); t.texture.wrapS = t.texture.wrapT = T.RepeatWrapping; return t; }, r = rt(512), out = rt(1024);
  const q = new T.Mesh(ge, new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, vertexShader: 'attribute vec2 reg;varying vec2 k;void main(){k=reg;gl_Position=vec4(uv*2.-1.,0.,1.);}', fragmentShader: 'varying vec2 k;void main(){gl_FragColor=vec4(k,0.,1.);}' })); q.frustumCulled = false; run(q, r);
  const tc = color ? new T.Color(color) : new T.Color(1, 1, 1), f = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, uniforms: { t: { value: m.userData.src }, r: { value: r.texture }, ra: { value: new T.Vector3(...(ratio || [1, 1, 1])) }, cs: { value: new T.Vector3(...chest) }, ct: { value: new T.Vector3(tc.r, tc.g, tc.b) }, on: { value: color ? 1 : 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D t,r;uniform vec3 ra,cs,ct;uniform float on;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb;vec4 k=texture2D(r,v);if(k.a<.9)k=textureLod(r,v,3.);k.rg/=max(k.a,.01);float hand=smoothstep(.4,.6,k.r),top=smoothstep(.4,.6,k.g)*(1.-hand);
      vec3 a=c/(c.r+c.g+c.b+.002),b=cs/(cs.r+cs.g+cs.b+.002);float W=dot(c,vec3(.33))/max(.004,dot(cs,vec3(.33)));float same=(1.-smoothstep(.09,.17,distance(a,b)))*smoothstep(.10,.24,W)*(1.-smoothstep(3.2,4.5,W));
      vec3 o=mix(c,c*ra,hand);o=mix(o,ct*.66*clamp(pow(W,1.2),.10,2.2),top*same*on);gl_FragColor=vec4(o,1.);}` })); f.frustumCulled = false; run(f, out); r.dispose(); m.map = out.texture; m.needsUpdate = true;
}
export function clearFace(person) { for (const p of Object.values(person.parts)) { const b = p.geometry.userData.base; if (b) { p.geometry.attributes.position.array.set(b); p.geometry.attributes.position.needsUpdate = true; } if (p.material.userData.src) { p.material.map = p.material.userData.src; p.material.needsUpdate = true; } } }
