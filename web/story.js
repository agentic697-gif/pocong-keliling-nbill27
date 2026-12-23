// "Pocong Keliling" — horror original, bikinan sendiri.
// Murni kit Nbill27/StyleRicksClipskit: karakter rick.js (toon.js), satu penerbangan
// kamera, komposisi baru <=2,2 dtk, >=4 layer gerak/shot, caption Lilita One.
// VO TTS Muse Brave Cloud 52,78 dtk -> TOTAL 1590 frame (53,0 dtk).
import { M, camFromKeys, blinkAt, q, clamp, lerp, ramp } from './motion.js';
export const FPS = 30, TOTAL = 1590, DECK = 0;
const SHOT_LEN = 45;
export const SHOTS = Array.from({ length: Math.ceil(TOTAL / SHOT_LEN) }, (_, i) => ({
  id: 's' + i, a: i * SHOT_LEN, b: Math.min(TOTAL - 1, (i + 1) * SHOT_LEN - 1),
  light: i >= 33 ? 'dawn' : 'night',
}));
export const shotAt = (f) => SHOTS[Math.min(SHOTS.length - 1, Math.floor(f / SHOT_LEN))];
export const LIGHTS = {
  night: { az: 200, el: 38, sky: '#a8c8f0', ground: '#3d4a6e', hemi: 1.08, sun: '#bcd6ff', sunI: 2.7, fog: '#4a6396', fogNear: 70, fogFar: 620,
    skyTop: '#1d3268', skyHor: '#5d84b8', sat: 1.32, vig: 0.26, shadowExt: 22, sunDisc: '#f4f6ff', sunSize: 0.0035 },
  dawn: { az: 25, el: 20, sky: '#ffe0c0', ground: '#6e5546', hemi: 0.95, sun: '#ffb46c', sunI: 3.2, fog: '#e8b98e', fogNear: 80, fogFar: 700,
    skyTop: '#6a6ab4', skyHor: '#ffc98e', sat: 1.3, vig: 0.2, shadowExt: 22, sunDisc: '#fff0c8', sunSize: 0.004 },
};
export const lightFor = (S) => LIGHTS[S.light];
// rute pocong menyusuri gang kampung: rumah RT -> warung -> rumah warga -> makam tua
const PATH = [[0, 7], [180, 4.2], [380, 0.6], [620, -4.6], [860, -10.4], [1080, -16.6],
  [1260, -22.4], [1400, -28.2], [1500, -31.6], [1590, -33.2]];
export const heroZ = (f) => {
  for (let i = 1; i < PATH.length; i++) if (f <= PATH[i][0]) {
    const [f0, z0] = PATH[i - 1], [f1, z1] = PATH[i];
    return lerp(z0, z1, M.smooth((f - f0) / (f1 - f0)));
  }
  return PATH[PATH.length - 1][1];
};
// lompatan pocong: berhenti melompat di akhir (rebah sesudah surat terakhir dibaca)
export const hopAmt = (f) => 1 - M.smooth(ramp(f, 1460, 1540));
export const camAt = (() => {
  const BEATS = [];
  for (let i = 0, f = 0; f <= TOTAL; i++, f += 45) {
    const ang = [-0.26, 0.22, -0.10, 0.26, -0.20, 0.12][i % 6];
    const rad = [7.6, 5.9, 7.0, 5.7, 7.4, 6.3][i % 6];
    const y = [2.9, 1.8, 2.5, 1.7, 2.8, 2.0][i % 6];
    const fov = [50, 37, 45, 36, 48, 40][i % 6];
    BEATS.push([Math.min(f, TOTAL), ang, rad, y, 1.35, fov]);
  }
  const KEYS = BEATS.map(([f, ang, rad, y, lookY, fov]) => {
    const hz = heroZ(f);
    return { f, ease: 'smooth', pos: [Math.sin(ang) * rad, y, hz + Math.cos(ang) * rad],
             look: [Math.sin(ang) * 0.3, lookY, hz - 0.6], fov, roll: Math.sin(f * 0.004) * 1.3 };
  });
  return (f) => camFromKeys(KEYS, f, { creep: 0, kicks: [{ f: 1255, a: 0.035 }, { f: 1470, a: 0.02 }] });
})();
export const dofAt = () => ({ focus: 5.6, cinf: 4, near: 1 });
export const worldAt = (f) => ({ f, heroZ: heroZ(f), hop: hopAmt(f) });

// Cast BARU video ini (kit D19, gaya terkunci rick.js): pocong kain putih,
// Pak RT sarung+peci, Bu Sari dress, anak, warga warna-warni.
const CAST = {
  pocong: { outfit: 'dress', top: '#f2eee2', pants: '#f2eee2', shoes: '#f2eee2', hairStyle: 'bald' },
  rt: { outfit: 'tee', top: '#2a7f8f', pants: '#5a3a6e', hairStyle: 'bald', moustache: '#222222', hat: 'flatcap', hatCol: '#22232b' },
  sari: { outfit: 'dress', top: '#b83a6e', hairStyle: 'bun', hair: '#1c1410' },
  anak: { outfit: 'tee', top: '#f2c14e', pants: '#2e6da4', hairStyle: 'spiky', hair: '#111111', kid: true },
  warga1: { outfit: 'hoodie', top: '#5f8a3c', hat: 'cap', hatCol: '#b83a3a' },
  warga2: { outfit: 'dress', top: '#2e6da4', hairStyle: 'long', hair: '#3a2415' },
  warga3: { outfit: 'tee', top: '#d97b2f', pants: '#3e4a5a', hairStyle: 'curly', hair: '#222222' },
  warga4: { outfit: 'suit', top: '#4a3a6e', tie: '#f2c14e', hairStyle: 'hair', hair: '#555555', glasses: 'round' },
};
// overlay kain pocong di atas karakter kit: rok kafan nutup kaki, simpul di kepala,
// tali leher+pinggang, amplop surat di depan. Koordinat desain kartu kit.
const pocongOverlay = (g, f) => {
  const sway = Math.sin(f * 0.09) * 4;
  g.save();
  g.beginPath();
  g.moveTo(-72, -372); g.quadraticCurveTo(-88 + sway, -180, -96 + sway, -6);
  g.lineTo(96 + sway, -6); g.quadraticCurveTo(88 + sway, -180, 72, -372);
  g.quadraticCurveTo(0, -398, -72, -372); g.closePath();
  g.fillStyle = '#f6f2e6'; g.fill();
  g.lineWidth = 9; g.strokeStyle = '#241726'; g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(90,80,70,0.55)';
  for (const dx of [-48, -16, 16, 48]) {
    g.beginPath(); g.moveTo(dx, -360); g.quadraticCurveTo(dx * 1.25 + sway, -180, dx * 1.5 + sway, -16); g.stroke();
  }
  // tali pinggang + leher
  g.lineWidth = 7; g.strokeStyle = '#8a7a5c';
  g.beginPath(); g.moveTo(-76, -352); g.quadraticCurveTo(0, -332, 76, -352); g.stroke();
  g.beginPath(); g.moveTo(-58, -468); g.quadraticCurveTo(0, -448, 58, -468); g.stroke();
  // simpul di atas kepala
  g.fillStyle = '#f6f2e6'; g.lineWidth = 8; g.strokeStyle = '#241726';
  for (const s of [-1, 1]) {
    g.beginPath(); g.ellipse(s * 34, -652, 38, 20, s * 0.55, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  g.beginPath(); g.ellipse(0, -640, 20, 17, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  // amplop surat terakhir di depan dada
  g.save(); g.translate(38, -318); g.rotate(-0.12 + Math.sin(f * 0.07) * 0.05);
  g.beginPath(); g.rect(-52, -34, 104, 68); g.fillStyle = '#efe3c4'; g.fill();
  g.lineWidth = 6; g.strokeStyle = '#241726'; g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(-52, -34); g.lineTo(0, 8); g.lineTo(52, -34); g.stroke();
  g.beginPath(); g.arc(0, 8, 11, 0, Math.PI * 2); g.fillStyle = '#b52a32'; g.fill(); g.stroke();
  g.restore();
  g.restore();
};
const actor = (T, who, f, pos, seed, extra = {}) => {
  const run = extra.run ?? 0;
  const phase = (f * (0.012 + run * 0.055) + seed * 0.37) % 1;
  const beatF = f / 36 + seed, beat = Math.floor(beatF), bt = beatF - beat;
  const easeJoint = (delay, over) => { const u = clamp((bt - delay) / 0.75); return u <= 0 ? 0 : M.anticip(u, over); };
  const ARMS = extra.arms || [['hold', 'hold'], ['up', 'wave'], ['point', 'hold'], ['wave', 'up'], ['hip', 'point'], ['holdUp', 'hold']];
  const A = ARMS[beat % ARMS.length], B = ARMS[(beat + 1) % ARMS.length];
  const expr = extra.expr || ['grin', 'beam', 'smirk', 'laugh', 'wink', 'think'][Math.floor(f / 72 + seed) % 6];
  const o = {
    expr,
    L: { a: A[0], b: B[0], t: easeJoint(0.02, 0.10), ph: q(f * 0.045 + seed, 3) },
    R: { a: A[1], b: B[1], t: easeJoint(0.10, 0.14), ph: q(f * 0.045 + seed + 2.1, 3) },
    look: q(Math.sin(f * 0.021 + seed * 2.1) * 0.75, 2),
    headTilt: q(Math.sin(f * 0.03 + seed) * 6 + Math.sin(f * 0.11 + seed) * 1.6, 1),
    blink: blinkAt(f, seed), weight: 1.35,
    walk: q(phase, 3),
    squash: q(Math.sin(f * (0.1 + run * 0.22) + seed * 2) * (0.012 + run * 0.02), 3),
    ...(extra.opts || {}),
  };
  return {
    key: who + JSON.stringify(o) + (who === 'pocong' ? Math.floor(f / 3) : ''),
    draw: (p) => {
      p.g.translate(300, 975); p.g.scale(1.55, 1.08); T.rick(p.g, CAST[who], o);
      if (who === 'pocong') pocongOverlay(p.g, f);
    },
    x: pos[0] + Math.sin(f * 0.017 + seed * 3) * 0.1,
    y: pos[1] + Math.abs(Math.sin(phase * Math.PI * 2)) * (0.02 + run * 0.07),
    z: pos[2], s: extra.s || 1, ground: 0, order: extra.order || 2,
    roll: extra.roll || 0,
  };
};
export const actorsAt = (f, T) => {
  const hz = heroZ(f), hop = hopAmt(f), out = [];
  const hopY = Math.abs(Math.sin(f * 0.16)) * 0.34 * hop;
  const expr = f < 1050 ? 'stern' : f < 1255 ? 'think' : f < 1400 ? 'shock' : 'beam';
  out.push(actor(T, 'pocong', f, [Math.sin(f * 0.013) * 0.35, hopY, hz], 1, {
    expr, s: 1.14, order: 3, run: 0,
    arms: [['cross', 'cross'], ['hold', 'hold'], ['cross', 'hold']],
    roll: Math.sin(f * 0.16) * 0.045 * hop + (1 - hop) * 0.5, // akhir: rebah miring
  }));
  // warga yang dilewati: kaget, nunjuk, nutup mulut (reactors kit D21)
  const warga = [
    ['rt', -3.4, 1.2, 'shock'], ['sari', 3.4, -3.4, 'shock'], ['anak', -3.2, -8.2, 'shock'],
    ['warga1', 3.3, -12.6, 'nervous'], ['warga2', -3.4, -17.2, 'shock'],
    ['warga3', 3.4, -21.4, 'nervous'], ['warga4', -3.3, -25.6, 'think'],
  ];
  warga.forEach(([who, x, z, ex], i) => {
    const near = Math.abs(hz - z) < 7;
    out.push(actor(T, who, f, [x, 0, z], 4 + i, {
      expr: near ? ex : 'think', s: who === 'anak' ? 0.95 : 1.02,
      arms: near ? [['point', 'mouth'], ['up', 'up'], ['mouth', 'point']] : [['hold', 'hold'], ['hip', 'hold']],
    }));
  });
  // extras di teras rumah dua sisi sepanjang gang
  const crowd = ['warga1', 'warga2', 'warga3', 'sari', 'rt', 'warga4'];
  for (let i = 0; i < 12; i++) {
    out.push(actor(T, crowd[i % crowd.length], f, [i % 2 ? 5.8 : -5.8, 0, 6 - i * 3.2], 20 + i, { s: 0.8, expr: 'nervous' }));
  }
  return out;
};
export const fxAt = (f, T) => {
  const out = [], hz = heroZ(f);
  if (f > 1230 && f < 1480) { // kilau saat surat terakhir dibuka
    const t = q((f % 45) / 45, 2);
    out.push({ key: 'burst' + t, draw: (p) => { p.g.translate(50, 250); T.fxBurst(p, t, '#ffe27a'); },
      x: 0, y: 2.6, z: hz - 1.4, s: 0.8, blob: false, shadow: false, order: 5 });
  }
  return out;
};
