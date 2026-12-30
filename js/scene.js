// The stage: projector pad, light beam, name, figure, spinning, and the camera (place / lock) mode.
import * as T from '../vendor/three.module.min.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { uniforms, buildFigure, buildModel } from './figure.js';
import { buildBlock } from './block.js';
import { Film } from './film.js';
import { loadPerson, Actor } from './person.js';
import { applyFace, dress } from './face.js';
import { canvas } from './photo.js';

const FOV = 32, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// The hologram look: the figure is drawn off screen first, then rebuilt as a fine light grid with a traced outline.
const HOLO = `
precision highp float; uniform sampler2D m; uniform vec2 res,ft,hd; uniform vec3 uTint; uniform float uTime,uPx,uReveal; varying vec2 v;
float h1(float n){return fract(sin(n*91.345)*47453.5453);} float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec4 at(vec2 p){return texture2D(m,p/res);}
void main(){ vec2 f=gl_FragCoord.xy; float cell=max(2.,floor(1.5*uPx+.5)), t=uTime; vec2 ax=hd-ft; float len=max(1.,length(ax)),y=dot(f-ft,ax/len)/len;
 float sl=floor(t*9.); if(h1(sl)>.93){ float b=h1(sl+3.),w=.012+.05*h1(sl+7.); if(abs(y-b)<w) f.x+=(h1(sl+11.)-.5)*len*.09; } // a rare slip, like a weak signal
 vec2 g=floor(f/cell),c=(g+.5)*cell,q=f-g*cell; vec4 s=mix(at(c),at(f),.45);
 float a=at(c).a; if(a<.004&&at(c+vec2(cell*7.,0.)).a<.004&&at(c-vec2(cell*7.,0.)).a<.004&&at(c+vec2(0.,cell*7.)).a<.004&&at(c-vec2(0.,cell*7.)).a<.004) discard;
 vec3 lin=s.rgb/max(s.a,.05); float l=pow(clamp(dot(lin,vec3(.3,.56,.14)),0.,1.),.4545);
 float n=0.; for(int i=0;i<4;i++){vec2 o=i<2?vec2(i==0?cell:-cell,0.):vec2(0.,i==2?cell:-cell); vec4 k=at(c+o); n+=pow(clamp(dot(k.rgb/max(k.a,.05),vec3(.3,.56,.14)),0.,1.),.4545)*step(.5,k.a)+l*step(k.a,.5);} l=clamp(l+(l-n*.25)*1.15,0.,1.); // crisp detail
 l=clamp((l-.17)/.64,0.,1.); l=mix(l,l*l*(3.-2.*l),.72);
 float gx=step(1.,q.x),gy=step(1.,q.y); float grid=mix(1.,.50+.30*gx+.30*gy,smoothstep(.02,.35,l)); float row=.90+.16*h1(g.y+floor(t*14.)*.37)-.30*step(.9,h1(g.y*1.7+floor(t*3.)));
 vec3 mint=mix(uTint,vec3(.86,1.,.98),.52); vec3 col=mint*l*1.42*grid*row+vec3(.35,.4,.4)*pow(l,5.)*grid; col+=vec3(.020,.034,.034)+uTint*.028*(1.-gy);
 float in1=smoothstep(.35,.65,a); float mx=0.,far=0.; for(int i=0;i<8;i++){float r=float(i)*.7853982; vec2 d=vec2(cos(r),sin(r)); mx=max(mx,at(c+d*cell*1.15).a); far+=at(c+d*cell*5.).a;} far/=8.;
 float line=(1.-in1)*smoothstep(.4,.6,mx)*(.62+.38*step(.35,h2(g+floor(t*10.)))); // traced outline
 float al=in1*.95; vec3 o=col*al; o=mix(o,mix(uTint,vec3(1.),.40)*(.62+.30*gx*gy),line); al=max(al,line*.95);
 float red=smoothstep(.4,.6,at(c-vec2(cell*1.6,0.)).a)*(1.-in1),blu=smoothstep(.4,.6,at(c+vec2(cell*1.6,0.)).a)*(1.-in1); o+=vec3(.28,.02,.10)*red*(1.-line)*.55+vec3(.02,.10,.30)*blu*(1.-line)*.55;
 float glow=(1.-in1)*far*.07*(1.-line); o+=uTint*glow; al=max(al,glow*.3);
 float ed=uReveal*1.12,nz=h2(floor(f/(cell*1.5)))*.10; if(y>ed-nz) discard; float band=smoothstep(ed-.16,ed-.04,y)*step(uReveal,1.02)*al; o+=mix(uTint,vec3(1.),.75)*band*1.5;
 o*=.975+.025*sin(t*31.); gl_FragColor=vec4(o,al); }`;

export class Stage {
  constructor(cv) {
    this.cv = cv; this.r = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(FOV, 1, .05, 60);
    this.U = uniforms(); this.U.uRoot = { value: new T.Matrix4() }; this.U.uPx.value = this.r.getPixelRatio();
    this.rig = new T.Group(); this.spin = new T.Group(); this.rig.add(this.spin); this.scene.add(this.rig);
    this.r.toneMapping = T.ACESFilmicToneMapping; this.r.shadowMap.enabled = true; this.r.shadowMap.type = T.PCFShadowMap; this.r.localClippingEnabled = true;
    this.hemi = new T.HemisphereLight(0xffffff, 0x8d8478, .5); this.sun = new T.DirectionalLight(0xfff0dc, 2.4); this.sun.position.set(-1.6, 3.4, 3.2); this.rim = new T.DirectionalLight(0xcfe2ff, 1.8); this.rim.position.set(2.4, 2.4, -2.6); this.rim2 = new T.DirectionalLight(0xffffff, 0); this.rim2.position.set(-2.6, 1.8, -2.2);
    const sh = this.sun.shadow; this.sun.castShadow = true; sh.mapSize.set(1024, 1024); Object.assign(sh.camera, { left: -1.3, right: 1.3, top: 2.4, bottom: -.6, near: .5, far: 9 }); sh.bias = -.0006; sh.normalBias = .012; sh.radius = 5;
    this.lights = new T.Group(); this.lights.add(this.hemi, this.sun, this.sun.target, this.rim, this.rim2); this.lights.traverse(l => l.layers.enable(1)); this.rig.add(this.lights);
    const pm = new T.PMREMGenerator(this.r); this.env = pm.fromScene(new RoomEnvironment(), .04).texture; this.scene.environment = this.env; this.clip = new T.Plane(new T.Vector3(0, -1, 0), 9);
    this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }); this.compose = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true, uniforms: { ...this.U, m: { value: this.rt.texture }, res: { value: new T.Vector2() }, ft: { value: new T.Vector2() }, hd: { value: new T.Vector2() } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HOLO })); this.compose.frustumCulled = false; this.compose.renderOrder = 2; this.scene.add(this.compose);
    this.yaw = 0; this.vel = 0; this.level = 0; this.talking = false; this.ar = null; this.pads = { top: 90, bottom: 150 }; this.t = 0; this.q = new T.Quaternion(); this.reveal = 1.2;
    this.stageParts(); this.input(); new ResizeObserver(() => this.size()).observe(cv.parentElement); this.size();
    let last = performance.now(); const loop = n => { requestAnimationFrame(loop); const dt = Math.min(.05, (n - last) / 1000); last = n; if (!document.hidden) this.tick(dt); }; requestAnimationFrame(loop);
  }
  stageParts() {
    const U = this.U, add = { transparent: true, depthWrite: false, blending: T.AdditiveBlending };
    this.pad = new T.Mesh(new T.CircleGeometry(.78, 72), new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float uTime;uniform vec3 uTint;varying vec2 v;void main(){float r=length(v);if(r>1.)discard;float a=atan(v.y,v.x);float k=r*11.;float w=fwidth(k);float d=abs(fract(k)-.5);float ring=smoothstep(.10+w,.04,d);float rim=smoothstep(.955,.975,r)*smoothstep(1.,.985,r);
      float seg=step(.12,fract(a/6.28318*36.+uTime*.35))*smoothstep(.86,.87,r)*smoothstep(.925,.915,r);float pulse=smoothstep(.09,0.,abs(fract(uTime*.28)*1.1-r))*.7;float core=smoothstep(.2,.02,r);
      vec3 c=mix(uTint,vec3(.7),.18)*(ring*(.55+pulse*.5)+rim*.55+core*1.2)+vec3(1.)*smoothstep(.09,.03,r)*.8;gl_FragColor=vec4(c,clamp(.8*(1.-smoothstep(.97,1.,r))+ring,0.,1.));}` }));
    this.pad.rotation.x = -Math.PI / 2; this.pad.position.y = -.012;
    const cone = new T.CylinderGeometry(.86, .42, 2.25, 48, 1, true); this.beam = new T.Mesh(cone, new T.ShaderMaterial({ ...add, side: T.DoubleSide, uniforms: U, vertexShader: 'varying float y;varying vec3 n,e;void main(){y=uv.y;vec4 m=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);e=normalize(-m.xyz);gl_Position=projectionMatrix*m;}',
      fragmentShader: 'uniform float uTime;uniform vec3 uTint;varying float y;varying vec3 n,e;void main(){float f=smoothstep(0.,.10,abs(dot(normalize(n),normalize(e))));float a=(.045+.19*pow(1.-y,2.0))*f*smoothstep(1.,.90,y);gl_FragColor=vec4(mix(uTint,vec3(.60,.64,.62),.62),a*(.96+.04*sin(uTime*9.)));}' })); this.beam.position.y = 1.12; this.beam.renderOrder = -1;
    const n = 190, p = new Float32Array(n * 4); for (let i = 0; i < n; i++) p.set([Math.random() * 6.28, Math.sqrt(Math.random()), Math.random(), .5 + Math.random()], i * 4);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('s', new T.BufferAttribute(p, 4));
    this.dust = new T.Points(g, new T.ShaderMaterial({ ...add, uniforms: U, vertexShader: 'attribute vec4 s;uniform float uTime,uPx,uReveal;varying float a;void main(){float h=fract(s.z+uTime*.045*s.w);float r=(.42+.5*h)*s.y;vec3 p=vec3(cos(s.x+uTime*.1*s.w)*r,h*2.15,sin(s.x+uTime*.1*s.w)*r);a=(1.-h*.7)*.42*smoothstep(0.,.06,h);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=uPx*(.9+s.w*.8);}', fragmentShader: 'uniform vec3 uTint;varying float a;void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(mix(uTint,vec3(1.),.4),a);}' })); this.dust.frustumCulled = false;
    const m = 700, q = new Float32Array(m * 4); for (let i = 0; i < m; i++) q.set([Math.random() * 6.28, Math.sqrt(Math.random()), Math.random(), Math.random()], i * 4);
    const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.BufferAttribute(new Float32Array(m * 3), 3)); g2.setAttribute('s', new T.BufferAttribute(q, 4));
    this.spark = new T.Points(g2, new T.ShaderMaterial({ ...add, uniforms: U, vertexShader: 'attribute vec4 s;uniform float uTime,uPx,uReveal;varying float a;void main(){float top=clamp(uReveal,0.,1.)*1.85;float back=pow(s.z,2.2);vec3 p=vec3(cos(s.x)*s.y*.32,top+(s.w-.35)*.22-back*.5,sin(s.x)*s.y*.18);p.xz*=1.+.25*sin(uTime*12.+s.x*9.);a=step(uReveal,1.)*(1.-back)*smoothstep(0.,.05,uReveal);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_PointSize=uPx*(1.4+s.w*2.2);}', fragmentShader: 'uniform vec3 uTint;varying float a;void main(){if(a<.01)discard;gl_FragColor=vec4(mix(uTint,vec3(1.),.75),a);}' })); this.spark.frustumCulled = false;
    this.holoParts = [this.beam, this.dust]; this.rig.add(this.pad, this.beam, this.dust, this.spark);
    // studio floor and block plinth for the other two looks
    const sc = document.createElement('canvas'); sc.width = sc.height = 128; const c = sc.getContext('2d'), l = c.createRadialGradient(64, 64, 4, 64, 64, 62); l.addColorStop(0, 'rgba(20,16,12,.55)'); l.addColorStop(.5, 'rgba(20,16,12,.2)'); l.addColorStop(1, 'rgba(20,16,12,0)'); c.fillStyle = l; c.fillRect(0, 0, 128, 128);
    this.studio = new T.Group(); const disc = new T.Mesh(new T.CylinderGeometry(.74, .78, .07, 72), new T.MeshStandardMaterial({ color: '#cfc4b6', roughness: .42 })); disc.position.y = -.036; disc.receiveShadow = true;
    const ringM = new T.MeshStandardMaterial({ color: '#ff8a5c', roughness: .4 }); this.ringM = ringM; const ring = new T.Mesh(new T.TorusGeometry(.765, .012, 8, 90), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = -.03;
    const sh = new T.Mesh(new T.PlaneGeometry(1.05, .75), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .002; const sh2 = sh.clone(); sh2.scale.set(2.3, 3, 1); sh2.position.y = -.08; this.studio.add(sh2, disc, ring, sh);
    this.blocks = new T.Group(); const geo = new T.BoxGeometry(.2, .2, .2), im = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ roughness: .8 }), 200), M4 = new T.Matrix4(), col = new T.Color(); let k = 0; const pal = ['#e9a91c', '#e09a10', '#f2bb35', '#d9472b', '#1f6cb8', '#e5dcc6'];
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const d = Math.max(Math.abs(x), Math.abs(z)), rr = Math.hypot(x, z); if (rr > 4.4) continue; const h = Math.abs(Math.sin(x * 91.7 + z * 47.3)); const y = d < 3 ? -.1 : -.1 - Math.round(h * 2) * .1; M4.setPosition(x * .2, y, z * .2); im.setMatrixAt(k, M4); im.setColorAt(k++, col.set(d < 3 ? pal[(x + z & 1) ? 0 : 2] : pal[3 + Math.floor(h * 2.99)])); }
    im.count = k; im.receiveShadow = true; const sh3 = sh.clone(); sh3.scale.set(.95, .8, 1); this.blocks.add(im, sh3); this.rig.add(this.studio, this.blocks);
    this.label = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })); this.label.renderOrder = 5; this.rig.add(this.label);
  }
  setLabel(name, tag, theme, accent) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1400; c.height = 300; const f = (w, s) => `${w} ${s}px Sora, system-ui, sans-serif`;
    let s = 132; g.font = f(800, s); const w = g.measureText(name).width; if (w > 1300) s *= 1300 / w;
    const ink = theme === 'holo' ? '#eafffb' : theme === 'real' ? '#1f1b18' : '#ffffff', tagInk = theme === 'holo' ? '#ff8b45' : theme === 'real' ? '#c24a0c' : '#fff3b8';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    if (tag) { let q = 52; g.font = f(700, q); const tw = g.measureText(tag).width; if (tw > 1300) q *= 1300 / tw; g.font = f(700, q); if (theme === 'block') { g.lineWidth = 12; g.strokeStyle = '#1c4f80'; g.lineJoin = 'round'; g.strokeText(tag, 700, 82); } g.fillStyle = tagInk; g.fillText(tag, 700, 82); }
    g.font = f(800, s); if (theme === 'holo') { g.shadowColor = accent; g.shadowBlur = 44; } if (theme === 'block') { g.lineWidth = 22; g.lineJoin = 'round'; g.strokeStyle = '#1c4f80'; g.strokeText(name, 700, 222); }
    g.fillStyle = ink; g.fillText(name, 700, 222); if (theme === 'holo') { g.shadowBlur = 14; g.fillText(name, 700, 222); }
    this.label.material.map?.dispose(); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; this.label.material.map = t; this.label.material.needsUpdate = true; this.label.scale.set(1.62, 1.62 * 300 / 1400, 1);
  }
  // src: { mode:'person'|'film'|'photo', person, face, sheet, meta, glb }
  async setFigure({ src, theme, accent, animate = true }) {
    const U = this.U, id = this.job = (this.job || 0) + 1; let warn = null, f = null, actor = null, film = null; U.uTint.value.set(accent);
    const person = async () => { const p = await loadPerson(src.person || 'office'); if (src.mode === 'person') try { const r = src.face ? await applyFace(this.r, p, src.face) : null; await dress(this.r, p, r?.ratio, src.color); } catch (e) { console.warn(e); warn = new Error('Your face could not be added'); } return p; };
    if (theme !== 'block' && src.glb) try { f = await buildModel(src.glb); } catch (e) { console.warn(e); warn = new Error('That 3D model could not be used'); }
    if (!f && theme === 'block') { const p = await person(); actor = new Actor(p); f = this.toBlock(src, p, actor); f.userData.actor = p.root; }
    else if (!f && src.mode === 'film') { film = new Film(src.sheet, src.meta); f = new T.Group(); f.add(film.root); f.userData.top = 1.78; }
    else if (!f && src.mode === 'photo') f = buildFigure(src.sheet, src.meta, U);
    else if (!f) { const p = await person(); actor = new Actor(p); f = new T.Group(); f.add(p.root); f.userData.top = 1.80; }
    if (id !== this.job) return; const old = this.fig;
    if (old) { this.film?.dispose(); this.spin.remove(old); const kill = o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }); }; old.traverse(kill); old.userData.actor?.traverse(kill); }
    this.actor = actor; this.film = film; this.mode = src.glb && theme !== 'block' ? 'glb' : src.mode; this.theme = theme; const holo = theme === 'holo', bl = theme === 'block', bust = src.mode === 'photo' && src.meta.kind === 'bust' && !bl && !src.glb;
    f.scale.setScalar(bust ? 1.45 : 1); f.position.y = bust ? .12 : 0; this.fig = f; this.spin.add(f); this.topY = Math.min(2, f.userData.top * f.scale.y + f.position.y); f.traverse(o => { o.layers.set(holo ? 1 : 0); for (const m of [].concat(o.material || [])) if (m.isMeshStandardMaterial) { m.clippingPlanes = [this.clip]; if (holo) { m.envMapIntensity = .5; } } });
    this.compose.visible = holo; this.pad.visible = holo; this.holoParts.forEach(o => o.visible = holo); this.studio.visible = theme === 'real'; this.blocks.visible = bl; this.ringM.color.set('#ff6b1a'); this.scene.environmentIntensity = holo ? .6 : bl ? .22 : .62;
    this.hemi.intensity = holo ? .45 : bl ? .75 : .45; this.sun.intensity = holo ? 2.7 : bl ? 2.5 : 2.3; this.rim.intensity = holo ? 2.6 : 1.7; this.rim2.intensity = holo ? 2.6 : .5; this.r.toneMappingExposure = bl ? 1.12 : .92; this.sun.castShadow = !holo;
    if (animate) this.appear(); if (warn) throw warn;
  }
  toBlock(src, p, actor) { // photograph the person from three sides, then rebuild from cubes
    const cut = (sh, x, y, w, h) => { const c = canvas(w, h); c.getContext('2d', { willReadFrequently: true }).drawImage(sh, x, y, w, h, 0, 0, w, h); return c; }, box = c => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 150) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } let m = 0, k = 0; for (let y = y0; y < y0 + (y1 - y0) * .11; y++) for (let x = x0; x <= x1; x++) if (d[(y * c.width + x) * 4 + 3] > 150) { m += x; k++; } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: k ? m / k : (x0 + x1) / 2 }; };
    if (src.mode === 'film') { const m = src.meta, at = i => { i = ((Math.round(i) % m.n) + m.n) % m.n; return cut(src.sheet, (i % m.cols) * m.cw, Math.floor(i / m.cols) * m.ch, m.cw, m.ch); }, v = { front: at(0), back: at(m.n / 2), side: at(m.n / 4 * (m.dir || 1)) }, b = box(v.front); return buildBlock(v, b, box(v.back), box(v.side), { cx: b.cx, head: .056, chin: .132, torso: .095, hip: .50, arm: .062, bare: true }); }
    if (src.mode === 'photo' && src.meta.kind === 'full') { const b = box(src.sheet), fc = src.meta.face; return buildBlock({ front: src.sheet }, b, null, null, { cx: fc.x + fc.w / 2, head: Math.min(.075, fc.w * .56 / b.h), chin: Math.min(.17, (fc.y + fc.h - b.y) / b.h), torso: .1, hip: .52, arm: .06 }); }
    actor.update(.3); const s = new T.Scene(); s.environment = this.env; s.environmentIntensity = .5; const k = new T.DirectionalLight(0xffffff, .95); k.position.set(-1, 2.5, 4); const k2 = k.clone(); k2.position.set(1, 2.5, -4); s.add(p.root, k, k2, new T.HemisphereLight(0xffffff, 0xaaaaaa, .35)); p.root.traverse(o => o.layers.set(0));
    const W = 384, Hh = 768, rt = new T.WebGLRenderTarget(W, Hh, { samples: 4, colorSpace: T.SRGBColorSpace }), cam = new T.OrthographicCamera(-.48, .48, 1.9, -.02, .1, 12), shot = a => { cam.position.set(Math.sin(a) * 5, 0, Math.cos(a) * 5); cam.rotation.set(0, a, 0); const cc = this.r.getClearAlpha(); this.r.setClearAlpha(0); this.r.setRenderTarget(rt); this.r.clear(); this.r.render(s, cam); const b = new Uint8Array(W * Hh * 4); this.r.readRenderTargetPixels(rt, 0, 0, W, Hh, b); this.r.setRenderTarget(null); this.r.setClearAlpha(cc); const c = canvas(W, Hh), g = c.getContext('2d', { willReadFrequently: true }), im = g.createImageData(W, Hh); for (let y = 0; y < Hh; y++) im.data.set(b.subarray((Hh - 1 - y) * W * 4, (Hh - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0); return c; };
    const v = { front: shot(0), back: shot(Math.PI), side: shot(Math.PI / 2) }; rt.dispose(); s.remove(p.root); const b = box(v.front); return buildBlock(v, b, box(v.back), box(v.side), { cx: b.cx, head: .052, chin: .132, torso: .098, hip: .50, arm: .062, bare: true });
  }
  async playClip(url, meta) { if (this.film) { this.yaw = Math.round(this.yaw / 6.2832) * 6.2832; this.vel = 0; await this.film.play(url, meta); } }
  stopClip() { this.film?.stop(); }
  appear() { this.reveal = still ? 1.2 : 0; this.hi = this.greetOn !== false && !still; }
  gesture(n) { this.actor?.gesture(n); }
  size() { const e = this.cv.parentElement, w = e.clientWidth, h = e.clientHeight; if (!w || !h) return; this.w = w; this.h = h; this.r.setSize(w, h, false); const px = this.r.getPixelRatio(); this.rt.setSize(w * px, h * px); this.compose.material.uniforms.res.value.set(w * px, h * px); this.cam.aspect = w / h; this.frame(); }
  setPads(top, bottom) { this.pads = { top, bottom }; this.frame(); }
  frame() { // fit pad to name between the header and the buttons
    const { w, h } = this; if (!w) return; const c = this.cam; c.clearViewOffset(); c.aspect = w / h; if (this.ar) { c.updateProjectionMatrix(); return; }
    const y0 = -.27, y1 = (this.topY || 1.75) + .42, area = Math.max(140, h - this.pads.top - this.pads.bottom), tan = Math.tan(FOV * Math.PI / 360);
    const dV = (y1 - y0) / (2 * tan * area / h), dH = 1.58 / (2 * tan * w / h), d = Math.max(dV, dH), mid = (y0 + y1) / 2; this.dist = d;
    c.position.set(0, mid + d * .16, d); c.quaternion.identity(); c.lookAt(0, mid, 0); c.updateProjectionMatrix();
    const off = (this.pads.top + area / 2) - h / 2; c.setViewOffset(w, h, 0, -off, w, h); c.updateMatrixWorld(); this.onframe?.();
  }
  project(x, y, z) { const v = new T.Vector3(x, y, z).applyMatrix4(this.rig.matrixWorld).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, behind: v.z > 1 }; }
  input() {
    const e = this.cv, P = new Map(); let pinch = null;
    e.addEventListener('pointerdown', ev => { e.setPointerCapture(ev.pointerId); P.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); this.drag = true; this.vel = 0; pinch = null; this.ondrag?.(); });
    e.addEventListener('pointermove', ev => {
      const p = P.get(ev.pointerId); if (!p) return; const dx = ev.clientX - p.x, dy = ev.clientY - p.y; p.x = ev.clientX; p.y = ev.clientY;
      if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch && this.ar) { this.setScale(this.ar.scale * d / pinch); this.onscale?.(this.ar.scale); } else this.yaw += dx * .005; pinch = d; return; }
      if (this.ar && !this.ar.locked) { this.ar.x = Math.min(1, Math.max(-1, this.ar.x + 2 * dx / this.w)); this.ar.y = Math.min(1, Math.max(-1, this.ar.y - 2 * dy / this.h)); }
      else { this.yaw += dx * .011; this.vel = dx * .011 * 60; }
    });
    let dn = null; e.addEventListener('pointerdown', ev => { dn = { x: ev.clientX, y: ev.clientY, t: performance.now() }; }); e.addEventListener('pointerup', ev => { if (dn && performance.now() - dn.t < 320 && Math.hypot(ev.clientX - dn.x, ev.clientY - dn.y) < 9) this.ontap?.(); });
    const up = ev => { P.delete(ev.pointerId); if (!P.size) this.drag = false; pinch = null; }; e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
    e.addEventListener('wheel', ev => { if (!this.ar) return; ev.preventDefault(); this.setScale(this.ar.scale * (1 - ev.deltaY * .001)); this.onscale?.(this.ar.scale); }, { passive: false });
    e.addEventListener('keydown', ev => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (k) { this.yaw += k * .25; ev.preventDefault(); } });
  }
  // --- camera mode ---
  startAR() { this.ar = { x: 0, y: .16, scale: .56, locked: false, base: null }; this.yaw = 0; this.frame(); }
  stopAR() { this.ar = null; this.rig.position.set(0, 0, 0); this.rig.quaternion.identity(); this.rig.scale.setScalar(1); this.frame(); }
  setScale(s) { if (this.ar) this.ar.scale = Math.min(1.3, Math.max(.22, s)); }
  orient(alpha, beta, gamma, screen) { const r = Math.PI / 180, q = (this.dev ??= new T.Quaternion()); q.setFromEuler(new T.Euler(beta * r, alpha * r, -gamma * r, 'YXZ')); q.multiply(new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)); q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -screen * r)); this.hasMotion = true; }
  lock(on) { const a = this.ar; if (!a) return; a.locked = on; if (on) { a.base = this.dev ? this.dev.clone().invert() : null; this.q.identity(); this.appear(); } else { const p = this.project(0, .9, 0); if (!p.behind) { a.x = Math.min(.8, Math.max(-.8, p.x / this.w * 2 - 1)); a.y = Math.min(.8, Math.max(-.8, 1 - p.y / this.h * 2)); } else { a.x = 0; a.y = .16; } } }
  offscreen() { if (!this.ar?.locked) return null; const p = this.project(0, .9, 0); if (!p.behind && p.x > -40 && p.x < this.w + 40 && p.y > -80 && p.y < this.h + 80) return null; const l = new T.Vector3(0, .9, 0).applyMatrix4(this.rig.matrixWorld).applyMatrix4(this.cam.matrixWorldInverse); return Math.abs(l.x) > Math.abs(l.y) * .8 ? (l.x < 0 ? 'left' : 'right') : (l.y > 0 ? 'up' : 'down'); }
  arTick(dt) {
    const a = this.ar, c = this.cam, D = 6, tan = Math.tan(FOV * Math.PI / 360), H = 2 * tan * D, s = a.scale * H / 2.5;
    c.position.set(0, 0, 0); if (a.locked && a.base && this.dev) { const t = a.base.clone().multiply(this.dev); this.q.slerp(t, 1 - Math.exp(-22 * dt)); } else this.q.slerp(new T.Quaternion(), 1 - Math.exp(-14 * dt)); c.quaternion.copy(this.q);
    this.rig.scale.setScalar(s); if (!a.locked) { const tilt = .2; this.rig.rotation.set(tilt, 0, 0); this.rig.position.set(a.x * H / 2 * c.aspect, a.y * H / 2 - .9 * s, -D); }
    c.updateMatrixWorld(); this.rig.updateMatrixWorld();
  }
  tick(dt) {
    const U = this.U; this.t += dt; U.uTime.value = still ? 0 : this.t;
    if (this.reveal < 1.2) this.reveal = Math.min(1.2, this.reveal + dt / 1.5); if (this.hi && this.reveal > .92) { this.hi = false; this.actor?.greet(); this.ongreet?.(); } U.uReveal.value = this.reveal; this.spark.visible = this.reveal < 1.05;
    if (!this.drag) { this.yaw += this.vel * dt; this.vel *= Math.exp(-2.6 * dt); if (Math.abs(this.vel) < .05) { const home = Math.round(this.yaw / 6.2832) * 6.2832; if (this.talking || this.t - (this.touch || 0) > 5) this.yaw = ease(this.yaw, home, 1.6, dt); } } else this.touch = this.t;
    const t = this.t, L = this.talking ? this.level : 0, flat = this.mode === 'photo' && this.theme !== 'block'; if (flat) { this.yaw = Math.max(-.62, Math.min(.62, this.yaw)); if (!this.drag) this.yaw = ease(this.yaw, 0, 3, dt); }
    const sway = this.drag || still || this.film ? 0 : Math.sin(t * .4) * (this.talking ? .05 : .12), film = this.film && this.theme !== 'block';
    if (film) { this.film.angle(this.yaw); if (this.film.v && Math.abs(this.yaw % 6.2832) > .3 && this.drag) this.film.stop(); this.spin.rotation.y = this.ar ? 0 : Math.atan2(this.cam.position.x, this.cam.position.z); } else this.spin.rotation.y = this.yaw + sway;
    if (this.actor) { this.actor.talking = this.talking; this.actor.level = this.level; this.actor.shape = this.shape; this.actor.update(still ? dt * .3 : dt); }
    const P = this.fig?.userData.P; if (P && this.actor) this.pose(P, dt); U.uNod.value = L * .07 * Math.sin(t * 6.3) + .012 * Math.sin(t * .9); U.uTurn.value = L * .10 * Math.sin(t * 1.7) + .04 * Math.sin(t * .37);
    this.fig?.userData.mixer?.update(dt);
    this.label.position.set(0, (this.topY || 1.75) + .2, .02); this.label.material.opacity = Math.min(1, Math.max(0, this.reveal * 2 - 1));
    if (this.ar) this.arTick(dt); this.rig.updateMatrixWorld(); U.uRoot.value.copy(this.rig.matrixWorld).invert();
    if (this.theme === 'holo') { const v = this.compose.material.uniforms, px = this.r.getPixelRatio(), a = this.project(0, 0, 0), b = this.project(0, 1.85, 0); v.ft.value.set(a.x * px, (this.h - a.y) * px); v.hd.value.set(b.x * px, (this.h - b.y) * px); this.compose.visible = !a.behind; this.clip.constant = 99; this.compose.visible = false; this.cam.layers.set(1); this.r.setRenderTarget(this.rt); this.r.setClearColor(0, 0); this.r.clear(); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); this.cam.layers.set(0); this.compose.visible = !a.behind; }
    else { const up = new T.Vector3(0, -1, 0), y = this.reveal >= 1.1 ? 9 : this.reveal * 1.95; this.clip.setFromNormalAndCoplanarPoint(up, new T.Vector3(0, y, 0)).applyMatrix4(this.rig.matrixWorld); }
    this.r.render(this.scene, this.cam);
  }
  pose(P, dt) { // the cube body copies the real person's bones
    const B = this.actor.p.bones, g = this.tmp ??= { a: new T.Vector3(), b: new T.Vector3(), q: new T.Quaternion(), i: new T.Quaternion(), d: new T.Vector3(0, -1, 0) }; if (!this.bn) this.bn = {}; const find = n => B[n] || Object.values(B).find(x => x.name.replace(/[_ ]/g, '') === n.replace(/[_ ]/g, '')); this.actor.p.root.updateMatrixWorld(true);
    const dir = (from, to) => g.b.setFromMatrixPosition(find(to).matrixWorld).sub(g.a.setFromMatrixPosition(find(from).matrixWorld)).normalize(), k = 1 - Math.exp(-14 * dt);
    const aim = (node, from, to, parent, tame = 1) => { dir(from, to); g.b.x *= tame; g.b.normalize(); if (parent) { g.i.copy(parent.quaternion).invert(); g.b.applyQuaternion(g.i); } g.q.setFromUnitVectors(g.d, g.b); node.quaternion.slerp(g.q, k); };
    aim(P.armL, 'Bip01_R_UpperArm', 'Bip01_R_Forearm', null, .55); aim(P.armLe, 'Bip01_R_Forearm', 'Bip01_R_Hand', P.armL); aim(P.armR, 'Bip01_L_UpperArm', 'Bip01_L_Forearm', null, .55); aim(P.armRe, 'Bip01_L_Forearm', 'Bip01_L_Hand', P.armR); aim(P.legL, 'Bip01_R_Thigh', 'Bip01_R_Calf', null, .25); aim(P.legR, 'Bip01_L_Thigh', 'Bip01_L_Calf', null, .25);
    const h = find('Bip01_Head'), nk = dir('Bip01_Spine2', 'Bip01_Head'), L = this.talking ? this.level : 0; P.head.rotation.x += ((-nk.z * .2 + L * .10 * Math.sin(this.t * 7)) - P.head.rotation.x) * k; g.a.set(0, 0, 1); h.getWorldQuaternion(g.q); if (!this.h0 || this.hb !== h) { this.h0 = g.q.clone().invert(); this.hb = h; } g.q.multiply(this.h0); const e = new T.Euler().setFromQuaternion(g.q, 'YXZ'); P.head.rotation.y += (Math.max(-.6, Math.min(.6, e.y)) - P.head.rotation.y) * k; P.torso.scale.y = 1 + .006 * Math.sin(this.t * 1.9);
  }
}
