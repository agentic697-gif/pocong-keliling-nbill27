import * as THREE from './lib/three.module.js';
import * as T from './toon.js';
import * as P from './paint.js';
import { SHOTS, TOTAL, shotAt, camAt, dofAt, LIGHTS, lightFor, actorsAt, worldAt, fxAt } from './story.js';

const W = 1080, H = 1920;
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.08, 1500);
const rx = (a) => a * Math.PI / 180;

// ---------- materials ----------
const grad = (() => { const d = new Uint8Array([90, 90, 90, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 2, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
const texM = (c, rx_ = 1, ry_ = 1, color = '#ffffff') => toon({ map: P.tex(c, rx_, ry_), color });
const M = {
  plank: texM(P.planks(1), 1, 6), beam: texM(P.beam(2), 1, 2), beamDark: texM(P.beam(3, [28, 36, 30]), 1, 2),
  rot: texM(P.rotten(4), 1, 1), rotB: texM(P.rotten(14), 1, 1),
  stone: texM(P.stone(4), 1, 1), stoneMoss: texM(P.mossy(P.stone(4), 5, 1.2), 1, 1),
  grass: texM(P.grass(6), 40, 40), dirt: texM(P.dirt(7), 6, 30), plaster: texM(P.plaster(8), 1, 1), plaster2: texM(P.plaster(18, 28), 1, 1),
  roof: texM(P.roof(9), 2, 2), marble: texM(P.marble(10), 1, 1), marbleTop: toon({ color: '#ece2cf' }),
  trunk: toon({ color: '#6a4a32' }), cypress: toon({ color: '#3f6b36' }), pine: toon({ color: '#5c8a3c' }), bush: toon({ color: '#6c9a42' }),
  hill: toon({ color: '#7aa64c' }), hillFar: toon({ color: '#86ad60' }), mount: toon({ color: '#8fa7b8' }), snow: toon({ color: '#f4f6fa' }),
  iron: toon({ color: '#5c5a57' }), bronze: toon({ color: '#b08a4a' }), wood: toon({ color: '#7a5434' }), door: toon({ color: '#5a3a24' }),
  window: toon({ color: '#2b2430' }), red: toon({ color: '#b8282b' }),
};
M.banner = new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(P.banner()), alphaTest: 0.5, side: THREE.DoubleSide });
// helmet
const helmetIn = P.tex(P.helmetInside()); helmetIn.wrapS = helmetIn.wrapT = THREE.ClampToEdgeWrapping;
M.helmIn = new THREE.MeshToonMaterial({ gradientMap: grad, map: helmetIn, side: THREE.BackSide });
M.helmOut = toon({ color: '#8f8a7e' });

// ---------- ink / normal-depth contract ----------
const NOINK = 'noink'; // userData flag: never outlined (cards, fx, water handled specially)
const ndMat = new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, vD); }`,
  side: THREE.DoubleSide,
});
const cardNd = (map) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD; void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor=vec4(0.,0.,0.,vD); }`,
  side: THREE.DoubleSide,
});
const waterNd = new THREE.ShaderMaterial({
  vertexShader: `varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying float vD; void main(){ gl_FragColor=vec4(.5,1.,.5,vD); }`,
});

// ---------- helpers ----------
const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, opts = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = opts.cast ?? true; m.receiveShadow = true; parent.add(m); return m;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
/** box with world-scaled UVs per face (texel density 1 tile per `t` metres) */
const tbox = (w, h, d, t = 2) => {
  const g = box(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / t, uv.getY(i) * dims[f][1] / t); }
  return g;
};

// ---------- sky ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, sunSize: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, hor, sunDir, sunCol; uniform float sunSize; varying vec3 vP;
    void main(){ float h = clamp(vP.y,0.,1.); vec3 c = mix(hor, top, pow(h, .55)); if(vP.y<0.) c = hor;
      float s = dot(normalize(vP), normalize(sunDir)); c += sunCol * (smoothstep(1.-sunSize, 1.-sunSize*.6, s) + .35*pow(max(s,0.), 24.)*step(.001,sunSize));
      gl_FragColor = vec4(c,1.); }`,
}));
sky.userData.sky = true; scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 2); sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 1;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#ffffff', 40, 600);


// ---------- world ----------
// Kampung malam buatan sendiri (kit docs/08: set detail): gang tanah, rumah warga
// dua sisi, warung, lentera, pohon pisang, makam tua di ujung. Semua 3D + ink.
const DECK = 0;
const dyn = { flags: [], birds: [], clouds2: [], dust: [], letters: [], lamps: [] };
const blobTex = P.tex(P.radial('10,8,20', 0.92));
const signTex = (text, bg, fg = '#2e211d') => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 200;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 640, 200);
  g.strokeStyle = '#2e211d'; g.lineWidth = 16; g.strokeRect(8, 8, 624, 184);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = 74; g.font = `bold ${size}px sans-serif`;
  while (g.measureText(text).width > 590 && size > 24) { size -= 4; g.font = `bold ${size}px sans-serif`; }
  g.fillText(text, 320, 104);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const sign = (text, bg, w, x, y, z, ry = 0) => {
  const grp = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.32, 0.09),
    [M.wood, M.wood, M.wood, M.wood, new THREE.MeshBasicMaterial({ map: signTex(text, bg) }), M.wood]);
  grp.add(board);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, y, 6), M.wood);
  post.position.y = -y / 2; grp.add(post);
  grp.position.set(x, y, z); grp.rotation.y = ry; scene.add(grp); return grp;
};
const cm = (color) => new THREE.MeshPhongMaterial({ color, shininess: 90, specular: new THREE.Color(0x8899bb) });
// tanah rumput gelap + gang tanah rute pocong
add(new THREE.PlaneGeometry(90, 130), M.grass, 0, -0.03, -16, scene, { cast: false }).rotation.x = -Math.PI / 2;
add(new THREE.PlaneGeometry(7.5, 66), M.dirt, 0, 0, -15, scene, { cast: false }).rotation.x = -Math.PI / 2;
for (let i = 0; i < 34; i++) { // batu pijakan gang
  const st = add(new THREE.CylinderGeometry(0.42, 0.5, 0.07, 8), cm(i % 2 ? '#7d828c' : '#8f959e'),
    Math.sin(i * 2.7) * 1.7, 0.035, 10 - i * 1.55, scene, { cast: false });
  st.scale.z = 0.75;
}
// rumah warga dua sisi gang: dinding plaster warna, atap genteng, jendela menyala, pintu, teras
const houseCols = ['#e8d8b0', '#b8d0e0', '#e0b8b0', '#c4dcb2', '#e6cfa4', '#d4bce0', '#aed6cc', '#eec9a0'];
for (let i = 0; i < 14; i++) {
  const side = i % 2 ? 1 : -1, z = 8.5 - Math.floor(i / 2) * 5.6 - (side > 0 ? 2.4 : 0);
  if (z < -29) continue;
  const bh = 3.1 + (i % 3) * 0.45, hx = side * 8.1;
  add(tbox(4.4, bh, 4.2, 1.4), texM(P.plaster(40 + i, 26), 1, 1), hx, bh / 2, z);
  add(tbox(4.5, bh * 0.92, 0.16, 1), cm(houseCols[i % houseCols.length]), hx - side * 2.24, bh * 0.46, z);
  const roof = add(new THREE.ConeGeometry(3.6, 1.7, 4), M.roof, hx, bh + 0.82, z);
  roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.92);
  // pintu menghadap gang + jendela hangat
  add(tbox(0.14, 2.0, 0.95, 1), cm(i % 2 ? '#5a3a24' : '#2e5a6e'), hx - side * 2.36, 1.0, z + 0.9);
  for (const wz of [-1.15, 0.1]) {
    const win = add(new THREE.PlaneGeometry(0.85, 0.95),
      new THREE.MeshBasicMaterial({ color: (i + (wz > 0 ? 1 : 0)) % 3 ? '#ffd98a' : '#22344e' }),
      hx - side * 2.34, 1.85, z + wz, scene, { cast: false });
    win.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; win.userData.ndSkip = true;
    add(tbox(0.1, 1.05, 0.95, 1), M.wood, hx - side * 2.3, 1.85, z + wz);
  }
  // teras + pagar bambu pendek
  add(tbox(1.3, 0.16, 3.4, 1), M.plank, hx - side * 2.9, 0.1, z);
  for (let pI = 0; pI < 5; pI++)
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.85, 6), cm('#c9a86a'), hx - side * 3.65, 0.42, z - 1.7 + pI * 0.85);
  add(new THREE.CylinderGeometry(0.04, 0.04, 3.5, 6), cm('#b8945a'), hx - side * 3.65, 0.78, z).rotation.x = Math.PI / 2;
}
// warung Bu Sari: etalase kaca, rak botol warna, papan nama
{
  const wx = 8.0, wz = -3.4;
  add(tbox(0.16, 1.15, 2.6, 1), new THREE.MeshPhongMaterial({ color: '#bfe4f2', transparent: true, opacity: 0.55, shininess: 200 }), wx - 2.5, 1.35, wz);
  add(tbox(0.7, 0.75, 2.7, 1), cm('#7a4a2a'), wx - 2.45, 0.38, wz);
  const bottleCols = ['#b83a3a', '#f2c14e', '#3f9e5f', '#2e6da4', '#e07b2f'];
  for (let bI = 0; bI < 10; bI++)
    add(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 7), cm(bottleCols[bI % 5]), wx - 2.45, 1.18 + (bI > 4 ? 0.5 : 0), wz - 1.05 + (bI % 5) * 0.52);
  sign('WARUNG BU SARI', '#f9e79f', 3.4, 5.6, 3.3, -3.4, -0.4);
}
// bendera kuning duka di rumah RT + surat 3D di tanah depan pintu-pintu
{
  add(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 7), M.wood, -4.6, 1.8, 2.6);
  const flag = add(new THREE.PlaneGeometry(0.95, 0.62),
    new THREE.MeshBasicMaterial({ color: '#f7d038', side: THREE.DoubleSide }), -4.1, 3.25, 2.6);
  flag.userData.ndSkip = true; dyn.flags.push(flag);
}
for (const [lx, lz] of [[-3.9, 1.9], [4.1, -2.4], [-3.9, -7.4], [4.1, -11.8], [-3.9, -16.4]]) {
  const env = new THREE.Group(); env.position.set(lx, 0.09, lz); env.rotation.y = lx > 0 ? -0.5 : 0.5; scene.add(env);
  add(tbox(0.78, 0.05, 0.52, 1), cm('#efe3c4'), 0, 0, 0, env);
  const seal = add(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12), cm('#b52a32'), 0, 0.05, 0, env);
  dyn.letters.push(env);
}
// lentera gang menyala
for (const [x, z] of [[-4.9, 6], [4.9, 1], [-4.9, -4], [4.9, -9], [-4.9, -14], [4.9, -19], [-4.9, -24], [4.9, -29]]) {
  add(new THREE.CylinderGeometry(0.07, 0.1, 3.3, 7), cm('#2c3444'), x, 1.65, z);
  const lamp = add(new THREE.SphereGeometry(0.26, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffcf6e' }), x, 3.45, z);
  lamp.userData.ndSkip = true; dyn.lamps.push(lamp);
  add(new THREE.ConeGeometry(0.42, 0.3, 8), cm('#3a4458'), x, 3.82, z);
}
// pohon pisang + pohon besar + semak sepanjang gang (parallax)
for (let i = 0; i < 16; i++) {
  const side = i % 2 ? 1 : -1, z = 9 - i * 2.9, x = side * (6.3 + (i % 3) * 0.7);
  const tr = new THREE.Group(); tr.position.set(x, 0, z); scene.add(tr);
  add(new THREE.CylinderGeometry(0.13, 0.2, 2.3, 7), cm('#7a9e4e'), 0, 1.15, 0, tr);
  for (let lf = 0; lf < 5; lf++) {
    const leaf = add(new THREE.ConeGeometry(0.34, 2.1, 6), cm(lf % 2 ? '#3f7a34' : '#57913f'), 0, 2.6, 0, tr);
    leaf.rotation.z = 0.85; leaf.rotation.y = lf * (Math.PI * 2 / 5);
    leaf.position.set(Math.sin(leaf.rotation.y) * 0.75, 2.75, Math.cos(leaf.rotation.y) * 0.75);
  }
  add(new THREE.SphereGeometry(0.4 + (i % 3) * 0.1, 8, 7), cm('#2f6230'), side * 0.8, 0.35, 0.6, tr);
}
// papan in-world (kit G37)
sign('KAMPUNG MELATI', '#bcd6ea', 3.8, -6.4, 3.5, 5.2, 0.4);
sign('RT 03', '#e8c9a8', 2.0, 6.4, 3.2, 2.2, -0.4);
sign('JANGAN MENGINTIP', '#f2c9c9', 3.6, -6.4, 3.4, -10.4, 0.4);
sign('SURAT TERAKHIR', '#e6ddc8', 3.4, 6.4, 3.3, -20.4, -0.4);
sign('MAKAM TUA', '#c9d4c4', 3.2, -5.8, 3.3, -30.6, 0.4);
// makam tua di ujung gang: nisan-nisan, pohon beringin, gundukan makam tanpa nama
for (let i = 0; i < 14; i++) {
  const side = i % 2 ? 1 : -1, z = -31.5 - Math.floor(i / 2) * 1.9, x = side * (3.4 + (i % 3) * 1.5);
  add(tbox(0.62, 0.95, 0.14, 1), cm(i % 3 ? '#9aa0a8' : '#7d848e'), x, 0.48, z).rotation.z = (i % 4 - 1.5) * 0.05;
  const mound = add(new THREE.SphereGeometry(0.85, 10, 7), cm('#4a6e3e'), x, 0.02, z + 0.85);
  mound.scale.set(0.85, 0.32, 1.5);
  add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), M.wood, x, 0.25, z - 0.15);
}
{
  const mound = add(new THREE.SphereGeometry(1.05, 12, 8), cm('#55784a'), 0, 0.02, -35.6);
  mound.scale.set(0.95, 0.36, 1.7);
  add(tbox(0.8, 1.25, 0.16, 1), cm('#a8adb5'), 0, 0.62, -37.2).rotation.z = 0.06;
  const tr = new THREE.Group(); tr.position.set(-6.8, 0, -36.5); scene.add(tr);
  add(new THREE.CylinderGeometry(0.42, 0.65, 4.6, 8), M.trunk, 0, 2.3, 0, tr);
  for (const [ox, oy, r] of [[0, 5.6, 2.5], [1.9, 4.9, 1.7], [-1.9, 5.0, 1.8], [0.6, 6.6, 1.6]])
    add(new THREE.SphereGeometry(r, 10, 8), cm('#2c5a30'), ox, oy, 0, tr);
  for (let v = 0; v < 7; v++)
    add(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 5), cm('#3f6b36'), -2.2 + v * 0.75, 3.4, 0.8, tr);
}
// bulan + awan gelap + kelelawar + kunang-kunang (lingkungan hidup kit F)
const moonBall = add(new THREE.SphereGeometry(2.4, 16, 12), new THREE.MeshBasicMaterial({ color: '#f2f4e8' }), 15, 17, -52, scene, { cast: false });
moonBall.userData.ndSkip = true;
for (let i = 0; i < 6; i++) {
  const cl = new THREE.Group(); cl.position.set(-16 + i * 6.5, 12.5 + (i % 3), -8 - i * 6); scene.add(cl);
  for (const [ox, r] of [[0, 1.9], [1.8, 1.25], [-1.8, 1.35]]) {
    const puff = add(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: '#33456e' }), ox, 0, 0, cl, { cast: false });
    puff.scale.y = 0.5; puff.userData.ndSkip = true;
  }
  dyn.clouds2.push(cl);
}
for (let i = 0; i < 7; i++) {
  const bat = new THREE.Group(); scene.add(bat);
  const body = add(new THREE.SphereGeometry(0.14, 7, 6), cm('#1e2432'), 0, 0, 0, bat);
  body.scale.set(1, 0.85, 1.5);
  for (const s of [-1, 1]) {
    const wing = add(new THREE.ConeGeometry(0.16, 0.85, 5), cm('#28304a'), s * 0.48, 0.05, 0, bat);
    wing.rotation.z = s * 1.85; wing.userData.wing = s;
  }
  dyn.birds.push(bat);
}
for (let i = 0; i < 42; i++) {
  const d = add(new THREE.SphereGeometry(0.055, 7, 6),
    new THREE.MeshBasicMaterial({ color: '#ffe98a', transparent: true, opacity: 0.85 }), 0, -5, 0, scene, { cast: false });
  d.userData.ndSkip = true; dyn.dust.push(d);
}
for (const [x, z, r] of [[-6, 2, 3.2], [6, -4, 3.2], [-6, -14, 3.2], [6, -22, 3.2], [0, -35.6, 3.4]]) {
  const ao = add(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }), x, 0.04, z, scene, { cast: false });
  ao.rotation.x = -Math.PI / 2; ao.userData.ndSkip = true; ao.renderOrder = 1;
}

// ---------- cards ----------
const CW = 1200, CH = 2000, CM = 2.25; // canvas px, card height in metres (design 600x1000 -> 2.25 m)
const cardGeo = new THREE.PlaneGeometry(CM * 0.6, CM); cardGeo.translate(0, CM / 2 - CM * 0.025, 0);
class Card {
  constructor(scale = 1) {
    [this.c, this.g] = (() => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return [c, c.getContext('2d')]; })();
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.t, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, fog: true });
    this.mesh = new THREE.Mesh(cardGeo, this.mat); this.mesh.userData.nd = cardNd(this.t); this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.t, alphaTest: 0.5 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.userData.ndSkip = true; this.blob.renderOrder = 1;
    scene.add(this.mesh); scene.add(this.blob); this.key = ''; this.mesh.visible = this.blob.visible = false;
  }
  draw(key, fn) {
    if (key === this.key) return; this.key = key;
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH); g.setTransform(CW / 600, 0, 0, CH / 1000, 0, 0);
    const p = new T.Pen(g); fn(p); this.t.needsUpdate = true;
  }
}
const cards = []; const getCard = (i) => cards[i] || (cards[i] = new Card());

// ---------- render targets & post ----------
const rtColor = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const rtNd = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const rtInk = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const fs = (mat) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(fsGeo, mat)); return s; };
const inkU = { col: { value: rtColor.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, px: { value: 1.6 }, fogCol: { value: new THREE.Color() },
  sat: { value: 1.08 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.22 }, flash: { value: 0 } };
const inkScene = fs(new THREE.ShaderMaterial({ uniforms: inkU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D col, nd; uniform vec2 res; uniform float px, sat, vig, flash; uniform vec3 fogCol, lift, gain; varying vec2 vUv;
  float edgeAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); if (dot(c.rgb,c.rgb) < .01) return 0.; float d = c.a; vec3 n = c.rgb*2.-1.;
    float e = 0.; float rr = r * clamp(7./d, .62, 1.25);
    for (int i=0;i<16;i++){ float a = float(i)*.785398 + (i>7 ? .39 : 0.); float k = i>7 ? .5 : 1.;
      vec2 o = vec2(cos(a), sin(a))*rr*k/res; vec4 s = texture2D(nd, uv+o);
      float ds = s.a; bool card = dot(s.rgb,s.rgb) < .01;
      if (card && ds > 0.) continue;            // character cards: never outlined by the world ink
      if (card) ds = 1e4;                        // sky
      vec3 ns = s.rgb*2.-1.;
      e = max(e, smoothstep(.006, .02, (ds - d)/d));                           // depth jump, near side only
      if (!card && abs(ds-d)/d < .06) e = max(e, smoothstep(.88, .72, dot(n, ns)) * .9); // crease
    }
    return e * (1. - smoothstep(140., 520., d)*.8);
  }
  void main(){
    vec3 c = texture2D(col, vUv).rgb;
    float e = edgeAt(vUv, px);
    c = mix(c, vec3(.012,.01,.014), e);
    if (flash < -0.5) c = vec3(e);
    float l = dot(c, vec3(.299,.587,.114)); c = mix(vec3(l), c, sat);
    c = c*gain + lift;
    vec2 q = vUv-.5; c *= 1. - vig*dot(q*vec2(1.,.75), q*vec2(1.,.75))*2.2;
    c = mix(c, vec3(1.), flash);
    gl_FragColor = vec4(c,1.); }` }));
const dofU = { src: { value: rtInk.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 5 }, cinf: { value: 0 }, near: { value: 1 } };
const dofScene = fs(new THREE.ShaderMaterial({ uniforms: dofU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D src, nd; uniform vec2 res; uniform float focus, cinf, near; varying vec2 vUv;
  float coc(vec2 uv){ float d = texture2D(nd, uv).a; if (d <= 0.) d = 2000.; float k = 1. - focus/d; return k > 0. ? cinf*k : min(-k*cinf*near, cinf*1.4); }
  void main(){
    float c0 = coc(vUv);
    if (cinf < .5 || c0 < .6) { gl_FragColor = linearToOutputTexel(vec4(texture2D(src, vUv).rgb, 1.)); return; }
    vec3 acc = vec3(0.); float wsum = 0.;
    for (int i=0;i<48;i++){ float fi = float(i); float r = sqrt((fi+.5)/48.); float a = fi*2.39996;
      vec2 o = vec2(cos(a), sin(a))*r*c0/res; float cs = coc(vUv+o);
      float w = smoothstep(r*c0-1.5, r*c0+.5, cs + .5);
      acc += texture2D(src, vUv+o).rgb*w; wsum += w; }
    gl_FragColor = linearToOutputTexel(vec4(acc/max(wsum,1e-3), 1.)); }` }));
// final copy with sRGB handled by the renderer output (we render to screen with linear->sRGB in the shader chunk)
dofScene.children[0].material.toneMapped = false;

// ---------- per-frame state ----------
const tmpV = new THREE.Vector3();
function applyLight(L, f) {
  hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemi;
  sun.color.set(L.sun); sun.intensity = L.sunI;
  scene.fog.color.set(L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
  skyU.top.value.set(L.skyTop); skyU.hor.value.set(L.skyHor); skyU.sunCol.value.set(L.sunDisc || '#000'); skyU.sunSize.value = L.sunSize || 0;
  inkU.sat.value = L.sat; inkU.gain.value.set(L.gain || '#ffffff'); inkU.lift.value.set(L.lift || '#000000');
}
function placeSun(L, focus) {
  // sun direction from azimuth/elevation in world space
  const az = rx(L.az), el = rx(L.el); tmpV.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  skyU.sunDir.value.copy(tmpV);
  sun.position.copy(focus).addScaledVector(tmpV, 80); sun.target.position.copy(focus);
  const ext = L.shadowExt || 30, sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
}

function worldState(S, f) {
  const t = f / 30, hz = S.heroZ;
  dyn.flags.forEach((fl, i) => { fl.rotation.y = Math.sin(t * 3.4 + i) * 0.55; });
  dyn.lamps.forEach((lamp, i) => {
    const flick = 1 + Math.sin(t * 11 + i * 2.3) * 0.06 + Math.sin(t * 23 + i) * 0.04;
    lamp.scale.setScalar(flick);
  });
  dyn.letters.forEach((env, i) => {
    env.position.y = 0.09 + Math.max(0, Math.sin(t * 1.6 + i * 1.7)) * 0.05;
    env.rotation.y += Math.sin(t * 0.9 + i) * 0.0009;
  });
  dyn.clouds2.forEach((c, i) => { c.position.x = -16 + i * 6.5 + Math.sin(t * 0.06 + i * 2) * 3.0; });
  dyn.birds.forEach((b, i) => {
    const a = t * 0.42 + i * 0.95;
    b.position.set(Math.sin(a) * 9, 8.6 + Math.sin(t * 2.1 + i * 1.3) * 0.8, hz - 7 + Math.cos(a) * 8);
    b.rotation.y = -a + Math.PI / 2;
    b.children.forEach((ch) => { if (ch.userData.wing) ch.rotation.z = ch.userData.wing * (1.85 + Math.sin(t * 14 + i) * 0.55); });
  });
  // kunang-kunang melayang di gang
  dyn.dust.forEach((d, i) => {
    const ph = (t * 0.07 + i / 42) % 1;
    d.position.set(Math.sin(i * 7.3 + t * 0.7) * 4.4, 0.5 + ((i * 37) % 10) * 0.24 + Math.sin(t * 1.8 + i) * 0.22, hz + 5 - ph * 15);
    d.material.opacity = 0.35 + 0.55 * Math.abs(Math.sin(t * 2.2 + i * 1.9));
  });
}


function drawActors(list, cam) {
  cards.forEach((c) => { c.mesh.visible = c.blob.visible = false; });
  list.forEach((a, i) => {
    const c = getCard(i);
    c.draw(a.key, a.draw);
    c.mesh.visible = true; c.mesh.position.set(a.x, a.y, a.z);
    const s = a.s || 1; c.mesh.scale.set(s * (a.flip ? -1 : 1), s, s);
    c.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z - a.z) + (a.yaw || 0), a.roll || 0);
    c.mat.color.set(a.tint || '#ffffff'); c.mat.opacity = a.alpha ?? 1;
    c.mesh.castShadow = a.shadow !== false;
    c.mesh.renderOrder = a.order || 2;
    if (a.blob !== false && a.y < DECK + 0.5) { c.blob.visible = true; c.blob.position.set(a.x, (a.ground ?? DECK) + 0.02, a.z); c.blob.scale.set(1.35 * s, 0.85 * s, 1); }
  });
}

const helmetState = () => {};

const swapForNd = (on) => {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (on) {
      o.userData.mat0 = o.material;
      if (o.userData.ndSkip) { o.userData.vis0 = o.visible; o.visible = false; return; }
      if (o === sky || o.userData.sky) { o.userData.vis0 = o.visible; o.visible = false; return; }
      o.material = o.userData.nd || ndMat;
    } else {
      o.material = o.userData.mat0; if (o.userData.vis0 !== undefined) { o.visible = o.userData.vis0; delete o.userData.vis0; }
    }
  });
};

window.renderFrame = (f) => {
  const S = shotAt(f), L = lightFor(S, f), C = camAt(f);
  applyLight(L, f);
  camera.position.set(...C.pos); camera.up.set(0, 1, 0); camera.lookAt(...C.look); camera.rotateZ(rx(C.roll || 0));
  camera.fov = C.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const W_ = worldAt(f); worldState(W_, f);
  placeSun(L, new THREE.Vector3(...(C.shadowAt || C.look)));
  drawActors([...actorsAt(f, T), ...fxAt(f, T)], camera);
  helmetState(W_.helmet);
  sky.position.copy(camera.position);
  // pass A: colour
  renderer.setRenderTarget(rtColor); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
  // pass B: normal + depth
  const fog = scene.fog; scene.fog = null; const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.shadowMap.autoUpdate = false;
  swapForNd(true); renderer.setRenderTarget(rtNd); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); swapForNd(false);
  scene.fog = fog; renderer.shadowMap.enabled = sm; renderer.shadowMap.autoUpdate = true;
  if (window.DEBUG_ND) { const dm = new THREE.MeshBasicMaterial({ map: rtNd.texture }); const ds = fs(dm); renderer.setRenderTarget(null); renderer.render(ds, fsCam); return true; }
  // ink + grade
  const D = dofAt(f);
  inkU.px.value = 0.85; inkU.flash.value = window.DEBUG_E ? -1 : (C.flash || 0); inkU.vig.value = L.vig ?? 0.22;
  renderer.setRenderTarget(rtInk); renderer.render(inkScene, fsCam);
  // lens
  dofU.focus.value = D.focus; dofU.cinf.value = D.cinf; dofU.near.value = D.near ?? 1;
  renderer.setRenderTarget(null); renderer.render(dofScene, fsCam);
  return true;
};
window.TOTAL = TOTAL;
window.ready = true;
