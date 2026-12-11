/* =========================================================
   404 — coup franc au Camp Nou (01.05.2019, contre Liverpool)
   Étape 1 : le décor seul (pas encore de jeu).

   Three.js 0.170 en modules (jsDelivr, importmap dans 404.html).
   Repère : x = largeur (±34 m), z = longueur ; ligne de but en z = 0,
   cage de 7,32 × 2,44 m centrée en x = 0, terrain de 105 m vers +z.
   Ballon posé à ~29 m du but, légèrement à droite ; caméra à 1,60 m
   derrière le ballon, sur l'axe ballon → milieu de la cage.

   Réalisme : pelouse (bandes de tonte + texture d'herbe + relief), lignes
   en géométrie (nettes à toute distance), cage avec filet maillé et ombres,
   stade de nuit en trois anneaux avec foule, rampe de projecteurs (bloom),
   panneaux LED sans logo, flashs dans les tribunes.

   iPad : un seul projecteur porte les ombres (carte 2048, 1024 sur tactile),
   bloom à demi-résolution, pixel ratio plafonné puis abaissé tout seul si
   les premières images sont lentes. ?q=low / ?q=high forcent la qualité,
   ?fps affiche les images par seconde.
   ========================================================= */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LOW = params.get("q") === "low" || (touch && params.get("q") !== "high");

const C = {
  navy: 0x0b1f3a, navyDeep: 0x071426, offwhite: 0xf6f5f0, grenat: 0xa50044,
};
const PITCH = { halfW: 34, len: 105 };
const GOAL = { halfW: 3.66, h: 2.44, post: 0.06, depthTop: 1.2, depthBottom: 2.2 };
const BALL = { r: 0.11, x: 3.4, z: 28.6 };             // ≈ 28,8 m du milieu de la cage
const EYE = 1.6, BEHIND = 3.0;                       // le ballon reste dans le bas du cadre

/* ---------- rendu ---------- */
const canvas = $("[data-cf-canvas]");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
let pixelRatio = Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(C.navyDeep);
scene.fog = new THREE.FogExp2(0x0a1a30, 0.0032);

const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 900);
const dir = new THREE.Vector2(BALL.x, BALL.z).normalize();
const camBase = new THREE.Vector3(BALL.x + dir.x * BEHIND, EYE, BALL.z + dir.y * BEHIND);
const lookBase = new THREE.Vector3(0, 1.1, 0);       // regard vers la cage : ballon en bas, projecteurs en haut
camera.position.copy(camBase);
camera.lookAt(lookBase);

/* ---------- lumières : un projecteur principal (ombres) + débouchage ---------- */
scene.add(new THREE.HemisphereLight(0x9fb6d6, 0x0b1f3a, 0.45));
const flood = new THREE.DirectionalLight(0xfff3e2, 2.6);
flood.position.set(-28, 62, 48);
flood.target.position.set(0, 0, 14);
flood.castShadow = true;
flood.shadow.mapSize.setScalar(LOW ? 1024 : 2048);
Object.assign(flood.shadow.camera, { left: -26, right: 26, top: 30, bottom: -22, near: 20, far: 160 });
flood.shadow.bias = -0.0003;
flood.shadow.normalBias = 0.03;
scene.add(flood, flood.target);
const fill = new THREE.DirectionalLight(0xdfe8ff, 0.9);
fill.position.set(34, 48, -30);
scene.add(fill);
const back = new THREE.DirectionalLight(0xffffff, 0.5);
back.position.set(10, 40, 90);
scene.add(back);

/* ---------- utilitaires canvas ---------- */
function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  draw(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.min(LOW ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
let seed = 20190501;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ---------- pelouse ---------- */
const GROUND = { x0: -52, x1: 52, z0: -22, z1: 128 };
function makeGrass() {
  const W = GROUND.x1 - GROUND.x0, L = GROUND.z1 - GROUND.z0;
  // couleur basse fréquence : bandes de tonte parallèles à la ligne de but + taches
  const map = canvasTex(512, Math.round((512 * L) / W), (g, w, h) => {
    const k = w / W, pz = (z) => (z - GROUND.z0) * k, px = (x) => (x - GROUND.x0) * k;
    g.fillStyle = "#2c5c26"; g.fillRect(0, 0, w, h);
    for (let z = -6, i = 0; z < PITCH.len + 6; z += 5.25, i++) {
      g.fillStyle = i % 2 ? "#3a7430" : "#2f6428";
      g.fillRect(px(-PITCH.halfW - 4), pz(z), (PITCH.halfW * 2 + 8) * k, 5.25 * k + 0.5);
    }
    // usure dans les surfaces et au point de coup franc, taches de couleur
    for (let i = 0; i < 260; i++) {
      const x = rnd() * w, y = rnd() * h, r = 6 + rnd() * 30;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      const c = rnd() < 0.5 ? "60,110,45" : "30,70,28";
      grd.addColorStop(0, `rgba(${c},0.18)`); grd.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grd; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (const zc of [6, PITCH.len - 6]) {
      const grd = g.createRadialGradient(px(0), pz(zc), 0, px(0), pz(zc), 9 * k);
      grd.addColorStop(0, "rgba(120,120,70,0.22)"); grd.addColorStop(1, "rgba(120,120,70,0)");
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    }
  });
  // détail d'herbe tuilable (brins), multiplié dans le shader ; ~1 m par tuile
  const N = LOW ? 256 : 512;
  const detail = canvasTex(N, N, (g, w, h) => {
    g.fillStyle = "rgb(128,128,128)"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h * 0.05; i++) {
      const v = 70 + rnd() * 120, x = rnd() * w, y = rnd() * h, len = 2 + rnd() * 5;
      g.strokeStyle = `rgb(${v * 0.92},${v},${v * 0.85})`;
      g.lineWidth = 0.8 + rnd() * 0.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 2, y - len); g.stroke();
      if (x < len) { g.beginPath(); g.moveTo(x + w, y); g.lineTo(x + w, y - len); g.stroke(); }
      if (y < len) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + h - len); g.stroke(); }
    }
  }, { srgb: false, repeat: [1, 1] });
  // relief : normal map tirée d'un bruit fin
  const nrm = canvasTex(N, N, (g, w, h) => {
    const hgt = new Float32Array(w * h);
    for (let i = 0; i < hgt.length; i++) hgt[i] = rnd();
    for (let pass = 0; pass < 2; pass++) {
      const c = hgt.slice();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        hgt[i] = (c[i] * 2 + c[y * w + ((x + 1) % w)] + c[((y + 1) % h) * w + x]) / 4;
      }
    }
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const dx = hgt[y * w + ((x + 1) % w)] - hgt[y * w + ((x - 1 + w) % w)];
      const dy = hgt[((y + 1) % h) * w + x] - hgt[((y - 1 + h) % h) * w + x];
      const n = new THREE.Vector3(-dx * 3, -dy * 3, 1).normalize();
      img.data.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], i * 4);
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false, repeat: [W / 0.9, L / 0.9] });

  const mat = new THREE.MeshStandardMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.grassDetail = { value: detail };
    sh.uniforms.detailRepeat = { value: new THREE.Vector2(W / 1.1, L / 1.1) };
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <map_pars_fragment>", "#include <map_pars_fragment>\nuniform sampler2D grassDetail;\nuniform vec2 detailRepeat;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        vec3 gd = texture2D(grassDetail, vMapUv * detailRepeat).rgb;
        diffuseColor.rgb *= mix(vec3(1.0), gd * 2.0, 0.85);`);
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((GROUND.x0 + GROUND.x1) / 2, 0, (GROUND.z0 + GROUND.z1) / 2);
  ground.receiveShadow = true;
  scene.add(ground);
}

/* ---------- lignes blanches : bandes en géométrie, une seule mesh ---------- */
function makeLines() {
  const W = 0.12, pos = [], idx = [];
  const strip = (pts, w = W) => {
    const base = pos.length / 3;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      pos.push(p[0] - tz * w / 2, 0, p[1] + tx * w / 2, p[0] + tz * w / 2, 0, p[1] - tx * w / 2);
      if (i < pts.length - 1) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    });
  };
  const seg = (x0, z0, x1, z1) => {               // prolongé de w/2 : angles nets
    const l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, e = W / 2;
    strip([[x0 - ux * e, z0 - uz * e], [x1 + ux * e, z1 + uz * e]]);
  };
  const arc = (cx, cz, r, a0, a1, w = W) => {
    const n = Math.max(8, Math.ceil(Math.abs(a1 - a0) * r * 3));
    strip(Array.from({ length: n + 1 }, (_, i) => {
      const t = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(t), cz + r * Math.sin(t)];
    }), w);
  };
  const spot = (x, z, r) => arc(x, z, r / 2, 0, Math.PI * 2, r);
  const L = PITCH.halfW, E = PITCH.len, M = E / 2;
  seg(-L, 0, -L, E); seg(L, 0, L, E); seg(-L, 0, L, 0); seg(-L, E, L, E); seg(-L, M, L, M);
  arc(0, M, 9.15, 0, Math.PI * 2); spot(0, M, 0.3);
  const a = Math.asin(5.5 / 9.15);
  for (const [g, s] of [[0, 1], [E, -1]]) {
    seg(-20.16, g, -20.16, g + s * 16.5); seg(20.16, g, 20.16, g + s * 16.5); seg(-20.16, g + s * 16.5, 20.16, g + s * 16.5);
    seg(-9.16, g, -9.16, g + s * 5.5); seg(9.16, g, 9.16, g + s * 5.5); seg(-9.16, g + s * 5.5, 9.16, g + s * 5.5);
    spot(0, g + s * 11, 0.24);
    if (s > 0) arc(0, g + 11, 9.15, a, Math.PI - a); else arc(0, g - 11, 9.15, Math.PI + a, 2 * Math.PI - a);
  }
  arc(-L, 0, 1, 0, Math.PI / 2); arc(L, 0, 1, Math.PI / 2, Math.PI);
  arc(L, E, 1, Math.PI, Math.PI * 1.5); arc(-L, E, 1, Math.PI * 1.5, Math.PI * 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf1f1ea, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lines = new THREE.Mesh(geo, mat);
  lines.position.y = 0.006;
  lines.receiveShadow = true;
  scene.add(lines);
  makeFoam();                                    // mousse de l'arbitre : arc + ligne du mur
}

function makeFoam() {
  // traits de bombe de l'arbitre : pointillés irréguliers, légèrement translucides
  const pos = [], idx = [];
  const dash = (x, z, ux, uz, len, w) => {
    const base = pos.length / 3, nx = -uz * w / 2, nz = ux * w / 2;
    pos.push(x + nx, 0, z + nz, x - nx, 0, z - nz, x + ux * len + nx, 0, z + uz * len + nz, x + ux * len - nx, 0, z + uz * len - nz);
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  };
  const toGoal = new THREE.Vector2(-BALL.x, -BALL.z).normalize();
  const wallC = new THREE.Vector2(BALL.x, BALL.z).addScaledVector(toGoal, 9.15);
  const perp = new THREE.Vector2(-toGoal.y, toGoal.x);
  for (let s = -3.2; s < 3.2; s += 0.32) {
    const len = 0.22 + rnd() * 0.06, o = (rnd() - 0.5) * 0.03;
    dash(wallC.x + perp.x * s + toGoal.x * o, wallC.y + perp.y * s + toGoal.y * o, perp.x, perp.y, len, 0.07);
  }
  for (let t = 0; t < Math.PI * 2; t += 0.32) {        // arc de 0,5 m autour du ballon
    const x = BALL.x + Math.cos(t) * 0.5, z = BALL.z + Math.sin(t) * 0.5;
    dash(x, z, -Math.sin(t), Math.cos(t), 0.11, 0.05);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.85,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.position.y = 0.008;
  m.receiveShadow = true;
  scene.add(m);
}

/* ---------- cages : montants, structure arrière, filet maillé ---------- */
const netTex = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.strokeStyle = "#fff"; g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 2); g.lineTo(w, 2); g.moveTo(2, 0); g.lineTo(2, h); g.stroke();
  g.fillStyle = "#fff"; g.fillRect(0, 0, 6, 6);         // nœud
}, { srgb: true, repeat: [1, 1] });
netTex.generateMipmaps = true;

function netPanel(c, nu, nv, sag) {
  // c = 4 coins [x,y,z] (bas-gauche, bas-droit, haut-droit, haut-gauche) ; UV en mailles de 12 cm
  const pos = [], uv = [], idx = [];
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const wLen = Math.hypot(...c[1].map((v, i) => v - c[0][i])), hLen = Math.hypot(...c[3].map((v, i) => v - c[0][i]));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv;
    const p = lerp(lerp(c[0], c[1], u), lerp(c[3], c[2], u), v);
    const s = sag(u, v);
    pos.push(p[0] + s[0], p[1] + s[1], p[2] + s[2]);
    uv.push((u * wLen) / 0.12, (v * hLen) / 0.12);
    if (i < nu && j < nv) { const k = j * (nu + 1) + i; idx.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeGoal(zLine, sign) {
  // sign = -1 : le filet part vers -z (cage du côté du tireur)
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.05 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x8c9198, roughness: 0.5, metalness: 0.4 });
  const hw = GOAL.halfW + GOAL.post, H = GOAL.h + GOAL.post;
  const tube = (r, len, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), mat); m.castShadow = true; m.receiveShadow = true; return m; };
  for (const x of [-hw, hw]) { const p = tube(GOAL.post, H + GOAL.post, white); p.position.set(x, (H + GOAL.post) / 2, 0); g.add(p); }
  const bar = tube(GOAL.post, hw * 2 + GOAL.post * 2, white); bar.rotation.z = Math.PI / 2; bar.position.set(0, H, 0); g.add(bar);
  // structure arrière (tubes gris) : barre haute à depthTop, cadre au sol à depthBottom
  const dT = GOAL.depthTop * sign, dB = GOAL.depthBottom * sign;
  const add = (a, b, r = 0.025) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const m = tube(r, len, grey); m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()); g.add(m);
  };
  for (const x of [-hw, hw]) { add([x, H, 0], [x, H, dT]); add([x, H, dT], [x, 0.02, dB]); add([x, 0.02, 0], [x, 0.02, dB]); }
  add([-hw, H, dT], [hw, H, dT]); add([-hw, 0.02, dB], [hw, 0.02, dB]);
  // filet : toit, fond, côtés ; léger affaissement / gonflement
  const net = new THREE.MeshStandardMaterial({ map: netTex, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xeeeeea, roughness: 0.9 });
  const panels = [
    netPanel([[-hw, H, 0], [hw, H, 0], [hw, H, dT], [-hw, H, dT]], 24, 4, (u, v) => [0, -0.12 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), 0]),
    netPanel([[-hw, 0, dB], [hw, 0, dB], [hw, H, dT], [-hw, H, dT]], 24, 10, (u, v) => [0, 0, 0.18 * sign * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)]),
    netPanel([[-hw, 0, 0], [-hw, 0, dB], [-hw, H, dT], [-hw, H, 0]], 8, 10, (u, v) => [-0.08 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), 0, 0]),
    netPanel([[hw, 0, 0], [hw, 0, dB], [hw, H, dT], [hw, H, 0]], 8, 10, (u, v) => [0.08 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v), 0, 0]),
  ];
  for (const geo of panels) { const m = new THREE.Mesh(geo, net); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.position.z = zLine;
  scene.add(g);
}

function makeCornerFlags() {
  const pole = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 });
  const flag = new THREE.MeshStandardMaterial({ color: C.grenat, roughness: 0.8, side: THREE.DoubleSide });
  for (const [x, z] of [[-PITCH.halfW, 0], [PITCH.halfW, 0], [-PITCH.halfW, PITCH.len], [PITCH.halfW, PITCH.len]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 8), pole);
    p.position.set(x, 0.75, z); p.castShadow = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.32, 4, 1), flag);
    f.position.set(x + (x < 0 ? 0.24 : -0.24), 1.33, z); f.castShadow = true;
    scene.add(p, f);
  }
}

/* ---------- ballon ---------- */
function makeBall() {
  const tex = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = "#f4f3ee"; g.fillRect(0, 0, w, h);
    // panneaux : coutures fines + deux vagues marine / grenat (aucune marque)
    g.strokeStyle = "rgba(60,60,70,0.35)"; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo((i * w) / 6, 0); g.bezierCurveTo((i * w) / 6 + 60, h * 0.35, (i * w) / 6 - 60, h * 0.65, (i * w) / 6, h); g.stroke(); }
    g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
    for (const [c, off] of [["#0B1F3A", 0], ["#A50044", w / 2]]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(off + 40, h * 0.3);
      g.bezierCurveTo(off + 180, h * 0.1, off + 300, h * 0.55, off + 470, h * 0.35);
      g.lineTo(off + 470, h * 0.47);
      g.bezierCurveTo(off + 300, h * 0.68, off + 180, h * 0.22, off + 40, h * 0.42);
      g.closePath(); g.fill();
    }
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 48, 32),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }));
  ball.position.set(BALL.x, BALL.r, BALL.z);
  ball.rotation.set(0.4, 1.2, 0.2);
  ball.castShadow = true; ball.receiveShadow = true;
  scene.add(ball);
}

/* ---------- stade : trois anneaux (super-ellipse autour du terrain) ---------- */
const BOWL = { cx: 0, cz: PITCH.len / 2, a: PITCH.halfW + 9, b: PITCH.len / 2 + 11, n: 3, seg: LOW ? 140 : 220 };
function rim(t, d) {
  const c = Math.cos(t), s = Math.sin(t), e = 2 / BOWL.n;
  return [BOWL.cx + (BOWL.a + d) * Math.sign(c) * Math.abs(c) ** e, BOWL.cz + (BOWL.b + d) * Math.sign(s) * Math.abs(s) ** e];
}
function band(d0, y0, d1, y1, mat, uLen, shade = null) {
  const N = BOWL.seg, pos = [], uv = [], idx = [], col = [];
  let arc = 0, prev = rim(0, d0);
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2, p0 = rim(t, d0), p1 = rim(t, d1);
    arc += Math.hypot(p0[0] - prev[0], p0[1] - prev[1]); prev = p0;
    pos.push(p0[0], y0, p0[1], p1[0], y1, p1[1]);
    uv.push(arc / uLen, 0, arc / uLen, 1);
    if (shade) col.push(shade[0], shade[0], shade[0], shade[1], shade[1], shade[1]);
    if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (shade) { geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); mat.vertexColors = true; }
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat);
  scene.add(m);
  return m;
}
function crowdTex(rows, s) {
  // une travée de 20 m : 40 places par rangée, sièges, supporters, allées
  seed = s;
  const W = LOW ? 512 : 1024, rh = LOW ? 10 : 16, H = rows * rh, pw = W / 40;
  return canvasTex(W, H, (g) => {
    g.fillStyle = "#081225"; g.fillRect(0, 0, W, H);
    const shirts = ["#0d3f86", "#0d3f86", "#8e0b3e", "#8e0b3e", "#e9e7df", "#1b1f2a", "#2a2f3a", "#c9a227", "#384a63"];
    const skins = ["#e3bea0", "#c8977a", "#a4724f", "#6a462f"];
    for (let r = 0; r < rows; r++) {
      const y = H - (r + 1) * rh;
      g.fillStyle = r % 2 ? "#0b2348" : "#0e2a56";
      g.fillRect(0, y + rh * 0.55, W, rh * 0.45);
      for (let k = 0; k < 40; k++) {
        if (rnd() < 0.06) continue;
        const x = k * pw + pw * (0.1 + rnd() * 0.25);
        g.fillStyle = shirts[Math.floor(rnd() * shirts.length)];
        g.fillRect(x, y + rh * 0.32, pw * 0.64, rh * 0.5);
        g.fillStyle = skins[Math.floor(rnd() * skins.length)];
        g.fillRect(x + pw * 0.17, y + rh * 0.06, pw * 0.3, rh * 0.28);
        if (rnd() < 0.07) { g.fillStyle = rnd() < 0.5 ? "#8e0b3e" : "#0d3f86"; g.fillRect(x - pw * 0.15, y, pw * 0.95, rh * 0.13); }
      }
      g.fillStyle = "rgba(0,0,0,0.4)"; g.fillRect(0, y + rh * 0.93, W, rh * 0.07);
    }
    g.fillStyle = "#091629";
    g.fillRect(W * 0.245, 0, pw * 0.7, H); g.fillRect(W * 0.745, 0, pw * 0.7, H);
  }, { repeat: [1, 1] });
}
function stripTex(fill, line, dots) {
  return canvasTex(512, 32, (g) => {
    g.fillStyle = fill; g.fillRect(0, 0, 512, 32);
    g.fillStyle = line; g.fillRect(0, 21, 512, 4);
    if (dots) for (let x = 10; x < 512; x += 32) { g.fillStyle = "#fff"; g.fillRect(x, 8, 3, 3); }
  }, { repeat: [1, 1] });
}

const anim = { flashes: null, life: null, boards: null };
function makeStadium() {
  // fossé / pelouse de bord, mur bas
  const tiers = [
    [0, 0.9, 20, 11.5, 24, 0.5, 1201],
    [21, 13.5, 33, 22.5, 14, 0.42, 2402],
    [34, 25, 58, 44, 30, 0.34, 3603],
  ];
  for (const [d0, y0, d1, y1, rows, k, s] of tiers) {
    band(d0, y0, d1, y1, new THREE.MeshBasicMaterial({ map: crowdTex(rows, s), color: new THREE.Color(k, k, k), side: THREE.DoubleSide }), 20, [1.45, 0.75]);
  }
  band(0, 0, 0, 0.9, new THREE.MeshBasicMaterial({ map: stripTex("#0a1528", "#A50044", false), side: THREE.DoubleSide }), 16);
  // anneaux lumineux entre les niveaux (bandeaux LED unis, sans publicité)
  const ledA = new THREE.MeshBasicMaterial({ map: stripTex("#0b1f3a", "#c8125a", true), color: new THREE.Color(1.1, 1.1, 1.1), side: THREE.DoubleSide });
  band(20, 11.5, 21, 13.5, ledA, 16);
  band(33, 22.5, 34, 25, ledA, 16);
  // couronne : mur haut, auvent, rampe de projecteurs
  band(58, 44, 58, 47.5, new THREE.MeshBasicMaterial({ color: 0x060d18, side: THREE.DoubleSide }), 20);
  band(50, 49, 59, 47.5, new THREE.MeshBasicMaterial({ color: 0x0b1626, side: THREE.DoubleSide }), 20);
  const nLamps = LOW ? 110 : 170;
  const lamp = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.1, 0.25),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 5.3, 4.9), toneMapped: true }), nLamps);
  const o = new THREE.Object3D();
  for (let i = 0; i < nLamps; i++) {
    const t = (i / nLamps) * Math.PI * 2, [x, z] = rim(t, 50.4);
    o.position.set(x, 48.6, z);
    o.lookAt(BOWL.cx, 0, BOWL.cz);
    o.updateMatrix();
    lamp.setMatrixAt(i, o.matrix);
  }
  scene.add(lamp);

  // ciel : dôme en dégradé + étoiles discrètes
  const sky = canvasTex(4, 256, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, "#01040a"); grd.addColorStop(0.5, "#061226"); grd.addColorStop(0.82, "#132a4d"); grd.addColorStop(1, "#1d3a63");
    g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false })));
  const sp = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) {
    const th = rnd() * Math.PI * 2, ph = rnd() * 1.1;
    sp.set([Math.cos(th) * Math.sin(ph) * 550, Math.cos(ph) * 550, BOWL.cz + Math.sin(th) * Math.sin(ph) * 550], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x9fb6d6, size: 1.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.6 })));

  // flashs d'appareils photo dans la foule
  const nF = LOW ? 140 : 300, fp = new Float32Array(nF * 3), fc = new Float32Array(nF * 3);
  for (let i = 0; i < nF; i++) {
    const tr = tiers[Math.floor(rnd() * 3)], f = rnd(), [x, z] = rim(rnd() * Math.PI * 2, tr[0] + (tr[2] - tr[0]) * f);
    fp.set([x, tr[1] + (tr[3] - tr[1]) * f + 0.3, z], i * 3);
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  fg.setAttribute("color", new THREE.BufferAttribute(fc, 3));
  const dot = canvasTex(32, 32, (g) => {
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, "#fff"); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  });
  anim.flashes = new THREE.Points(fg, new THREE.PointsMaterial({ size: 1.4, map: dot, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  anim.life = new Float32Array(nF);
  scene.add(anim.flashes);
}

/* ---------- panneaux LED autour du terrain (texte du site, aucun logo) ---------- */
function makeBoards() {
  const msgs = [["404 · PAGE INTROUVABLE", "#0B1F3A", "#F6F5F0"], ["FAIS COMME MESSI", "#A50044", "#F6F5F0"],
                ["CAMP NOU · 01.05.2019", "#0B1F3A", "#F6F5F0"], ["COUP FRANC · 29 M", "#071426", "#ff4d8d"]];
  const tex = canvasTex(2048, 64, (g) => {
    const w = 2048 / msgs.length;
    msgs.forEach(([t, bg, fg], i) => {
      g.fillStyle = bg; g.fillRect(i * w, 0, w, 64);
      g.fillStyle = fg; g.font = "italic 900 36px Archivo, 'Arial Narrow', Arial, sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, i * w + w / 2, 35);
    });
  }, { repeat: [1, 1] });
  const X = PITCH.halfW + 4.5, Z0 = -4.2, Z1 = PITCH.len + 4.2;
  const path = [[-X, Z0], [X, Z0], [X, Z1], [-X, Z1], [-X, Z0]];
  const pos = [], uv = [], idx = [];
  let arc = 0;
  path.forEach((p, i) => {
    if (i) arc += Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]);
    pos.push(p[0], 0, p[1], p[0], 0.9, p[1]);
    uv.push(arc / 26, 0, arc / 26, 1);
    if (i < path.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.35, 1.35, 1.35), side: THREE.DoubleSide })));
  anim.boards = tex;
}

/* ---------- construction ---------- */
makeGrass();
makeLines();
makeGoal(0, -1);
makeGoal(PITCH.len, 1);
makeCornerFlags();
makeBall();
makeStadium();
makeBoards();

/* ---------- post-traitement : bloom des projecteurs ---------- */
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: LOW ? 2 : 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  // garde la cage et le mur cadrés en portrait (iPad vertical)
  camera.fov = w / h < 1 ? 74 : 60;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(w, h);
  bloom.setSize((w * pixelRatio) / 2, (h * pixelRatio) / 2);
}
addEventListener("resize", resize);
resize();

/* ---------- regard : légère respiration + suivi du pointeur (±2°) ---------- */
const look = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener("pointermove", (e) => {
  look.tx = (e.clientX / innerWidth - 0.5) * 2;
  look.ty = (e.clientY / innerHeight - 0.5) * 2;
}, { passive: true });

const fpsEl = $("[data-cf-fps]");
if (params.has("fps")) fpsEl.hidden = false;
const loading = $("[data-cf-loading]");
let last = performance.now(), frames = 0, acc = 0, probe = 0, probeN = 0, tuned = false;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  // caméra
  look.x += (look.tx - look.x) * (1 - Math.exp(-3 * dt));
  look.y += (look.ty - look.y) * (1 - Math.exp(-3 * dt));
  const br = reduce ? 0 : Math.sin(t * 1.1) * 0.012;
  camera.position.set(camBase.x, camBase.y + br, camBase.z);
  camera.lookAt(lookBase.x + look.x * 1.1, lookBase.y - look.y * 0.5 + br * 0.5, lookBase.z);

  // panneaux qui défilent, flashs
  if (anim.boards && !reduce) anim.boards.offset.x = (anim.boards.offset.x + dt * 0.04) % 1;
  const life = anim.life, col = anim.flashes.geometry.attributes.color;
  for (let i = 0; i < life.length; i++) {
    if (life[i] > 0) life[i] = Math.max(0, life[i] - dt * 7);
    else if (!reduce && rnd() < dt * 0.35) life[i] = 1;
    col.array[i * 3] = col.array[i * 3 + 1] = life[i]; col.array[i * 3 + 2] = life[i] * 0.95;
  }
  col.needsUpdate = true;

  composer.render(dt);

  // mesure : si les 90 premières images sont lentes, on baisse la résolution
  if (!tuned && probeN < 90) { probe += dt; probeN++; }
  if (!tuned && probeN === 90) {
    tuned = true;
    if (probe / 90 > 1 / 45 && pixelRatio > 1) { pixelRatio = 1; renderer.setPixelRatio(1); resize(); }
  }
  frames++; acc += dt;
  if (acc > 0.5) {
    if (!fpsEl.hidden) fpsEl.textContent = `${Math.round(frames / acc)} i/s · ×${pixelRatio}${LOW ? " · tactile" : ""}`;
    frames = 0; acc = 0;
  }
  if (loading && !loading.classList.contains("is-done")) loading.classList.add("is-done");
}
requestAnimationFrame(frame);
