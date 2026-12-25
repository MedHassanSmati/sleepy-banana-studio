// Sleepy Banana Studio: the 3D world. One canvas behind the page; scrolling moves the camera.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { createAudio } from '../sound/audio.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';

const $ = i => document.getElementById(i), B = document.body, V3 = THREE.Vector3;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const spring = (o, k, target, st, da, dt) => { o[k + 'V'] = (o[k + 'V'] || 0) + ((target - o[k]) * st - (o[k + 'V'] || 0) * da) * dt; o[k] += o[k + 'V'] * dt; };

// ------------------------------------------------------------------ renderer, light
const cv = $('world');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.setClearColor(0, 0);
const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .1, 140);
{ const p = new THREE.PMREMGenerator(R); S.environment = p.fromScene(new RoomEnvironment(), .04).texture; p.dispose(); }
const hemi = new THREE.HemisphereLight('#ffffff', '#5b6bd8', 1), key = new THREE.DirectionalLight('#ffffff', 2);
key.castShadow = true; key.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048); key.shadow.radius = 5; key.shadow.normalBias = .04; key.shadow.bias = -.0005;
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 1, far: 34 }); S.add(hemi, key, key.target);
const rim = { value: new THREE.Color('#8fb0ff') }, rimK = { value: .5 };
function soft(m) { m.onBeforeCompile = s => { s.uniforms.rimC = rim; s.uniforms.rimK = rimK;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimC;uniform float rimK;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=max(vec3(0.),mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,1.32));').replace('#include <opaque_fragment>', 'outgoingLight+=rimC*rimK*pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.)*(.55+.45*normal.y);\n#include <opaque_fragment>'); }; return m; }
const MAT = {
  vinyl: soft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .44, envMapIntensity: .45 })),
  felt: soft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, envMapIntensity: .35 })),
  gloss: soft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .12, envMapIntensity: .8 })),
  metal: soft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .26, metalness: .8, envMapIntensity: 1.5 })),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true })
};
const farMat = soft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .5 }));
const cloudMat = soft(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: .5 }));

// ------------------------------------------------------------------ loading
const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), lib = {}, clips = {};
async function load(file, onP) {
  const g = await L.loadAsync(new URL('../models/' + file, import.meta.url).href, onP);
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => { if (!o.isMesh) return; const m = MAT[o.material.name]; if (m) o.material = m; else if (o.material.map) { o.material = soft(new THREE.MeshStandardMaterial({ map: o.material.map, roughness: .45, envMapIntensity: .45 })); } else { o.material = soft(o.material); o.material.envMapIntensity = .5; } o.castShadow = o.receiveShadow = true; });
  for (const c of [...g.scene.children]) lib[c.name] = c;
  for (const a of g.animations) clips[a.name] = a;
}
function get(name, copy) { const o = copy ? lib[name].clone(true) : lib[name], n = {}; o.position.set(0, 0, 0); o.traverse(c => { const k = c.name.replace(/_\d+$/, ''); if (k.startsWith(name + '_') && !c.isMesh) n[k.slice(name.length + 1)] = c; }); for (const k in n) { n[k].p0 = n[k].position.clone(); n[k].r0 = n[k].rotation.clone(); } o.n = n; return o; }
const geo = name => { let m; lib[name].traverse(c => { if (c.isMesh && !m) m = c; }); const g = m.geometry.clone(); m.updateWorldMatrix(true, false); const k = new THREE.Matrix4().copy(lib[name].matrixWorld).invert().multiply(m.matrixWorld);
  // quantised positions: write them out as floats before moving them
  for (const a of ['position', 'normal']) { const s = g.attributes[a], f = new Float32Array(s.count * 3); for (let i = 0; i < s.count; i++) { f[i * 3] = s.getX(i); f[i * 3 + 1] = s.getY(i); f[i * 3 + 2] = s.getZ(i); } g.setAttribute(a, new THREE.BufferAttribute(f, 3)); }
  g.applyMatrix4(k); return g; };
const face = (o, up) => { const n = o.n; for (const k in n) if (k.includes('Awake')) n[k].visible = up; else if (k.includes('Asleep')) n[k].visible = !up; };

// ------------------------------------------------------------------ sound: real recordings, see sound/CREDITS.txt
let A = null, amb = null, ambName = '';
const snd = (n, o) => A?.play(n, o), sideOf = v => { tmpS.copy(v).project(cam); return clamp(tmpS.x, -1, 1) * .7; }, tmpS = new V3();
function sndButton() { const m = A?.muted; $('snd').classList.toggle('no', !!m); $('snd').setAttribute('aria-pressed', !m); $('snd').setAttribute('aria-label', m ? 'Turn the sound on' : 'Turn the sound off'); }
async function loadSound() { try { const { default: pack } = await import('../sound/pack.js'); A = createAudio({ pack, store: 'sb-sound', light: touch }); G.snz = 1.5; sndButton(); $('snd').hidden = false; G.beds = Object.fromEntries(Object.entries(pack.sounds).filter(([, s]) => s.loop && s.family === 'nature').map(([k, s]) => [s.group || k, k])); Object.values(G.beds).forEach(A.load); A.ready(); window.__sb.A = A; } catch (e) { console.warn('no sound', e); } }
// what plays behind: a lullaby at night, all its instruments in the dream, only birds in the morning
function mood(dt) { if (!A) return; const up = G.up && !st.in, off = st.off > .5, a = up ? 'morning' : st.in && st.t < 5.4 ? 'dreamair' : 'nightair', heat = off ? 0 : st.in ? (st.t > 5.4 ? .4 : 1) : .4;
  if (a !== ambName && A.ctx?.state === 'running' && A.loaded(G.beds[a])) { amb?.stop(.8); ambName = a; amb = snd(a, { vol: .8 }); } const song = up ? null : 'lullaby'; if (song !== G.song) { G.song = song; A.music(song); } if (heat !== G.heat && A.song) { G.heat = heat; A.intensity(heat); } if (!A.song) G.heat = -1;
  if (st.in !== G.wasIn) { if (G.wasIn !== undefined) snd(st.in ? 'dive' : 'whoosh'); G.wasIn = st.in; } const s = Math.round(st.t); if (s !== G.sec) { if (G.sec !== undefined && s > 1 && st.in) snd('whoosh', { vol: .8 }); G.sec = s; }
  G.snz -= dt; if (G.snz < 0) { G.snz = rnd(3.4, 4.4); if (!up && !off && G.noise < 45) snd('snooze', { vol: st.in ? .45 : .8, pan: st.in ? 0 : .3 }); } }

// ------------------------------------------------------------------ flying bits: 3D stars, Z letters, sound rings
const tmp = new THREE.Object3D(), Q = [];
class Pool { constructor(g, m, n) { this.m = new THREE.InstancedMesh(g, m, n); this.m.frustumCulled = false; this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.p = Array.from({ length: n }, () => ({ t: 9, l: 1 })); this.i = 0; S.add(this.m); }
  put(o) { Object.assign(this.p[this.i = (this.i + 1) % this.p.length], { t: 0, rx: 0, ry: 0, rz: 0, vx: 0, vy: 0, vz: 0, g: 0, w: 0, sway: 0 }, o); }
  step(dt) { this.p.forEach((p, i) => { p.t += dt; const u = p.t / p.l; if (u >= 1) { tmp.scale.setScalar(0); } else { p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; tmp.position.set(p.x + Math.sin(p.t * 2.2 + i) * p.sway, p.y, p.z); tmp.rotation.set(p.rx + p.w * p.t, p.ry + p.w * p.t * .7, p.rz + p.w * p.t * .4 + Math.sin(p.t * 2 + i) * p.sway); if (p.face) tmp.quaternion.copy(cam.quaternion); const k = p.grow ? mix(p.s * .25, p.s, 1 - (1 - u) ** 3) : p.s * Math.min(1, u * 9) * Math.min(1, (1 - u) * 3); tmp.scale.setScalar(k); } tmp.updateMatrix(); this.m.setMatrixAt(i, tmp.matrix); }); this.m.instanceMatrix.needsUpdate = true; } }
let stars, zeds, rings;
function burst(v, n = 16, k = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, e = rnd(-.4, 1), s = rnd(2, 5) * k; stars.put({ x: v.x, y: v.y, z: v.z + .2, vx: Math.cos(a) * s, vy: e * s + 1.6, vz: Math.sin(a) * s * .7, g: 7, s: rnd(.07, .2) * k, l: rnd(.6, 1.2), w: rnd(-7, 7), rx: rnd(0, 6), ry: rnd(0, 6) }); } }
const zzz = (v, s = .3) => zeds.put({ x: v.x, y: v.y, z: v.z, vx: rnd(-.3, -.1), vy: .62, s: s * rnd(.8, 1.2), l: 2.8, sway: .16, ry: rnd(-.3, .3) });

// ------------------------------------------------------------------ scene one: the tower of mattresses
const BED = new THREE.Group(), DREAM = new THREE.Group(), tower = new THREE.Group(); S.add(BED, DREAM); BED.add(tower); DREAM.visible = false;
let hero, wide = true, W = 1, H = 1;
const mob = [], toys = [], drift = [];
const G = { noise: 0, slept: 0, best: 0, on: false, up: false, next: 2.2, hushed: 0, dream: 1, dreamV: 0, wob: 0, wobV: 0, jump: 0, jumpV: 0, blink: 0 };
try { G.best = +localStorage.getItem('sb-best') || 0; } catch { }
const POKED = ['Five more minutes…', 'Mmh. No.', 'Is it Monday?', 'I was winning.', "I'm not asleep. I'm resting my eyes.", 'Zzz… boss level…'], WOKE = ['Who. Was. That.', 'I had one level left!', 'This had better be a five-star review.'];
const KIND = {
  clock: { say: 'alarm clock', y: .1, f(n, t, k) { n.Hammer.rotation.z = Math.sin(t * 55) * .32 * k; n.BellL.rotation.z = Math.sin(t * 60) * .07 * k; n.BellR.rotation.z = -Math.sin(t * 57) * .07 * k; n.Body.rotation.z = Math.sin(t * 38) * .06 * k; n.Body.position.y = n.Body.p0.y + Math.abs(Math.sin(t * 9)) * .22 * k; n.LegL.rotation.z = -Math.abs(Math.sin(t * 9)) * .4 * k; n.LegR.rotation.z = Math.abs(Math.sin(t * 9)) * .4 * k; n.ArmL.rotation.z = -.5 * k + Math.sin(t * 22) * .5 * k; n.ArmR.rotation.z = .5 * k + Math.sin(t * 22 + 1) * .5 * k; } },
  rooster: { say: 'rooster', y: .05, f(n, t, k) { const c = Math.max(0, Math.sin(t * 5)) * k; n.Head.position.y = n.Head.p0.y + c * .16; n.Head.rotation.x = -c * .5; n.Head.scale.y = 1 + c * .14; n.Jaw.rotation.x = c * .75 + Math.sin(t * 40) * .08 * c; n.WingL.rotation.z = -c * 1.2 - Math.sin(t * 30) * .2 * c; n.WingR.rotation.z = c * 1.2 + Math.sin(t * 30) * .2 * c; n.Body.rotation.x = -c * .14; n.Tail.rotation.x = c * .3; } },
  phone: { say: 'phone', y: .02, f(n, t, k) { const r = (Math.sin(t * 6) > -.3 ? 1 : .15) * k; n.Body.rotation.z = Math.sin(t * 70) * .08 * r; n.Body.position.x = n.Body.p0.x + Math.sin(t * 83) * .05 * r; n.Body.position.y = n.Body.p0.y + Math.abs(Math.sin(t * 12)) * .12 * r; n.ArmL.rotation.z = Math.sin(t * 24) * .6 * k; n.ArmR.rotation.z = Math.cos(t * 24) * .6 * k; } },
  mosquito: { say: 'mosquito', y: .75, fly: true, f(n, t, k) { n.WingL.rotation.y = Math.sin(t * 75) * .8 * k; n.WingR.rotation.y = -Math.sin(t * 75) * .8 * k; n.Body.position.set(n.Body.p0.x + Math.sin(t * 3.1) * .4 * k, n.Body.p0.y + (Math.sin(t * 4.7) * .25 + .25) * k, n.Body.p0.z + Math.cos(t * 2.3) * .3 * k); n.Body.rotation.z = Math.sin(t * 3.1) * .25 * k; } },
  trumpet: { say: 'trumpet', y: .02, f(n, t, k) { const c = Math.max(0, Math.sin(t * 7)) * k; n.Body.scale.set(1 + c * .14, 1 - c * .1, 1 + c * .14); n.Horn.rotation.z = c * .16; n.Horn.scale.setScalar(1 + c * .1); n.Valve1.position.y = n.Valve1.p0.y - Math.max(0, Math.sin(t * 11)) * .07 * k; n.Valve2.position.y = n.Valve2.p0.y - Math.max(0, Math.sin(t * 11 + 2)) * .07 * k; n.Valve3.position.y = n.Valve3.p0.y - Math.max(0, Math.sin(t * 11 + 4)) * .07 * k; n.ArmL.rotation.z = -c * .9; n.ArmR.rotation.z = c * .9; n.LegL.rotation.z = -c * .3; n.LegR.rotation.z = c * .3; } },
  cat: { say: 'cat with a pot', y: .02, f(n, t, k) { const c = Math.abs(Math.sin(t * 8)); n.ArmR.rotation.z = (c * 1.15 - .1) * k; n.ArmR.rotation.x = c * .5 * k; n.ArmL.rotation.x = -Math.max(0, 1 - c * 4) * .16 * k; n.Head.rotation.z = Math.sin(t * 8) * .12 * k; n.Tail.rotation.y = Math.sin(t * 5) * .5 * k; n.Body.position.y = n.Body.p0.y + Math.max(0, 1 - c * 3) * .08 * k; } }
};
// x, y, z of every cloud: [wide screen, phone]
const SPOT = { clock: [[-3.15, .1, 1.2], [-2.3, .55, 1.6]], rooster: [[3.75, -.75, 1.3], [2.05, -.95, 2.9]], phone: [[-2.5, -1.95, 2.2], [-2.0, -1.2, 3]], mosquito: [[3.1, 4.3, -.6], [2.2, 4.3, -.6]], trumpet: [[3.95, 1.85, -.2], [2.45, 1.55, .6]], cat: [[1.75, -1.85, 2.6], [-2.35, 2.35, -.2]] };
class Toy {
  constructor(name) { this.name = name; this.k = KIND[name]; this.o = get(name); this.g = new THREE.Group(); this.a = 0; this.on = false; this.t = rnd(0, 9); this.sq = 1; this.z = rnd(0, 3); this.g.add(this.o);
    if (!this.k.fly) { this.c = get('cloud' + (name.length % 2 + 1), true); this.c.traverse(m => { if (m.isMesh) { m.material = cloudMat; m.castShadow = false; } }); this.c.scale.set(.95, .72, 1); this.c.position.y = -.82; this.c.rotation.y = rnd(-.3, .3); this.g.add(this.c); }
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); this.hit.position.y = this.k.fly ? 1 : .85; this.hit.toy = this; this.g.add(this.hit); this.o.rotation.y = rnd(-.15, .15); face(this.o, false); tower.parent.add(this.g); }
  place() { const p = SPOT[this.name][wide ? 0 : 1]; this.p = p; this.g.scale.setScalar(wide ? .86 : .66); this.o.rotation.y = clamp(-p[0] * .09, -.42, .42); }
  mouth() { return this.g.localToWorld(new V3(0, this.k.fly ? 1.1 : 1.1, .6)); }
  noise(v = 1) { this.sn = { clock: 1.05, rooster: 2.3, phone: 1.7, mosquito: 1.5, trumpet: 1.35, cat: 1.25 }[this.name]; snd('n' + this.name, { vol: v, pan: sideOf(this.mouth()), keep: true }); }
  wake() { this.on = true; this.age = 0; if (!G.up) this.noise(); face(this.o, true); this.sqV = 7; }
  hush() { if (!this.on) return false; this.on = false; face(this.o, false); this.sqV = -9; this.z = .5; burst(this.mouth(), 18); if (!G.up) A?.step('hushed', { hold: 4, pan: sideOf(this.mouth()) }); return true; }
  step(dt, T) { this.t += dt; const want = this.on ? 1 : 0; this.a += (want - this.a) * Math.min(1, dt * (want ? 12 : 7)); if (this.on) this.age += dt; const loud = this.on ? 1 + Math.min(.5, this.age * .13) : 1;
    spring(this, 'sq', 1, 190, 13, dt); this.o.scale.set(loud * (2 - this.sq), loud * this.sq, loud * (2 - this.sq)); this.k.f(this.o.n, this.t, this.a);
    const br = Math.sin(this.t * 1.6) * .02 * (1 - this.a); this.o.position.y = br; this.o.rotation.z = (1 - this.a) * (this.k.fly ? 0 : .10 * Math.sin(this.t * .8)) ; this.o.rotation.x = (1 - this.a) * .1;
    const p = this.p; this.g.position.set(p[0] + Math.sin(T * .5 + p[1]) * .07, p[1] + Math.sin(T * .8 + p[0]) * .1, p[2]);
    if (this.on && !G.up && !st.in) { this.sn -= dt; if (this.sn < 0) this.noise(Math.min(1.25, .8 + this.age * .1)); }
    if (this.on) { this.z -= dt; if (this.z < 0) { this.z = .34; const v = this.mouth(); rings.put({ x: v.x, y: v.y, z: v.z + .2, s: (wide ? 1.25 : 1) * loud, l: .75, grow: true, face: true }); } } else { this.z -= dt; if (this.z < 0) { this.z = rnd(2.2, 4.2); if (!calm) zzz(this.g.localToWorld(new V3(-.55, 1.75, .3)), .17); } } }
}
const bubU = { mid: { value: new THREE.Color() }, top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, h: { value: 1 }, k: { value: 0 } };
const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: bubU,
  vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
  // inside it is already the sky of the dream, so the camera can pass through without a cut
  fragmentShader: 'uniform vec3 top,mid,bot;uniform float h,k;varying vec3 n,v;void main(){if(!gl_FrontFacing&&k<.35)discard;vec3 N=normalize(n);float f=1.-abs(dot(N,normalize(v)));float q=gl_FragCoord.y/h;vec3 s=q>.5?mix(mid,top,q*2.-1.):mix(bot,mid,q*2.);vec3 b=mix(bot,top,N.y*.5+.5);vec3 c=mix(b,s,k);float r=pow(f,2.6)*(1.-k);c+=r*vec3(1.,.93,1.)*.75;c+=.18*(1.-k)*sin(vec3(0.,2.1,4.2)+f*7.+N.y*3.)*f;float g=smoothstep(.965,.985,dot(N,normalize(vec3(-.55,.62,.58))));c+=g*(1.-k);gl_FragColor=vec4(c,mix(.62+.38*pow(f,1.5),1.,smoothstep(0.,.4,k)));}' }));
bubble.renderOrder = 3; const dots = [0, 1].map(i => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: '#f4f2ff' })); BED.add(m); return m; }); BED.add(bubble);
const inB = new THREE.Group(); BED.add(inB);

function buildBed() {
  stars = new Pool(geo('star'), MAT.vinyl, 110); zeds = new Pool(geo('zed'), MAT.vinyl, 26); rings = new Pool(new THREE.TorusGeometry(1, .035, 6, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .42, depthWrite: false }), 18);
  hero = get('Banana'); hero.n.Hat.r0 = hero.n.Hat.rotation.clone(); tower.add(hero); hero.position.set(-.05, 0, .1); face(hero, false);
  const hh = new THREE.Mesh(new THREE.CapsuleGeometry(1.35, 1.6, 4, 10), new THREE.MeshBasicMaterial({ visible: false })); hh.position.set(0, 1.9, .3); hh.hero = true; hero.add(hh); G.hit = hh;
  ['matA', 'matB', 'matC', 'matD', 'matB', 'matA', 'matD', 'matC', 'matB'].forEach((n, i) => { const m = get(n, true); m.position.set(i ? Math.sin(i * 2.4) * .3 : 0, -.8 - i * .8, i ? Math.cos(i * 1.7) * .18 : 0); m.rotation.y = i ? Math.sin(i * 3.1) * .13 : 0; m.i = i; if (i > 1) m.traverse(c => { c.castShadow = false; }); tower.add(m); mob.push(m); });
  for (const n in KIND) { const t = new Toy(n); t.place(); toys.push(t); }
  const strMat = new THREE.MeshBasicMaterial({ color: '#8d9be6' });
  const hang = (o, x, y, z, s, sw) => { const g = new THREE.Group(), l = new THREE.Mesh(new THREE.CylinderGeometry(.014 / s, .014 / s, 14 / s, 5), strMat); l.position.y = 7 / s + (sw.top || .9); o.castShadow = o.receiveShadow = false; g.add(o, l); g.scale.setScalar(s); g.position.set(x, y, z); g.sw = sw; BED.add(g); drift.push(g); return g; };
  G.moon = hang(get('moon'), 0, 0, 0, 1, { top: 1.2, a: .05, moon: 1 });
  const sg = geo('star'); for (const [x, y, z, s] of [[-8.6, 6.6, -6, .26], [-6.2, 7.3, -6, .2], [-4.4, 6.5, -6, .3], [5.9, 4.7, -6, .3], [3.4, 5.2, -6, .2], [7.0, 2.4, -7, .22]]) { const m = new THREE.Mesh(sg, MAT.vinyl); hang(m, x, y, z, s, { top: .95, a: .09, star: 1 }); }
  // a sea of clouds under the tower
  const cg = geo('cloudL'), n = 34, sea = new THREE.InstancedMesh(cg, cloudMat, n); for (let i = 0; i < n; i++) { const a = i * 2.399, r = 3.4 + Math.sqrt(i) * 2.2; tmp.position.set(Math.cos(a) * r, -5.8 - Math.random() * .9 - r * .09, Math.sin(a) * r - 3); tmp.rotation.set(0, rnd(-.5, .5), 0); tmp.scale.setScalar(rnd(1, 1.9)); tmp.updateMatrix(); sea.setMatrixAt(i, tmp.matrix); } sea.frustumCulled = false; BED.add(sea); G.sea = sea;
  const m1 = new THREE.Mesh(sg, MAT.vinyl); m1.scale.setScalar(.2); inB.add(m1); const m2 = new THREE.Mesh(cg, cloudMat); m2.scale.setScalar(.24); m2.position.set(0, -.42, 0); inB.add(m2);
}

// ------------------------------------------------------------------ scene two: the dream, falling from pillow to pillow
const isl = [], D = -13; let pilot, mix1 = [], carry, tray = [], hole, box, mail, padO, far;
const clickable = [];
function island(i, cush, az) { const g = new THREE.Group(); g.position.y = i * D; const p = get(cush, true); p.position.y = -1.22; g.add(p); g.az = az; g.p = p; DREAM.add(g); isl[i] = g; return g; }
function hitBox(g, r, y, fn, label) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); m.position.y = y; m.fn = fn; m.label = label; g.add(m); clickable.push(m); return m; }
function buildDream() {
  // clouds all the way down
  const n = 64, cl = new THREE.InstancedMesh(geo('cloudM'), farMat, n); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = rnd(9, 26); tmp.position.set(Math.cos(a) * r, rnd(9, 6 * D), -Math.abs(Math.sin(a)) * r * .7 - 7); if (tmp.position.y < 4.45 * D && tmp.position.x < 5) tmp.position.x = 5 + Math.random() * 14; tmp.rotation.set(0, rnd(-.6, .6), 0); tmp.scale.setScalar(rnd(.7, 2.3)); tmp.updateMatrix(); cl.setMatrixAt(i, tmp.matrix); } cl.frustumCulled = false; DREAM.add(cl);
  const sn = 40, sm = new THREE.InstancedMesh(geo('star'), MAT.vinyl, sn); for (let i = 0; i < sn; i++) { tmp.position.set((i % 2 ? 1 : -1) * rnd(7.5, 15), rnd(7, 6 * D), rnd(-12, -4)); tmp.rotation.set(0, rnd(-.5, .5), rnd(-.4, .4)); tmp.scale.setScalar(rnd(.08, .24)); tmp.updateMatrix(); sm.setMatrixAt(i, tmp.matrix); } sm.frustumCulled = false; DREAM.add(sm);
  // he flies ahead on his pillow
  pilot = new THREE.Group(); const b = get('Banana', true); face(b, false); b.position.set(0, .1, .1); const pl = get('cushB', true); pl.position.y = -1.15; pl.scale.set(1, 1, .8); pilot.add(b, pl); pilot.b = b; pilot.roll = 0; pilot.rollV = 0; pilot.position.set(0, 0, 0); DREAM.add(pilot); hitBox(pilot, 2.4, 1.6, () => { pilot.rollV = 11; snd('whoosh'); snd('mumble', { delay: .15 }); burst(pilot.getWorldPosition(new V3()), 22, 1.1); }, 'him');

  // 1 Carry Me
  { const g = island(1, 'cushA', .3); carry = new THREE.Group(); g.add(carry); const C = lib.Carrier, Rr = lib.Rider; C.scale.multiplyScalar(1.6); Rr.scale.multiplyScalar(1.95); carry.add(C);
    const bone = (o, n) => { let r; o.traverse(c => { if (!r && c.isBone && c.name.replace(/_\d+$/, '') === n) r = c; }); return r; };
    const mc = new THREE.AnimationMixer(C); const w = mc.clipAction(clips.Carrier_Walk); w.timeScale = 1.35; w.play(); mix1.push(mc);
    carry.C = C; carry.Rr = Rr; carry.neck = bone(C, 'Head'); carry.b = {}; for (const n of ['LegUpperL', 'LegUpperR', 'LegLowerL', 'LegLowerR', 'ArmUpperL', 'ArmUpperR', 'ArmLowerL', 'ArmLowerR', 'Head', 'Body']) { const q = bone(Rr, n); carry.b[n] = q; q.q0 = q.quaternion.clone(); }
    carry.add(Rr); carry.gun = get('blaster'); carry.gun.scale.setScalar(.85); carry.add(carry.gun); carry.zs = ['ZombieA', 'ZombieB'].map((n, i) => { const z = lib[n]; z.traverse(c => { if (c.isMesh) c.material.color?.set('#b9c49a'); }); z.scale.multiplyScalar(i ? 1.35 : 1.3); const m = new THREE.AnimationMixer(z); m.clipAction(clips[n + '_Walk']).play(); mix1.push(m); const h = new THREE.Group(); h.add(z); g.add(h); h.a = i * Math.PI + .5; h.down = 0; return h; }); carry.shot = 0;
    hitBox(g, 2.5, 1.5, () => { carry.shot = 1; snd('shoot'); snd('tumble', { delay: .16 }); const v = carry.gun.getWorldPosition(new V3()); burst(v, 26, 1.3); carry.zs.forEach(z => { z.down = 1.9; }); }, 'them'); }
  // 2 the little sliding puzzle
  { const g = island(2, 'cushB', -.28); const t = get('tray'); t.scale.setScalar(.98); const s = new THREE.Group(); s.rotation.x = .5; s.position.set(0, .12, 0); s.add(t); g.add(s); g.tilt = s; const COL = ['#ffd42e', '#ff7f6b', '#8a6bf5', '#5fa0ff']; hole = [2, 2];
    let i = 0; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { if (x == 2 && y == 2) continue; const b = get('block', true); b.n.Skin.traverse(m => { if (m.isMesh) { m.material = MAT.vinyl.clone(); soft(m.material); m.material.color.set(COL[i % 4]); } }); b.c = [x, y]; b.scale.setScalar(.98); b.up = 0; b.hop = 0; face(b, false); s.add(b); b.position.set((x - 1) * 1.02, .24, (y - 1) * 1.02); const h = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ visible: false })); h.position.y = .5; h.fn = () => slide(b, true); h.label = 'a block'; b.add(h); clickable.push(h); tray.push(b); i++; } tray.next = 1.5; }
  // 3 the thing that giggles
  { const g = island(3, 'cushC', .24); box = get('gift'); box.scale.setScalar(1.35); box.open = 0; box.openV = 0; box.hold = 0; g.add(box); hitBox(g, 1.9, 1.5, () => { box.hold = 2.4; snd('boxopen'); box.openV = 9; burst(box.localToWorld(new V3(0, 1.6, 0)), 40, 1.5); }, 'the box'); }
  // 4 the studio
  { const g = island(4, 'cushA', -.2); padO = get('pad'); padO.scale.setScalar(1.35); padO.rotation.x = -.12; padO.hop = 0; padO.hopV = 0; g.add(padO); padO.position.set(0, .1, -.35); hitBox(g, 2, 1, () => { padO.hopV = 6; snd('yawnpad'); burst(padO.localToWorld(new V3(0, 1, .4)), 18); }, 'the controller');
    const c = get('clock', true), k = get('cat', true); for (const [o, x, z, r] of [[c, -1.7, 1.15, .4], [k, 1.65, 1.2, -.4]]) { o.scale.setScalar(.6); o.position.set(x, .02, z); o.rotation.y = r; face(o, false); g.add(o); } g.kids = [c, k]; }
  // 5 the mailbox, on a cloud
  { const g = new THREE.Group(); g.position.y = 5 * D; DREAM.add(g); isl[5] = g; g.az = .42; mail = get('mailbox'); mail.scale.setScalar(1.25); mail.open = 0; mail.openV = 0; mail.want = 0; g.add(mail); for (const [n, x, y, z, s] of [['cloud1', 0, -.75, 0, 1.45], ['cloud2', -1.9, -1.05, .8, 1.05], ['cloud2', 1.9, -1.1, .5, 1.15]]) { const c = get(n, true); c.traverse(m => { if (m.isMesh) m.material = cloudMat; }); c.position.set(x, y, z); c.scale.setScalar(s); g.add(c); }
    hitBox(g, 1.9, 2, () => { mail.want = mail.want ? 0 : 1; snd(mail.want ? 'mailopen' : 'mailshut'); if (mail.want) burst(mail.localToWorld(new V3(0, 1.7, .8)), 24); }, 'the mailbox'); }
  DREAM.traverse(o => { if (o.isInstancedMesh) o.castShadow = o.receiveShadow = false; });
}
function slide(b, tap) { const dx = hole[0] - b.c[0], dy = hole[1] - b.c[1]; if (tap) { snd('slideb'); b.up = 1.4; face(b, true); b.hopV = 4; tray.next = 2.6; } if (Math.abs(dx) + Math.abs(dy) !== 1) return; const c = b.c; b.c = hole; hole = c; }

function stepDream(dt, T, st) { $('talk').style.visibility = 'hidden';
  for (let i = 1; i < 6; i++) { const g = isl[i]; g.visible = Math.abs(st - 1 - i) < 1.15; if (!g.visible) continue; g.position.y = i * D + Math.sin(T * .7 + i) * .12; g.rotation.y = g.az + Math.sin(T * .35 + i) * .06; g.rotation.z = Math.sin(T * .5 + i * 2) * .015; }
  if (isl[1].visible) { mix1.forEach(m => m.update(dt)); carry.shot = Math.max(0, carry.shot - dt * 1.6); const a = T * .55, r = .72; carry.position.set(Math.sin(a) * r, 0, Math.cos(a) * r * .7); carry.rotation.y = Math.sin(T * .55) * .35;
    // the small one sits on the big one's neck, legs over the shoulders
    const bob = Math.abs(Math.sin(T * 5.2)) * .06; carry.Rr.position.set(0, carry.seat + bob, -.16); carry.Rr.rotation.set(.05 + Math.sin(T * 5.2) * .05 - carry.shot * .25, 0, Math.sin(T * 2.6) * .07); carry.gun.position.set(0, carry.seat + 1.06 + bob, .8 - carry.shot * .2); carry.gun.rotation.x = -carry.shot * .3;
    const b = carry.b, at = (x, y, z) => carry.localToWorld(new V3(x, y, z)), sy = carry.seat + bob; for (const n in b) b[n].quaternion.copy(b[n].q0); b.Head.rotation.y += Math.sin(T * 1.1) * .25; carry.updateMatrixWorld(true);
    for (const s of ['L', 'R']) { const k = s === 'L' ? 1 : -1; aimBone(b['LegUpper' + s], b['LegLower' + s], at(k * .95, sy + .42, .5)); hang(b['LegLower' + s], b['LegUpper' + s], at(k * .78, sy - .35, 1.5)); aimBone(b['ArmUpper' + s], b['ArmLower' + s], at(k * .75, sy + .62, .3)); hang(b['ArmLower' + s], b['ArmUpper' + s], at(k * -.02, sy + 1.02, .8 - carry.shot * .2)); }
    carry.zs.forEach((z, i) => { z.down = Math.max(0, z.down - dt); const d = clamp(z.down * 3) * clamp((1.9 - z.down) * 6 + .3); if (!z.down) z.a += dt * .42; z.position.set(Math.sin(z.a) * 1.95, .02 + Math.sin(d * 3.14) * .5, Math.cos(z.a) * 1.75); z.rotation.set(-d * 1.5, z.a + Math.PI / 2 + .3, 0, 'YXZ'); }); }
  if (isl[2].visible) { tray.next -= dt; if (tray.next < 0) { tray.next = 1.25; const o = tray.filter(b => Math.abs(hole[0] - b.c[0]) + Math.abs(hole[1] - b.c[1]) === 1 && b !== tray.last); tray.last = pick(o); if (tray.last) slide(tray.last); }
    for (const b of tray) { const k = 1 - Math.exp(-dt * 11); b.position.x += ((b.c[0] - 1) * 1.02 - b.position.x) * k; b.position.z += ((b.c[1] - 1) * 1.02 - b.position.z) * k; if (b.up > 0) { b.up -= dt; if (b.up <= 0) face(b, false); } spring(b, 'hop', 0, 120, 9, dt); b.position.y = .24 + Math.max(0, b.hop); b.rotation.z = b.hop * .3; } }
  if (isl[3].visible) { box.hold = Math.max(0, box.hold - dt); const g = Math.max(0, Math.sin(T * .9)) ** 6; if (g > .3 && !box.gig) { box.gig = 1; if (Math.abs(st - 4) < .4) snd('giggles', { vol: .8 }); } if (g < .05) box.gig = 0; spring(box, 'open', box.hold > 0 ? 1.15 : .06 + .5 * (Math.sin(T * 1.3) > -.2 ? 1 : 0), 60, 7, dt); box.n.Lid.rotation.x = -box.open; box.n.Eyes.position.y = box.n.Eyes.p0.y + (box.hold > 0 ? -.45 : box.open * 1.15 - .08); box.n.Eyes.position.x = Math.sin(T * .8) * .16; box.rotation.z = Math.sin(T * 46) * .035 * g; box.position.y = Math.abs(Math.sin(T * 23)) * .06 * g; }
  if (isl[4].visible) { spring(padO, 'hop', 0, 90, 7, dt); padO.position.y = .1 + Math.max(0, padO.hop); const s = 1 + Math.sin(T * 1.7) * .018; padO.scale.set(1.35 / s, 1.35 * s, 1.35 / s); isl[4].kids.forEach((k, i) => { k.rotation.z = Math.sin(T * 1.1 + i * 2) * .08; k.rotation.x = .12; }); padO.zt = (padO.zt || 0) - dt; if (padO.zt < 0) { padO.zt = 1.5; zzz(padO.localToWorld(new V3(rnd(-1, 1), 1.2, .3)), .22); } }
  if (isl[5].visible) { spring(mail, 'open', mail.want, 70, 8, dt); mail.n.Door.rotation.x = mail.open * 1.75; mail.n.Flag.rotation.x = (1 - mail.open) * 1.45; mail.n.Letter.position.z = mail.n.Letter.p0.z + mail.open * 1.15; mail.n.Letter.position.y = mail.n.Letter.p0.y + mail.open * .35 + Math.sin(T * 2.4) * .05 * mail.open; mail.n.Letter.rotation.y = mail.open * Math.sin(T * 1.3) * .2; mail.zt = (mail.zt || 0) - dt; if (mail.zt < 0 && !mail.want) { mail.zt = 1.8; zzz(mail.localToWorld(new V3(.2, 2.3, .8)), .22); } }
}
// turn a bone so that its child (or, for the last bone, its own length) points at a place in the world
const tq = new THREE.Quaternion(), tp = new THREE.Quaternion(), va = new V3(), vb = new V3(), vc = new V3();
function turn(b, from, to) { tq.setFromUnitVectors(from.normalize(), to.normalize()); b.parent.getWorldQuaternion(tp); b.quaternion.premultiply(tp.clone().invert().multiply(tq).multiply(tp)); b.updateMatrixWorld(true); }
function aimBone(b, child, w) { b.getWorldPosition(va); child.getWorldPosition(vb); turn(b, vb.sub(va), vc.copy(w).sub(va)); }
function hang(b, up, w) { b.getWorldPosition(va); up.getWorldPosition(vb); turn(b, vc.copy(va).sub(vb), vb.copy(w).sub(va)); }

// ------------------------------------------------------------------ the camera: one stop per section
// sh: where the subject sits on screen (share of the width / height, from the middle)
const STOP = [
  { y: 2.0, d: [19.5, 29], el: .05, az: .02, sh: [.17, .155] },
  { y: .7, d: [17, 25], el: .06, az: 0, sh: [0, -.02] },
  { y: 1.6, d: [16.5, 23], el: .26, az: 0, sh: [.2, -.16] },
  { y: .9, d: [15.5, 22], el: .42, az: 0, sh: [-.2, -.16] },
  { y: 1.5, d: [15.5, 22], el: .22, az: 0, sh: [.2, -.16] },
  { y: .8, d: [15.5, 27], el: .2, az: 0, sh: [-.23, -.27] },
  { y: 1.5, d: [15.5, 22], el: .1, az: 0, sh: [.21, -.17] }
];
const SKY = [['#0b1450', '#2a45c4', '#fff8dd'], ['#7f9dff', '#ffeebf', '#0f1a63'], ['#8fb2ff', '#ffe3cf', '#0f1a63'], ['#a5b9ff', '#fff3cf', '#0f1a63'], ['#a893f7', '#ffd9d2', '#1a1250'], ['#ffd98a', '#fff6dd', '#0f1a63'], ['#101b66', '#4a55c9', '#fff8dd']].map(a => a.map(c => new THREE.Color(c)));
const DAY = ['#79adff', '#e6f1ff', '#0f1a63'].map(c => new THREE.Color(c));
const LIT = [[.95, 1.9, .42, '#ffeec9'], [1.5, 2.1, .35, '#fff3dc'], [1.5, 2.1, .35, '#fff0dc'], [1.5, 2.2, .35, '#fff6e2'], [1.4, 2.1, .4, '#ffeee6'], [1.6, 2.2, .3, '#fff3d6'], [.95, 1.9, .42, '#ffeec9']];
const st = { t: 0, day: 0, off: 0, px: 0, py: 0, mx: 0, my: 0, ready: false, dream: false };
const secs = [...document.querySelectorAll('[data-stop]')]; let tops = [];
function size() { W = innerWidth; H = innerHeight; wide = W / H > 1; const small = Math.min(W, H) < 600; R.setPixelRatio(Math.min(devicePixelRatio || 1, small || touch ? 1.75 : 2) * st.q); R.setSize(W, H, false); cam.aspect = W / H; bubU.h.value = R.domElement.height; tops = secs.map(s => s.offsetTop); toys.forEach(t => t.place()); if (G.moon) { G.moon.position.set(...(wide ? [.9, 6.25, -6] : [-2.75, 5.0, -3])); G.moon.scale.setScalar(wide ? 1.05 : .52); } bubPos(); }
st.q = 1;
const bp = new V3(); function bubPos() { bp.set(...(wide ? [-2.75, 4.7, .2] : [-.7, 4.95, .4])); }
function read() { const y = scrollY; let i = 0; while (i < tops.length - 2 && y >= tops[i + 1]) i++; const f = clamp((y - tops[i]) / Math.max(1, tops[i + 1] - tops[i])); return i + f; }
const a1 = new V3(), a2 = new V3(), p1 = new V3(), p2 = new V3();
function shot(i, look, pos) { const s = STOP[i], d = s.d[wide ? 0 : 1] * (wide ? Math.max(1, 1.62 / cam.aspect) : Math.max(1, .47 / cam.aspect)), base = i < 2 ? 0 : (i - 1) * D; look.set(0, base + s.y, 0); pos.set(Math.sin(s.az) * Math.cos(s.el) * d, base + s.y + Math.sin(s.el) * d, Math.cos(s.az) * Math.cos(s.el) * d); return wide ? [s.sh[0], 0] : [0, s.sh[1]]; }
function camera(dt, T) {
  const raw = read(); st.t += (raw - st.t) * (calm ? 1 : 1 - Math.exp(-dt * 9)); const t = st.t, i = Math.min(STOP.length - 2, t | 0), f = t - i; let s0, s1, k;
  st.mx += (st.px - st.mx) * Math.min(1, dt * 3); st.my += (st.py - st.my) * Math.min(1, dt * 3);
  if (i === 0 && f < .72) { k = ease(clamp(f / .72)); s0 = shot(0, a1, p1); bubble.getWorldPosition(a2); p2.copy(p1).lerp(a2, k * k * .4 + k * .6); a1.lerp(a2, clamp(k * 1.7)); cam.position.copy(p2); const sh = 1 - clamp(k * 1.5); s0 = [s0[0] * sh, s0[1] * sh]; bubU.k.value = clamp((k - .35) / .5); st.in = false; }
  else { st.in = true; k = i === 0 ? 1 : ease(clamp((f - .12) / .76)); const A = i === 0 ? 1 : i; s0 = shot(A, a1, p1); s1 = shot(A + (i === 0 ? 0 : 1), a2, p2); p1.lerp(p2, k); a1.lerp(a2, k); if (i === 0) { const o = ease(clamp((f - .72) / .28)); p1.z += (1 - o) * 9; } cam.position.copy(p1); s0 = [mix(s0[0], s1[0], k), mix(s0[1], s1[1], k)]; }
  const par = calm || touch ? 0 : 1; cam.position.x += st.mx * .7 * par; cam.position.y += st.my * .4 * par; if (G.shake > 0) { G.shake -= dt; cam.position.x += Math.sin(T * 71) * G.shake * .22; cam.position.y += Math.sin(T * 83) * G.shake * .22; }
  cam.lookAt(a1); cam.setViewOffset(W, H, -s0[0] * W, -s0[1] * H, W, H);
  // sky, light
  const c = (j, n) => tc[n].copy(SKY[j][n]); const j = i, kk = i === 0 ? (st.in ? 1 : 0) : ease(clamp((f - .1) / .8)); for (let n = 0; n < 3; n++) { c(j, n).lerp(SKY[Math.min(SKY.length - 1, j + 1)][n], kk); if (!st.in) tc[n].lerp(DAY[n], st.day); tc[n].lerp(black, st.off * (n < 2 ? .86 : 0)); }
  bubU.top.value.copy(SKY[1][0]).convertLinearToSRGB(); bubU.bot.value.copy(SKY[1][1]).convertLinearToSRGB(); bubU.mid.value.copy(bubU.top.value).lerp(bubU.bot.value, .5).lerp(white, .4);
  const css = '#' + tc[0].getHexString() + '#' + tc[1].getHexString(); if (css !== st.css) { st.css = css; const e = document.documentElement.style; e.setProperty('--top', css.slice(0, 7)); e.setProperty('--bot', css.slice(7)); tc[3].copy(tc[0]).convertLinearToSRGB().lerp(tv2.copy(tc[1]).convertLinearToSRGB(), .5).lerp(white, st.in ? mix(.4, 0, clamp(t - 5)) : 0).convertSRGBToLinear(); e.setProperty('--mid', '#' + tc[3].getHexString()); }
  const inkNow = tc[2].r > .5 ? 'light' : 'dark'; if (inkNow !== st.ink) { st.ink = inkNow; B.dataset.ink = inkNow; }
  const l = LIT[j], m = LIT[Math.min(LIT.length - 1, j + 1)], lk = kk, dy = st.in ? 0 : st.day, of = 1 - st.off * .9; hemi.intensity = mix(mix(l[0], m[0], lk), 1.7, dy) * of; key.intensity = mix(mix(l[1], m[1], lk), 2.4, dy) * of; rimK.value = mix(mix(l[2], m[2], lk), .25, dy) * of; S.environmentIntensity = of; key.color.set(l[3]).lerp(tc[3].set(m[3]), lk); hemi.groundColor.set('#8f7fd0').lerp(tc[3].set('#ffd9b0'), st.in && t < 5.6 ? .7 : dy * .8);
  farMat.color.copy(white).lerp(tc[3].set('#5a68cf'), clamp(t - 5) * .85); cloudMat.color.copy(white).lerp(tc[3].set('#a9b4ff'), st.in ? clamp(t - 5) * .55 : (1 - st.day) * .4);
  key.target.position.copy(a1); if (!st.in) key.target.position.set(0, 1.5, 0); key.position.copy(key.target.position).add(tv.set(-5.5, 9.5, 9));
}
const tc = [0, 1, 2, 3].map(() => new THREE.Color()), black = new THREE.Color('#02040f'), white = new THREE.Color('#ffffff'), tv = new V3(), tv2 = new THREE.Color();

// ------------------------------------------------------------------ the game
let talkT; function talk(s, ms = 2000) { const e = $('talk'); e.textContent = s; e.classList.add('on'); clearTimeout(talkT); if (ms) talkT = setTimeout(() => e.classList.remove('on'), ms); }
const say = (h, p, b) => { $('line').textContent = h; $('sub').innerHTML = p; $('act').textContent = b; };
const HELLO = ['Shh. This website is asleep.', 'Tap the noisy ones to send them back to sleep. <b>Our games are in his dream.</b>', 'Sneak into his dream'];
function wakeUp() { G.up = true; snd('wokeup'); G.noise = 100; B.classList.add('awake'); face(hero, true); G.jumpV = 7; G.wobV = 2.4; G.shake = .5; toys.forEach(t => { if (!t.on) t.wake(); }); const s = Math.floor(G.slept), rec = s > G.best; if (rec) { G.best = s; try { localStorage.setItem('sb-best', s); } catch { } } say('Great. Now he’s awake.', `He slept for ${s} second${s === 1 ? '' : 's'}. ` + (rec ? 'That’s your best so far.' : `Your best is ${G.best}.`), 'Tuck him back in'); talk(pick(WOKE), 0); burst(hero.localToWorld(new V3(0, 3, 1)), 40, 1.5); navigator.vibrate?.(120); }
function tuck() { snd('tuck'); G.snz = 3; toys.forEach(t => { if (t.on) t.hush(); }); G.up = G.on = false; G.noise = G.slept = G.hushed = 0; G.next = 2.4; B.classList.remove('awake'); face(hero, false); G.jumpV = -3; toys.forEach(t => { if (t.on) t.hush(); }); $('talk').classList.remove('on'); say(...HELLO); $('secs').textContent = '0 s asleep'; }
function hush(t) { if (G.up || !t.hush()) return; G.on = true; G.hushed++; G.noise = Math.max(0, G.noise - 8); G.dreamV += 2.2; if (G.hushed === 4) talk('Mmm… good dream…'); if (G.hushed === 12) talk('Zzz… level twelve…'); }
function poke() { if (G.up) { talk(pick(WOKE), 0); G.jumpV = 4; return; } G.on = true; snd('mumble'); G.noise += 16; G.wobV += 1.4; talk(pick(POKED)); }
function game(dt) {
  if (!G.up && st.t < .08) { G.next -= dt; const awake = toys.filter(t => t.on); if (G.on) { G.slept += dt; $('secs').textContent = Math.floor(G.slept) + ' s asleep'; }
    if (G.next < 0 && (G.on || !awake.length)) { const a = toys.filter(t => !t.on && t !== G.last); if (a.length) { (G.last = G.on ? pick(a) : toys.find(t => t.name === 'clock')).wake(); } G.next = Math.max(.7, 2.1 - G.slept * .028) * rnd(.75, 1.25); }
    if (G.on) for (const t of awake) G.noise += dt * (t.age > 2.4 ? 9 : 3.5); if (!awake.length) G.noise = Math.max(0, G.noise - dt * 8); if (G.noise >= 100) wakeUp(); }
  $('bar').style.transform = `scaleX(${clamp(G.noise / 100)})`; st.day += ((G.up ? 1 : 0) - st.day) * Math.min(1, dt * 5);
}
function stepBed(dt, T) {
  const n = hero.n, br = Math.sin(T * 1.5), r = G.up ? 0 : clamp((G.noise - 45) / 55);
  n.Body.scale.set(1 + br * .012, 1 - br * .014, 1 + br * .02); n.Hat.rotation.z = Math.sin(T * 1.5 - .6) * .02 + G.wob * .25; n.HatStar.rotation.z = Math.sin(T * 1.5 - 1.2) * .14 - G.wobV * .06; n.HatStar.rotation.x = Math.sin(T * 1.1) * .08; n.Arms.position.y = n.Arms.p0.y - br * .02;
  n.FootL.rotation.z = Math.sin(T * 1.5) * .02 + (G.up ? Math.sin(T * 11) * .22 : r * Math.sin(T * 26) * .06); n.FootR.rotation.z = -Math.sin(T * 1.5) * .02 - (G.up ? Math.sin(T * 11 + 2) * .22 : r * Math.sin(T * 24) * .06); n.Body.rotation.z = r * Math.sin(T * 19) * .025;
  // one eye opens when it gets loud
  if (!G.up) { const peek = G.noise > 68; n.EyeAwakeL.visible = peek; n.EyeAsleepL.visible = !peek; }
  spring(G, 'wob', 0, 34, 2.6, dt); spring(G, 'jump', 0, 110, 9, dt); hero.position.y = Math.max(-.1, G.jump); hero.scale.set(1 - G.jump * .06, 1 + G.jump * .1, 1 - G.jump * .06);
  if (!G.up && G.noise > 20) G.wobV += Math.sin(T * 9) * dt * G.noise * .05;
  for (const m of mob) { const k = (9 - m.i) / 9; m.rotation.z = G.wob * .035 * k; } tower.rotation.z = G.wob * .03; tower.position.x = -G.wob * .12;
  toys.forEach(t => t.step(dt, T)); for (const g of drift) { g.rotation.z = Math.sin(T * .6 + g.position.x) * g.sw.a; g.rotation.y = Math.sin(T * .5 + g.position.x * 2) * (g.sw.moon ? .22 : .7); g.sy = (g.sy || 0) + ((st.day > .5 ? 16 : 0) - (g.sy || 0)) * Math.min(1, dt * 3); g.children[0].position.y = g.sy / g.scale.x; g.children[1].visible = wide && g.sy < 8; g.visible = wide || !!g.sw.moon; }
  G.sea.position.x = Math.sin(T * .1) * .8; $('sun').style.transform = `translateY(${(1 - st.day) * -160}%)`;
  // the dream bubble
  spring(G, 'dream', G.up ? 0 : (wide ? 1 : .74) + Math.min(G.hushed, 10) * (wide ? .055 : .018), 46, 6, dt); const s = Math.max(.001, G.dream), y = bp.y + Math.sin(T * .9) * .1 + (s - 1) * .5, dive = clamp(st.t / .72); bubble.position.set(bp.x - (s - 1) * .3, y, bp.z); bubble.scale.set(s * (1 + Math.sin(T * 1.9) * .015), s * (1 - Math.sin(T * 1.9) * .015), s); inB.position.copy(bubble.position); inB.scale.setScalar(s * (1 - clamp(dive * 1.6))); inB.children[0].rotation.set(0, T * .8, 0); inB.children[0].position.y = .22 + Math.sin(T * 1.4) * .06; inB.renderOrder = 4;
  const hx = wide ? -.55 : -.2; dots.forEach((d, i) => { const k = i ? .82 : .56; d.position.set(mix(bubble.position.x + (wide ? s * .55 : s * .2), hx, k), mix(y - s * .8, 3.35, k), .7); d.scale.setScalar((i ? .1 : .17) * Math.min(1, s) * (1 + Math.sin(T * 2 + i) * .06)); d.visible = !G.up && dive < .3; });
  G.zt = (G.zt || 0) - dt; if (G.zt < 0 && !G.up && !calm) { G.zt = 1.25; zzz(tv.set(-.75, 2.55, 1.4), .3); }
  $('talk').style.visibility = st.t > .1 ? 'hidden' : ''; if ($('talk').classList.contains('on')) { tv.set(wide ? -.95 : -.6, 3.15, 1).applyMatrix4(hero.matrixWorld).project(cam); $('talk').style.translate = `${Math.max($('talk').offsetWidth + 10, (tv.x + 1) / 2 * W)}px ${(1 - tv.y) / 2 * H}px`; }
}
function stepPilot(dt, T) { const t = st.t, big = clamp(1 - Math.abs(t - 1) * 1.6), i = clamp(Math.round(t), 1, 6), side = wide ? [0, 0, 1, -1, 1, -1, 1][i] : (i % 2 ? 1 : -1); const s = mix(wide ? .3 : .3, wide ? .66 : .7, ease(big)); const y = a1.y + mix(wide ? 2.25 : 2.5, wide ? -2.5 : -1.6, big), x = mix(side * (wide ? -2.7 : 1.85), 0, big);
  tv.set(x + Math.sin(T * .7) * .25, y + Math.sin(T * 1.1) * .16, mix(wide ? -1.4 : -3, 0, big)); const dx = tv.x - pilot.position.x; pilot.position.lerp(tv, 1 - Math.exp(-dt * 3.4)); if (Math.abs(pilot.position.y - tv.y) > 9) pilot.position.copy(tv); pilot.scale.setScalar(pilot.scale.x + (s - pilot.scale.x) * Math.min(1, dt * 4)); spring(pilot, 'roll', 0, 0, 1.4, dt); pilot.roll += 0; if (Math.abs(pilot.rollV) < .6) pilot.roll += (Math.round(pilot.roll / 6.283) * 6.283 - pilot.roll) * Math.min(1, dt * 4);
  pilot.rotation.set(Math.sin(T * .9) * .06, clamp(dx * .3, -.7, .7), -dx * .1 + Math.sin(T * .7) * .05 + pilot.roll); const n = pilot.b.n; n.HatStar.rotation.z = Math.sin(T * 3) * .3; n.Hat.rotation.z = Math.sin(T * 2.2) * .05; n.Body.scale.y = 1 - Math.sin(T * 1.5) * .014; pilot.zt = (pilot.zt || 0) - dt; if (pilot.zt < 0) { pilot.zt = 1.1; zzz(pilot.localToWorld(tv.set(-.8, 2.8, 1.2)), .32 * pilot.scale.x + .06); } }

// ------------------------------------------------------------------ pointer
const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
const skip = e => e.target.closest?.('a,button,input,header,.txt');
function aim(e) { nd.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(nd, cam); if (st.t < .3) { const h = ray.intersectObjects([...toys.map(t => t.hit), G.hit, bubble], false), t = h.find(x => x.object.toy?.on); return (t || h[0])?.object; } if (!st.dream || !st.in) return; return ray.intersectObjects(clickable, false).filter(h => { let o = h.object; while (o) { if (!o.visible && o !== h.object) return false; o = o.parent; } return true; })[0]?.object; }
addEventListener('pointerdown', e => { if (!st.ready || skip(e)) return; const o = aim(e); if (o?.toy?.on) { hush(o.toy); e.preventDefault(); } });
addEventListener('click', e => { if (!st.ready || skip(e)) return; const o = aim(e); if (!o) return; if (o === bubble) return $('dream').scrollIntoView({ behavior: 'smooth' }); if (o.hero) return poke(); if (o.toy) return; o.fn?.(); });
addEventListener('pointermove', e => { st.px = e.clientX / W * 2 - 1; st.py = 1 - e.clientY / H * 2; if (touch || !st.ready) return; B.style.cursor = !skip(e) && aim(e) ? 'pointer' : ''; }, { passive: true });
$('act').addEventListener('click', e => { if (G.up) { e.preventDefault(); tuck(); } });
$('hush').addEventListener('click', () => { const t = toys.filter(t => t.on).sort((a, b) => b.age - a.age)[0]; if (t) hush(t); });
$('cord').addEventListener('click', () => { const o = B.classList.toggle('off'); $('cord').setAttribute('aria-pressed', o); snd(o ? 'lampoff' : 'lampon'); $('cl').textContent = o ? 'Good night.' : 'Leaving? Turn off the light.'; });
$('mail').addEventListener('pointerenter', () => { if (mail && !mail.want) { mail.want = 1; snd('mailopen'); } });
$('snd').addEventListener('click', () => { if (!A) return; A.mute(); sndButton(); if (!A.muted) snd('uitap'); });
addEventListener('click', e => { if (e.target.closest?.('nav a,.name,.go') && !(e.target.id === 'act' && G.up)) snd('uitap'); }, true);
addEventListener('resize', size); new ResizeObserver(() => { tops = secs.map(s => s.offsetTop); }).observe(B);

// ------------------------------------------------------------------ go
let last = 0, slow = 0, fine = 0, meter = null;
if (location.hash === '#speed') { const e = document.createElement('div'); e.style.cssText = 'position:fixed;z-index:99;left:50%;top:64px;translate:-50%;background:#000;color:#fff;padding:4px 10px;border-radius:8px;font:700 16px monospace'; B.append(e); meter = { e, t: performance.now() }; }
function frame(now) { requestAnimationFrame(frame); if (document.hidden) { last = now; return; } const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now; tick(dt, now / 1000);
  if (meter) { fine++; if (now - meter.t > 1000) { meter.e.textContent = Math.round(fine * 1000 / (now - meter.t)) + ' fps, ' + Math.round(R.getPixelRatio() * 100) / 100 + 'x'; meter.t = now; fine = 0; } }
  // a slow phone gets fewer pixels, not fewer frames
  if (raw < .3) { slow = raw > .026 ? slow + 1 : Math.max(0, slow - 2); if (slow > 45 && st.q > .55) { st.q *= .82; slow = 0; size(); } } }
function tick(dt, T) { st.off += ((B.classList.contains('off') && st.t > 5.2 ? 1 : 0) - st.off) * Math.min(1, dt * 5); camera(dt, T); BED.visible = !st.in; DREAM.visible = st.in && st.dream; game(dt); mood(dt); if (BED.visible) stepBed(dt, T); if (DREAM.visible) { stepDream(dt, T, st.t); stepPilot(dt, T); } stars.step(dt); zeds.step(dt); rings.step(dt); key.castShadow = true; R.render(S, cam); }
(async () => {
  const got = [0, 0], tot = [360e3, 492e3], P = i => e => { got[i] = e.loaded; $('pc').textContent = Math.min(99, Math.round((got[0] + got[1]) / (tot[0] + tot[1]) * 100)) + '%'; };
  await Promise.all([load('bed.glb', P(0)), load('toys.glb', P(1))]); buildBed(); size(); st.t = read(); if (R.compileAsync) await R.compileAsync(S, cam).catch(() => { });
  st.ready = true; B.classList.add('ready'); last = performance.now(); requestAnimationFrame(frame);
  loadSound();
  await Promise.all([load('dream.glb'), load('carry.glb')]); buildDream(); { const b = new THREE.Box3().setFromObject(lib.Carrier); carry.seat = (b.max.y - b.min.y) * .84 - .46; } size(); DREAM.visible = true; if (R.compileAsync) await R.compileAsync(S, cam).catch(() => { }); st.dream = true;
})().catch(e => { console.error(e); B.classList.add('flat'); });
window.__sb = { G, st, toys, tick, R, S, cam, carry: () => carry, lib, wakeUp, tuck, hush, get tris() { return R.info.render; } };
