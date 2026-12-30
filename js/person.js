// Realistic rigged people (Microsoft Rocketbox, MIT licence) with idle and talking motions.
import * as T from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

export const PEOPLE = {
  sweater: ['Jumper', 'm'], hoodie: ['Hoodie', 'm'], casual: ['Blazer and jeans', 'm'], shirt: ['Blue shirt', 'm'], suit: ['Business suit', 'm'], office: ['White shirt', 'm'], kurta: ['White kurta', 'm'],
  blazer: ['Pink blazer', 'f'], cardigan: ['Cardigan', 'f'], suitw: ['Trouser suit', 'f']
};
const DIR = new URL('../people/', import.meta.url).href, moves = {};
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const need = async u => { const r = await fetch(u); if (!r.ok) throw new Error('Missing file ' + u); return r; };

async function loadMoves(sex) {
  return moves[sex] ??= (async () => {
    const j = await (await need(`${DIR}moves_${sex}.json`)).json(), out = {};
    for (const [k, c] of Object.entries(j.clips)) {
      const q = new Int16Array(b64(c.q)), p = new Float32Array(b64(c.p)), t = Float32Array.from({ length: c.n }, (_, i) => i / j.fps), tr = [];
      c.bones.forEach((b, i) => { if (b.endsWith('Nub')) return; const v = new Float32Array(c.n * 4); for (let k2 = 0; k2 < v.length; k2++) v[k2] = q[i * c.n * 4 + k2] / 32767; tr.push(new T.QuaternionKeyframeTrack(T.PropertyBinding.sanitizeNodeName(b) + '.quaternion', t, v)); });
      out[k] = { clip: new T.AnimationClip(k, c.n / j.fps, tr), p, n: c.n, fps: j.fps };
    }
    return out;
  })();
}
const texture = async (u, srgb) => { try { const im = new Image(); im.src = u; await im.decode(); const t = new T.Texture(im); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; } catch { return null; } };

export async function loadPerson(key) {
  const sex = (PEOPLE[key] || PEOPLE[key = 'office'])[1], d = DIR + key + '/';
  const [g, mv, bc, bn, hc, hn, oc] = await Promise.all([need(d + 'body.glb').then(r => r.arrayBuffer()).then(b => new GLTFLoader().parseAsync(b, '')), loadMoves(sex), texture(d + 'body_color.webp', true), texture(d + 'body_normal.webp'), texture(d + 'head_color.webp', true), texture(d + 'head_normal.webp'), ['kurta', 'office', 'hoodie'].includes(key) ? null : texture(d + 'opacity_color.webp', true)]);
  const root = g.scene, parts = {}, bones = {}; root.updateMatrixWorld(true);
  root.traverse(o => {
    if (o.isBone) bones[o.name] = o; if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const n = o.material.name.split('.')[0]; parts[n] = o;
    o.material = n === 'opacity' ? new T.MeshStandardMaterial({ map: oc, alphaTest: .3, side: T.DoubleSide, roughness: .75 }) : new T.MeshStandardMaterial({ map: n === 'head' ? hc : bc, normalMap: n === 'head' ? hn : bn, normalScale: new T.Vector2(.9, .9), roughness: n === 'head' ? .66 : .84 }); o.material.name = n;
  });
  return { key, sex, root, parts, bones, moves: mv };
}

// Brings the person to life: greets, smiles, uses the hands while talking, looks at you, and moves the lips with the sound
const HAPPY = ['open', 'yes', 'clap', 'hello'], VIS = ['aa', 'O', 'E', 'U', 'PP', 'FF', 'SS'];
export class Actor {
  constructor(p) {
    this.p = p; this.mx = new T.AnimationMixer(p.root); this.act = {}; for (const [k, m] of Object.entries(p.moves)) { const a = this.act[k] = this.mx.clipAction(m.clip); if (['hello', 'bye', 'clap', 'yes', 'open'].includes(k)) { a.setLoop(T.LoopOnce); a.clampWhenFinished = true; } }
    const f = n => Object.values(p.bones).find(b => b.name.replace(/[_ ]/g, '').endsWith(n)); this.b = { head: f('Head'), neck: f('Neck'), spine: f('Spine1'), lf: f('LFoot'), rf: f('RFoot') };
    this.meshes = Object.values(p.parts).filter(m => m.morphTargetDictionary); this.t = 0; this.next = 1.5; this.blink = 0; this.talking = false; this.level = 0; this.w = {}; this.k = 0; this.joy = .55; this.once = null; this.pause = 5; this.tv = { a: new T.Vector3(), b: new T.Vector3(), q: new T.Quaternion(), r: new T.Quaternion(), e: new T.Euler() }; this.off = new T.Vector3();
    this.play('idle', 0); this.mx.update(.01); p.root.updateMatrixWorld(true); this.feet0 = this.feet().clone(); this.inv = new T.Quaternion(); p.root.getWorldQuaternion(this.tv.q); this.head0 = this.b.head.getWorldQuaternion(new T.Quaternion()).premultiply(this.tv.q.invert());
  }
  feet() { const { a, b } = this.tv, r = this.p.root; this.b.lf.getWorldPosition(a); this.b.rf.getWorldPosition(b); r.worldToLocal(a); r.worldToLocal(b); return a.set((a.x + b.x) / 2, Math.min(a.y, b.y), (a.z + b.z) / 2); }
  play(n, fade = .5) { if (this.cur === n || !this.act[n]) return; const a = this.act[n], o = this.act[this.cur]; a.reset().setEffectiveWeight(1).play(); if (o) a.crossFadeFrom(o, fade, false); this.cur = n; }
  gesture(n) { if (this.talking || !this.act[n]) return; this.play(n, .35); this.once = this.act[n].getClip().duration - .45; this.t1 = 0; this.joy = 1; }
  greet() { this.gesture('hello'); }
  set(n, v) { for (const m of this.meshes) { const i = m.morphTargetDictionary[n]; if (i != null) m.morphTargetInfluences[i] = v; } }
  to(n, v, e) { this.set(n, this.w[n] = (this.w[n] || 0) + (v - (this.w[n] || 0)) * e); }
  update(dt) {
    this.t += dt; const t = this.t, n = i => .5 + .5 * Math.sin(t * (1.1 + i * .43) + i * 2.4);
    if (this.talking && !this.was) { this.once = null; this.k = this.k % 4 + 1; this.play('talk' + this.k, .35); } else if (!this.talking && this.was) { this.gesture(Math.random() < .5 ? 'open' : 'yes'); }
    else if (this.talking) { const a = this.act[this.cur]; if (a && a.time > a.getClip().duration - .7) { this.k = this.k % 4 + 1; this.play('talk' + this.k, .6); } }
    this.was = this.talking; if (this.once != null) { this.t1 += dt; if (this.t1 > this.once) { this.once = null; this.play(Math.random() < .5 ? 'idle' : 'rest', .55); this.pause = 4 + Math.random() * 4; } }
    else if (!this.talking) { this.pause -= dt; if (this.pause < 0) { this.i = ((this.i ?? -1) + 1) % HAPPY.length; this.gesture(HAPPY[this.i]); } }
    for (const [k, a] of Object.entries(this.act)) if (k.startsWith('talk')) a.setEffectiveTimeScale(.92 + this.level * .3);
    this.mx.update(dt); this.p.root.position.sub(this.off); this.off.set(0, 0, 0); this.p.root.updateMatrixWorld(true);
    // a little bounce, and eye contact: the head comes back towards you when a motion looks away
    const B = this.b, q = this.tv, bounce = this.talking ? .5 + this.level : .7 * this.joy; B.spine.rotateX(Math.sin(t * 1.9) * .014 * bounce); B.spine.rotateY(Math.sin(t * .8) * .030); B.spine.updateMatrixWorld(true); this.p.root.getWorldQuaternion(q.q); q.r.copy(q.q).multiply(this.head0); B.head.getWorldQuaternion(q.q); q.q.slerp(q.r, .62); q.r.setFromEuler(q.e.set(.012 + Math.sin(t * (this.talking ? 3.1 : 1.3)) * (this.talking ? .035 + this.level * .05 : .018), Math.sin(t * .7) * .07, Math.sin(t * .93 + 1) * .055)); this.p.root.getWorldQuaternion(this.inv); q.q.premultiply(this.inv.invert()).premultiply(q.r); this.p.root.getWorldQuaternion(q.r); q.q.premultiply(q.r); B.head.parent.getWorldQuaternion(this.inv).invert(); B.head.quaternion.copy(this.inv.multiply(q.q));
    B.head.updateMatrixWorld(true); const f = this.feet(); this.off.set(this.feet0.x - f.x, this.feet0.y - f.y, this.feet0.z - f.z); this.p.root.position.add(this.off); // feet stay on the floor
    // face
    if (t > this.next) { this.blink = 1; this.next = t + 1.4 + Math.random() * 3.4; } this.blink = Math.max(0, this.blink - dt * 6.5); const bl = Math.sin(Math.min(1, this.blink) * Math.PI); this.set('blinkL', bl); this.set('blinkR', bl);
    this.joy += ((this.once != null ? 1 : this.talking ? .55 : .5 + .22 * n(0)) - this.joy) * (1 - Math.exp(-3.5 * dt)); const j = this.joy, e = 1 - Math.exp(-9 * dt), m = this.shape || {}, L = this.talking ? this.level : 0;
    const smile = this.talking ? .42 * j + .16 : 1.05 * j; this.to('smileL', smile * 1.04, e); this.to('smileR', smile, e); for (const s of ['L', 'R']) { this.to('cheek' + s, j * .7, e); this.to('squint' + s, j * .16, e); } this.to('brow', (this.talking ? .10 + .34 * n(1) * (.4 + L) : .10 + .16 * j * n(2)), e); this.to('browL', .10 * j + .18 * L * n(3), e); this.to('browR', .10 * j + .18 * L * n(4), e);
    const v = 1 - Math.exp(-24 * dt), g = Math.min(1, L * 1.25); for (const k of VIS) this.to(k, this.talking ? Math.min(1, (m[k] || 0) * (k === 'PP' ? .9 : g)) * (k === 'aa' ? .72 : .85) : 0, v); this.to('jaw', this.talking ? g * .10 * (1 - (m.PP || 0)) : (this.once != null && this.cur !== 'hello' ? .05 : 0), v);
  }
}
