/* =========================================================
   404 — coup franc au Camp Nou (01.05.2019, contre Liverpool)
   Le jeu : on ne revient sur le site qu'en marquant.
   Intro (« Jouer ») → tir au geste (souris ou doigt) → raté : message court,
   ballon remis tout seul, essais illimités → but : ralenti, filet qui bouge,
   foule qui explose, « BUT ! », bouton « Retour à l'accueil ».
   Physique : js/coupfranc/physique.js ; mur et gardien : mur.js, gardien.js ;
   sons générés par le code : son.js ; personnages 3D animés (Xbot de Three.js,
   tenues peintes par zones ; voir docs/personnages-mixamo.md).
   Seule exception : sans WebGL (ou si Three.js ne se charge pas), un simple
   lien vers l'accueil (voir le script de secours dans 404.html).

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
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { lireGeste, lancer } from "/js/coupfranc/geste.js";
import { nouveauTir, avancerTir } from "/js/coupfranc/tir.js";
import { creerMur, hauteurSaut, MUR } from "/js/coupfranc/mur.js";
import { creerGardien, pose as poseGardien } from "/js/coupfranc/gardien.js";
import { creerSon } from "/js/coupfranc/son.js";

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
const EYE = 1.6, BEHIND = 3.0;
// fond du filet de la cage visée, déformé quand le ballon s'y loge
const filet = { maillage: null, base: null, t: null, ix: 0, iy: 0, A: 0, amp: 1 };                       // le ballon reste dans le bas du cadre

/* ---------- rendu ---------- */
const canvas = $("[data-cf-canvas]");
// seule exception au « marquer pour sortir » : sans WebGL, lien simple vers l'accueil
function webglDispo() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch { return false; }
}
if (!webglDispo()) { window.__cfSecours?.(); throw new Error("WebGL indisponible : lien de secours affiché"); }
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); }
catch (err) { window.__cfSecours?.(); throw err; }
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
  panels.forEach((geo, i) => {
    const m = new THREE.Mesh(geo, net); m.castShadow = true; m.receiveShadow = true; g.add(m);
    if (sign < 0 && i === 1) { filet.maillage = m; filet.base = geo.attributes.position.array.slice(); }
  });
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
  return ball;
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

const anim = { flashes: null, life: null, boards: null, tiers: [], liesse: 0 };
function makeStadium() {
  // fossé / pelouse de bord, mur bas
  const tiers = [
    [0, 0.9, 20, 11.5, 24, 0.5, 1201],
    [21, 13.5, 33, 22.5, 14, 0.42, 2402],
    [34, 25, 58, 44, 30, 0.34, 3603],
  ];
  for (const [d0, y0, d1, y1, rows, k, s] of tiers) {
    const mat = new THREE.MeshBasicMaterial({ map: crowdTex(rows, s), color: new THREE.Color(k, k, k), side: THREE.DoubleSide });
    band(d0, y0, d1, y1, mat, 20, [1.45, 0.75]);
    anim.tiers.push({ map: mat.map, rows });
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
const ballMesh = makeBall();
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


/* =========================================================
   Joueurs : mur de 4 (rouge, sans logo) et gardien (jaune)
   Personnage : Xbot.glb (Three.js, rig Mixamo) ; les tenues sont peintes en
   couleurs de sommets selon la zone du corps, lue sur la pose de liaison
   (T-pose) : tête, bras, maillot, short, chaussettes, chaussures.
   Animations : « idle » (respiration) ; le saut du mur et le plongeon du
   gardien sont procéduraux (le mannequin n'a pas ces clips). Avec des
   personnages Mixamo, les clips nommés dans CLIPS sont utilisés s'ils
   existent (voir docs/personnages-mixamo.md).
   ========================================================= */
// Personnages : un fichier par rôle. peindre = true : tenue peinte par zones (mannequin uni) ;
// false : on garde les textures du fichier (personnage Mixamo déjà habillé).
const PERSONNAGES = {
  mur: { fichier: "/assets/3d/joueurs/xbot.glb", peindre: true, taille: 1.8 },
  gardien: { fichier: "/assets/3d/joueurs/xbot.glb", peindre: true, taille: 1.9 },
};
// Clips reconnus (nom exact dans le .glb) ; s'ils manquent, mouvement procédural.
const CLIPS = {
  attente: ["idle", "Idle", "Breathing Idle", "Goalkeeper Idle"],
  saut: ["Jump", "saut", "Jumping"],
  plongeonGauche: ["Dive_Left", "plongeon_gauche", "Goalkeeper Diving Save Left"],
  plongeonDroite: ["Dive_Right", "plongeon_droite", "Goalkeeper Diving Save Right"],
};
const trouverClip = (gltf, noms) => gltf.animations.find((a) => noms.includes(a.name));
const TENUES = {
  rouge: { maillot: 0xc8102e, short: 0xb00c26, chaussettes: 0xc8102e, chaussures: 0x141414, gants: null, manchesLongues: false },
  gardien: { maillot: 0xf2d21b, short: 0x1b1b1d, chaussettes: 0xf2d21b, chaussures: 0x141414, gants: 0xeeeeea, manchesLongues: true },
};
const PEAUX = [0xe0b59a, 0xc58f6d, 0x9d6b4b, 0x6b4630, 0xd9a888];
const CHEVEUX = [0x2a1c14, 0x111111, 0x4a3020, 0x1d1a17];

const mur = creerMur({ x: BALL.x, y: BALL.r, z: BALL.z });
const MUR_DELAI = MUR.delai, MUR_DUREE = MUR.duree;
let gardien = creerGardien();
const joueurs = { mur: [], gardien: null, pret: false };

function peindre(geo, tenue, peau, cheveux) {
  // couleur par sommet selon la zone (pose de liaison en T, hauteur normalisée h, |x| relatif)
  const pos = geo.attributes.position, n = pos.count;
  geo.computeBoundingBox();
  const bb = geo.boundingBox, H = bb.max.y - bb.min.y, X = Math.max(bb.max.x, -bb.min.x);
  const col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const h = (pos.getY(i) - bb.min.y) / H, ax = Math.abs(pos.getX(i)) / X;
    let k;
    const bras = ax > 0.21 && h > 0.7;
    if (bras) {
      if (ax > 0.8) k = tenue.gants ?? peau;                                // mains
      else if (ax < (tenue.manchesLongues ? 0.8 : 0.4)) k = tenue.maillot;   // manches
      else k = peau;                                                          // avant-bras
    } else if (h > 0.955) k = cheveux;
    else if (h > 0.83) k = peau;                                              // cou, visage
    else if (h > 0.52) k = h > 0.815 ? 0xf4f2ec : tenue.maillot;             // maillot (+ liseré de col)
    else if (h > 0.4) k = tenue.short;
    else if (h > 0.29) k = peau;                                              // genoux
    else if (h > 0.065) k = h > 0.27 ? 0xf4f2ec : tenue.chaussettes;         // chaussettes (+ revers)
    else k = tenue.chaussures;
    c.setHex(k);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
}

function preparerJoueur(gltf, tenue, i, taille, peint = true) {
  const modele = SkeletonUtils.clone(gltf.scene);
  const peau = PEAUX[i % PEAUX.length], cheveux = CHEVEUX[i % CHEVEUX.length];
  modele.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (peint) {
      o.geometry = o.geometry.clone();
      peindre(o.geometry, tenue, peau, cheveux);
      o.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
    }
    o.castShadow = true; o.receiveShadow = true;
    o.frustumCulled = false;
  });
  // mise à l'échelle sur la taille voulue, mesurée sur les os en pose de repos
  // (la boîte englobante d'un maillage skinné n'est pas fiable avant la première image)
  modele.updateMatrixWorld(true);
  const yOs = (nom, defaut) => { const o = modele.getObjectByName(nom); return o ? new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).y : defaut; };
  const tete = yOs("mixamorig:HeadTop_End", 1.8), hanchesY = yOs("mixamorig:Hips", 1.0);
  const k = taille / tete;
  modele.scale.setScalar(k);
  // pivot aux hanches (pour le plongeon) : le modèle est accroché sous le pivot
  const hy = hanchesY * k;
  const pivot = new THREE.Group(), cap = new THREE.Group();
  cap.add(modele);
  modele.position.y = -hy;
  pivot.add(cap);
  const mixer = new THREE.AnimationMixer(modele);
  const clip = trouverClip(gltf, CLIPS.attente);
  let attente = null;
  if (clip) {
    attente = mixer.clipAction(clip);
    attente.time = (i * 0.83) % clip.duration;             // respirations décalées
    attente.timeScale = 0.85 + (i % 3) * 0.08;
    attente.play();
  }
  // clips d'action (fichiers Mixamo) : joués une fois, au bon moment
  const unique = (noms) => {
    const c = trouverClip(gltf, noms);
    if (!c) return null;
    const a = mixer.clipAction(c);
    a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
    return a;
  };
  const actions = { attente, saut: unique(CLIPS.saut), plongeonG: unique(CLIPS.plongeonGauche), plongeonD: unique(CLIPS.plongeonDroite) };
  const os = {
    G: modele.getObjectByName("mixamorig:LeftArm"), D: modele.getObjectByName("mixamorig:RightArm"),
    avG: modele.getObjectByName("mixamorig:LeftForeArm"), avD: modele.getObjectByName("mixamorig:RightForeArm"),
  };
  return { pivot, cap, modele, mixer, hy, os, actions, joue: null };
}

/** Lance un clip d'action en fondu depuis l'attente ; durée cible facultative (s). */
function jouer(p, action, duree) {
  if (!action || p.joue === action) return;
  action.reset();
  if (duree) action.timeScale = action.getClip().duration / duree;
  action.play();
  if (p.actions.attente) p.actions.attente.crossFadeTo(action, 0.12, false);
  p.joue = action;
}
function revenirAttente(p) {
  if (!p.joue) return;
  const a = p.actions.attente;
  if (a) { a.reset().play(); p.joue.crossFadeTo(a, 0.25, false); }
  else p.joue.stop();
  p.joue = null;
}

const chargeur = new GLTFLoader(), cache = new Map();
const charger = (url) => {
  if (!cache.has(url)) cache.set(url, new Promise((ok, ko) => chargeur.load(url, ok, undefined, ko)));
  return cache.get(url);
};
Promise.all([charger(PERSONNAGES.mur.fichier), charger(PERSONNAGES.gardien.fichier)]).then(([gMur, gGardien]) => {
  mur.joueurs.forEach((j, i) => {
    const p = preparerJoueur(gMur, TENUES.rouge, i, PERSONNAGES.mur.taille + (i % 2) * 0.06, PERSONNAGES.mur.peindre);
    p.pivot.position.set(j.x, p.hy, j.z);
    p.cap.rotation.y = j.cap;
    scene.add(p.pivot);
    joueurs.mur.push(p);
  });
  const g = preparerJoueur(gGardien, TENUES.gardien, 4, PERSONNAGES.gardien.taille, PERSONNAGES.gardien.peindre);
  g.cap.rotation.y = Math.atan2(BALL.x - gardien.x, BALL.z - gardien.z);
  scene.add(g.pivot);
  joueurs.gardien = g;
  joueurs.pret = true;
}).catch((err) => { joueurs.echec = true; console.warn("Personnages non chargés :", err); });

const qBras = new THREE.Quaternion(), axeZ = new THREE.Vector3(0, 0, 1);
function majJoueurs(dt, tTir) {
  if (!joueurs.pret) return;
  // mur : respiration, puis saut à la frappe (clip « saut » s'il existe, sinon saut procédural, bras levés)
  const h = tTir == null ? 0 : hauteurSaut(mur, tTir);
  for (const p of joueurs.mur) {
    if (tTir == null) revenirAttente(p);
    else if (p.actions.saut && tTir >= mur.tFrappe + MUR_DELAI) jouer(p, p.actions.saut, MUR_DUREE + 0.25);
    p.mixer.update(dt);
    if (p.actions.saut) continue;                            // le clip porte déjà le saut
    p.pivot.position.y = p.hy + h;
    if (h > 0) {
      const k = Math.min(1, h / 0.15);
      if (p.os.G) p.os.G.quaternion.slerp(qBras.setFromAxisAngle(axeZ, 1.2), k);
      if (p.os.D) p.os.D.quaternion.slerp(qBras.setFromAxisAngle(axeZ, -1.2), k);
    }
  }
  // gardien : attente animée, puis plongeon ; le pivot (hanches) suit toujours la pose calculée
  const g = joueurs.gardien;
  const P = poseGardien(gardien, tTir ?? 0);
  const clipPlongeon = P.dir.x < 0 ? g.actions.plongeonG : g.actions.plongeonD;
  if (tTir == null) revenirAttente(g);
  else if (clipPlongeon && gardien.phase === "plonge" && tTir >= gardien.tPlonge) jouer(g, clipPlongeon, gardien.cfg.dureePlongeon + 0.5);
  g.mixer.update(dt);
  g.pivot.position.set(P.H.x, P.H.y - gardien.cfg.hanches + g.hy, gardien.z);
  if (clipPlongeon) { g.pivot.rotation.z = 0; return; }      // le clip porte le roulis et les bras
  g.pivot.rotation.z = -P.roulis;
  if (P.k > 0) {
    if (g.os.G) g.os.G.quaternion.slerp(qBras.setFromAxisAngle(axeZ, Math.PI / 2), P.k);
    if (g.os.D) g.os.D.quaternion.slerp(qBras.setFromAxisAngle(axeZ, -Math.PI / 2), P.k);
    if (g.os.avG) g.os.avG.quaternion.slerp(qBras.identity(), P.k);
    if (g.os.avD) g.os.avD.quaternion.slerp(qBras.identity(), P.k);
  }
}

/* =========================================================
   Tir au geste : on glisse depuis le ballon vers le but (souris ou doigt).
   Lecture du geste : js/coupfranc/geste.js ; un seul tir à la fois.
   ========================================================= */
const traceCv = $("[data-cf-trace]"), traceCtx = traceCv.getContext("2d");
const msgEl = $("[data-cf-msg]");
const ui = {
  intro: $("[data-cf-intro]"), jouer: $("[data-cf-jouer]"), but: $("[data-cf-but]"),
  retour: $("[data-cf-retour]"), son: $("[data-cf-son]"),
};
const son = creerSon();
// états : intro → pret → vol → (rate → pret) | but (fin : bouton « Retour à l'accueil »)
const jeu = { etat: "intro", geste: null, trace: [], traceAlpha: 0, tir: null, tTir: null, tBut: 0, sonTouche: false };
const vBall = new THREE.Vector3();

function ecranBallon() {
  vBall.set(BALL.x, BALL.r, BALL.z).project(camera);
  const x = (vBall.x * 0.5 + 0.5) * innerWidth, y = (-vBall.y * 0.5 + 0.5) * innerHeight;
  // rayon apparent du ballon (pour la zone de départ du geste)
  const d = camera.position.distanceTo(new THREE.Vector3(BALL.x, BALL.r, BALL.z));
  const r = (BALL.r / d) / Math.tan((camera.fov * Math.PI) / 360) * (innerHeight / 2);
  return { x, y, r };
}

function message(txt, ms = 1600, petit = false) {
  msgEl.textContent = txt;
  msgEl.classList.toggle("is-petit", petit);
  msgEl.classList.add("is-on");
  clearTimeout(message.t);
  message.t = setTimeout(() => msgEl.classList.remove("is-on"), ms);
}

/** Message court d'un tir raté, d'après ce que le ballon a touché en premier. */
function messageRate(e) {
  if (e.touche === "mur") return "Dans le mur.";
  if (e.touche === "arret") return "Arrêté.";
  if (e.montant) return "Poteau !";
  return "À côté.";
}

// son : préférence mémorisée (si le stockage est disponible)
try { if (localStorage.getItem("cf-son") === "0") { son.couper(true); ui.son.setAttribute("aria-pressed", "false"); } } catch { /* stockage indisponible */ }
ui.son.addEventListener("click", () => {
  const muet = son.actif;
  son.couper(muet);
  ui.son.setAttribute("aria-pressed", String(!muet));
  try { localStorage.setItem("cf-son", muet ? "0" : "1"); } catch { /* stockage indisponible */ }
});

ui.jouer.addEventListener("click", () => {
  son.demarrer();
  son.sifflet();
  ui.intro.classList.remove("is-on");
  jeu.etat = "pret";
  setTimeout(() => { if (jeu.etat === "pret") message("Glisse depuis le ballon vers le but", 2200, true); }, 500);
});

function versLeBut(e) {
  if (e.target.closest("a, button")) return;
  if (jeu.etat !== "pret") return;
  jeu.geste = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
  jeu.trace = [{ x: e.clientX, y: e.clientY }];
  jeu.traceAlpha = 1;
}
addEventListener("pointerdown", versLeBut);
addEventListener("pointermove", (e) => {
  if (!jeu.geste) return;
  for (const ev of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) {
    jeu.geste.push({ x: ev.clientX, y: ev.clientY, t: ev.timeStamp || e.timeStamp });
    jeu.trace.push({ x: ev.clientX, y: ev.clientY });
  }
}, { passive: true });
addEventListener("pointerup", finGeste);
addEventListener("pointercancel", () => { jeu.geste = null; });

function finGeste() {
  if (!jeu.geste) return;
  const pts = jeu.geste;
  jeu.geste = null;
  if (jeu.etat !== "pret") return;
  const b = ecranBallon();
  const g = lireGeste(pts, { balle: b, rayonDepart: Math.max(70, b.r * 4), hauteur: innerHeight });
  if (!g.ok) {
    if (g.raison === "depart") message("Pars du ballon", 1100, true);
    else if (g.raison === "bas") message("Glisse vers le but", 1100, true);
    return;
  }
  jeu.dernierGeste = { ...g, points: pts.length, duree: pts[pts.length - 1].t - pts[0].t };
  tirer(g);
}

function tirer(g, opts = {}) {
  const L = lancer(g, { x: BALL.x, y: BALL.r, z: BALL.z });
  gardien = creerGardien(opts.rnd != null ? { rnd: () => opts.rnd } : {});
  if (joueurs.gardien) joueurs.gardien.cap.rotation.y = Math.atan2(BALL.x - gardien.x, BALL.z - gardien.z);
  jeu.tir = nouveauTir({ x: BALL.x, y: BALL.r, z: BALL.z }, L.v, L.w, mur, gardien);
  jeu.tTir = 0;
  jeu.sonTouche = false;
  jeu.etat = "vol";
  son.frappe(0.6 + 0.4 * (g.puissance ?? 0.7));
  son.tension(true);
}

function majTir(dt) {
  if (!jeu.tir) return;
  const T = jeu.tir;
  if (!T.fini) avancerTir(T, dt);
  jeu.tTir = T.e.t;
  // filet : le ballon touche le fond → le filet se tend puis oscille
  //  (ballon lent qui ne va pas au fond : le filet bouge quand même, moins fort)
  if (T.e.dansLeBut && filet.t == null && (T.e.auFond != null || jeu.tBut > 0.25)) {
    filet.t = 0; filet.ix = T.e.p.x; filet.iy = Math.max(0.3, T.e.p.y);
    filet.amp = Math.min(1, Math.max(0.35, Math.hypot(T.e.v.x, T.e.v.y, T.e.v.z) / 18));
  }
  ballMesh.position.set(T.e.p.x, T.e.p.y, T.e.p.z - (filet.t != null && T.e.auFond != null ? filet.A : 0));
  const sp = Math.hypot(T.e.v.x, T.e.v.z);
  ballMesh.rotation.y += T.e.w.y * dt;
  ballMesh.rotation.x -= (sp / BALL.r) * dt * 0.15;
  // premier contact : son du montant
  if (T.e.tTouche != null && !jeu.sonTouche) { jeu.sonTouche = true; if (T.e.montant) son.poteau(); }
  if (jeu.etat !== "vol") return;
  if (T.e.issue === "but") { but(); return; }
  // raté : issue définitive, ou ballon dévié depuis 0,9 s (on n'attend pas qu'il s'arrête)
  if (T.fini || (T.e.tTouche != null && T.e.t - T.e.tTouche > 0.9)) rate();
}

function rate() {
  jeu.etat = "rate";
  message(messageRate(jeu.tir.e), 1500);
  son.clameur("rate");
  son.tension(false);
  setTimeout(reinitialiser, 1800);
}

function but() {
  jeu.etat = "but";
  jeu.tBut = 0;
  son.clameur("but");
  anim.liesse = 1;
  setTimeout(() => ui.but.classList.add("is-on"), 450);
  setTimeout(() => { ui.but.classList.add("is-bouton"); ui.retour.focus({ preventScroll: true }); }, 2400);
}

function reinitialiser() {
  jeu.etat = "pret"; jeu.tir = null; jeu.tTir = null; jeu.sonTouche = false;
  mur.tFrappe = null;
  gardien = creerGardien();
  ballMesh.position.set(BALL.x, BALL.r, BALL.z);
  son.sifflet(0.28);
}

function majFilet(dt) {
  if (filet.t == null || !filet.maillage) return;
  filet.t += dt;
  const t = filet.t;
  // tension puis oscillation amortie (~1,3 Hz)
  filet.A = 0.42 * filet.amp * (1 - Math.exp(-22 * t)) * Math.exp(-1.9 * t) * Math.cos(2 * Math.PI * 1.3 * t);
  const pos = filet.maillage.geometry.attributes.position, b = filet.base;
  for (let i = 0; i < pos.count; i++) {
    const x = b[i * 3], y = b[i * 3 + 1];
    const g = Math.exp(-((x - filet.ix) ** 2 + (y - filet.iy) ** 2) / 0.6);
    pos.array[i * 3 + 2] = b[i * 3 + 2] - filet.A * g;
  }
  pos.needsUpdate = true;
}

function dessinerTrace(dt) {
  const w = traceCv.width, h = traceCv.height, dpr = traceCv.width / innerWidth;
  traceCtx.clearRect(0, 0, w, h);
  if (!jeu.geste && jeu.traceAlpha > 0) jeu.traceAlpha = Math.max(0, jeu.traceAlpha - dt * 2.5);
  if (jeu.trace.length < 2 || jeu.traceAlpha <= 0) return;
  traceCtx.save();
  traceCtx.scale(dpr, dpr);
  traceCtx.lineCap = "round"; traceCtx.lineJoin = "round";
  const n = jeu.trace.length;
  for (let i = 1; i < n; i++) {
    const a = jeu.trace[i - 1], b = jeu.trace[i], u = i / n;
    traceCtx.strokeStyle = `rgba(246,245,240,${(0.15 + 0.75 * u) * jeu.traceAlpha})`;
    traceCtx.lineWidth = 1.5 + 4 * u;
    traceCtx.beginPath(); traceCtx.moveTo(a.x, a.y); traceCtx.lineTo(b.x, b.y); traceCtx.stroke();
  }
  traceCtx.restore();
}
function tailleTrace() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  traceCv.width = Math.round(innerWidth * dpr); traceCv.height = Math.round(innerHeight * dpr);
}
addEventListener("resize", tailleTrace);
tailleTrace();

/* ---------- caméra : suit légèrement le ballon pendant le tir ---------- */
const suivi = new THREE.Vector3().copy(lookBase), suiviPos = new THREE.Vector3();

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
  // ralenti sur le but : 30 % pendant 1,4 s, puis retour progressif
  let lent = 1;
  if (jeu.etat === "but") { jeu.tBut += dt; lent = jeu.tBut < 1.4 ? 0.3 : Math.min(1, 0.3 + (jeu.tBut - 1.4) * 0.6); }
  const dtJeu = dt * lent;
  majTir(dtJeu);
  majFilet(dtJeu);
  majJoueurs(dtJeu, jeu.tTir);
  // cible du regard : la cage, tirée à 35 % vers le ballon pendant le tir ; léger avancement
  const enVol = jeu.etat === "vol" || jeu.etat === "but" || jeu.etat === "rate";
  const cible = enVol ? suiviPos.copy(lookBase).lerp(ballMesh.position, 0.35) : suiviPos.copy(lookBase);
  const kf = 1 - Math.exp(-(enVol ? 4 : 2) * dt);
  suivi.lerp(cible, kf);
  const avance = enVol ? Math.min(1, (jeu.tTir || 0) / 0.8) * 0.6 : 0;
  camera.position.set(camBase.x - dir.x * avance, camBase.y + br, camBase.z - dir.y * avance);
  camera.lookAt(suivi.x + look.x * 1.1, suivi.y - look.y * 0.5 + br * 0.5, suivi.z);

  // panneaux qui défilent, flashs
  if (anim.boards && !reduce) anim.boards.offset.x = (anim.boards.offset.x + dt * 0.04) % 1;
  const life = anim.life, col = anim.flashes.geometry.attributes.color;
  for (let i = 0; i < life.length; i++) {
    if (life[i] > 0) life[i] = Math.max(0, life[i] - dt * 7);
    else if (!reduce && rnd() < dt * 0.35 * (1 + 40 * anim.liesse)) life[i] = 1;
    col.array[i * 3] = col.array[i * 3 + 1] = life[i]; col.array[i * 3 + 2] = life[i] * 0.95;
  }
  col.needsUpdate = true;
  // la foule explose : les rangées sautent (décalage vertical de la texture), puis se calment
  if (anim.liesse > 0) {
    anim.liesse = Math.max(0, anim.liesse - dt * 0.12);
    anim.tiers.forEach((tr, i) => { tr.map.offset.y = reduce ? 0 : Math.abs(Math.sin(t * 9 + i * 1.7)) * (0.35 / tr.rows) * Math.min(1, anim.liesse * 2); });
  }

  composer.render(dt);
  dessinerTrace(dt);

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
  window.__cfPret = true;
  // bouton « Jouer » dès que le stade et les joueurs sont prêts
  if (ui.jouer.disabled && (joueurs.pret || joueurs.echec)) {
    ui.jouer.disabled = false;
    loading.classList.add("is-done");
  }
}
requestAnimationFrame(frame);
// tests automatisés uniquement (404.html?debug)
if (params.has("debug")) window.__cf = { jeu, mur, ecranBallon, joueurs, gardien: () => gardien, tirer, son, filet, anim,
  vue: (p, c) => { camBase.set(...p); lookBase.set(...c); suivi.copy(lookBase); } };
