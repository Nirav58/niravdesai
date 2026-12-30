// Realistic rigged people (Microsoft Rocketbox, MIT licence) with idle and talking motions.
import * as T from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';

export const PEOPLE = {
  casual: ['Blazer and jeans', 'm'], shirt: ['Blue shirt', 'm'], suit: ['Business suit', 'm'], office: ['White shirt', 'm'], kurta: ['White kurta', 'm'],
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
  const [g, mv, bc, bn, hc, hn, oc] = await Promise.all([need(d + 'body.glb').then(r => r.arrayBuffer()).then(b => new GLTFLoader().parseAsync(b, '')), loadMoves(sex), texture(d + 'body_color.webp', true), texture(d + 'body_normal.webp'), texture(d + 'head_color.webp', true), texture(d + 'head_normal.webp'), ['kurta', 'office'].includes(key) ? null : texture(d + 'opacity_color.webp', true)]);
  const root = g.scene, parts = {}, bones = {}; root.updateMatrixWorld(true);
  root.traverse(o => {
    if (o.isBone) bones[o.name] = o; if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const n = o.material.name.split('.')[0]; parts[n] = o;
    o.material = n === 'opacity' ? new T.MeshStandardMaterial({ map: oc, alphaTest: .3, alphaToCoverage: true, side: T.DoubleSide, roughness: .75 }) : new T.MeshStandardMaterial({ map: n === 'head' ? hc : bc, normalMap: n === 'head' ? hn : bn, normalScale: new T.Vector2(.9, .9), roughness: n === 'head' ? .66 : .84 }); o.material.name = n;
  });
  return { key, sex, root, parts, bones, moves: mv };
}

// Plays idle and talking motions, blinks, looks alive and moves the lips
export class Actor {
  constructor(p) {
    this.p = p; this.mx = new T.AnimationMixer(p.root); this.act = {}; for (const [k, m] of Object.entries(p.moves)) { const a = this.act[k] = this.mx.clipAction(m.clip); a.setLoop(T.LoopRepeat); }
    this.pel = Object.values(p.bones).find(b => b.name.endsWith('Pelvis')); this.home = this.pel.position.clone(); this.t = 0; this.next = 2; this.blink = 0; this.talking = false; this.level = 0; this.vis = {}; this.k = 0; this.turn = 0; this.play('idle', 0); this.idleT = 6;
    this.meshes = Object.values(p.parts).filter(m => m.morphTargetDictionary);
  }
  play(n, fade = .55) { if (this.cur === n) return; const a = this.act[n], o = this.act[this.cur]; a.reset().setEffectiveWeight(1).play(); if (n.startsWith('talk')) a.time = 1.6; if (o) a.crossFadeFrom(o, fade, false); this.cur = n; }
  set(n, v) { for (const m of this.meshes) { const i = m.morphTargetDictionary[n]; if (i != null) m.morphTargetInfluences[i] = v; } }
  update(dt) {
    this.t += dt; if (this.talking && !this.was) { this.k = (this.k % 4) + 1; this.play('talk' + this.k, .45); this.hold = 0; } else if (!this.talking && this.was) this.play('idle', .7);
    this.was = this.talking; this.idleT -= dt; if (this.talking) this.idleT = 5; else if (this.idleT < 0) { this.play(this.cur === 'idle' ? (Math.random() < .5 ? 'rest' : 'look') : 'idle', .8); this.idleT = this.cur === 'idle' ? 5 : 6; }
    this.mx.update(dt);
    if (this.t > this.next) { this.blink = 1; this.next = this.t + 1.6 + Math.random() * 3.6; } this.blink = Math.max(0, this.blink - dt * 7); const b = Math.sin(Math.min(1, this.blink) * Math.PI); this.set('blinkL', b); this.set('blinkR', b);
    const L = this.talking ? this.level : 0, e = 1 - Math.exp(-18 * dt), tk = this.t * 7.3, n = i => Math.max(0, Math.sin(tk * (1 + i * .37) + i * 2.1)); // lips follow the loudness, the shape wanders between vowels
    const w = { aa: L * (.22 + .34 * n(0)), O: L * .40 * n(1), E: L * .45 * n(2), U: L * .3 * n(3), PP: this.talking ? Math.max(0, .5 - L * 1.4) * n(4) : 0, FF: L * .25 * n(5), jaw: L * .06 };
    for (const [k, v] of Object.entries(w)) this.set(k, this.vis[k] = (this.vis[k] || 0) + (v - (this.vis[k] || 0)) * e);
    const s = .16 + (this.talking ? .12 : .05 * Math.sin(this.t * .5)); this.set('smileL', s); this.set('smileR', s); this.set('brow', this.talking ? .22 * n(2) : .05);
  }
}
