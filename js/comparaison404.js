/* =========================================================
   404 — « Comparaison impossible » : la salle de musée en 3D

   Une salle sombre, un projecteur, une grande balance dorée. Les Ballons
   d'Or tombent un par un (8 côté Messi à gauche, 5 côté Ronaldo à droite),
   puis la Coupe du monde descend côté Messi : le fléau penche trop et se
   brise. L'écran « plante » (bug visuel), puis « ERREUR 404 — Comparaison
   impossible. » et la question (js/comparaison/question.js).

   Rendu : Three.js 0.170 (modules, jsDelivr). Or et métal en PBR avec
   réflexions d'environnement (RoomEnvironment), un projecteur à ombres
   douces, faisceau de lumière et poussière, léger bloom, bug en shader.
   Pas de visage, pas de logo : les noms et les trophées.

   iPad : ombres 1024, bloom à demi-résolution, Ballons d'Or instanciés
   (3 appels de dessin pour les 13), pixel ratio plafonné puis abaissé tout
   seul si les premières images sont lentes. ?q=low / ?q=high forcent,
   ?fps mesure, ?vitesse=4 accélère la séquence (tests), ?debug expose
   window.__cmp.
   ========================================================= */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import * as ui from "/js/comparaison/question.js";
import { chronologie, inclinaison, ressort, places, BALANCE, TROPHEES } from "/js/comparaison/scenario.js";

const params = new URLSearchParams(location.search);
const touch = matchMedia("(hover: none) and (pointer: coarse)").matches;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LOW = params.get("q") === "low" || (touch && params.get("q") !== "high");
const VITESSE = Math.max(0.25, Math.min(8, parseFloat(params.get("vitesse")) || 1));
const son = ui.son;

/* ---------- WebGL ? sinon, la question directement ---------- */
const canvas = document.querySelector("[data-cmp-canvas]");
function webglDispo() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
if (!webglDispo()) { window.__cmpSecours?.(); throw new Error("WebGL indisponible : question affichée directement"); }
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }); }
catch (err) { window.__cmpSecours?.(); throw err; }
let pixelRatio = Math.min(devicePixelRatio || 1, LOW ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const C = { navy: 0x0b1f3a, nuit: 0x050d1a, offwhite: 0xf6f5f0, grenat: 0xa50044, or: 0xd4af37 };
const scene = new THREE.Scene();
scene.background = new THREE.Color(C.nuit);
scene.fog = new THREE.FogExp2(C.nuit, 0.045);
// réflexions de l'or : environnement de studio, atténué (salle sombre)
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 80);
const CAM = { pos: new THREE.Vector3(0, 1.85, 6.2), cible: new THREE.Vector3(0, 1.55, 0) };

let graine = 404;
const rnd = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
function canvasTex(w, h, dessin, srgb = true) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  dessin(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

/* ---------- matériaux ---------- */
const or = new THREE.MeshPhysicalMaterial({ color: 0xe2b443, metalness: 1, roughness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.25 });
const orBrosse = new THREE.MeshPhysicalMaterial({ color: 0xc99a2e, metalness: 1, roughness: 0.38 });
const laiton = new THREE.MeshStandardMaterial({ color: 0xb8913a, metalness: 0.9, roughness: 0.35 });

/* ---------- lumières : un projecteur, un contre-jour froid, presque pas d'ambiance ---------- */
scene.add(new THREE.HemisphereLight(0x9fb6d6, 0x050d1a, 0.12));
const spot = new THREE.SpotLight(0xfff0d6, 260, 0, 0.42, 0.55, 2);
spot.position.set(0.4, 6.4, 1.8);
spot.target.position.set(0, 1.4, 0);
spot.castShadow = true;
spot.shadow.mapSize.setScalar(LOW ? 1024 : 2048);
spot.shadow.camera.near = 2; spot.shadow.camera.far = 12;
spot.shadow.bias = -0.0002; spot.shadow.normalBias = 0.02; spot.shadow.radius = 4;
scene.add(spot, spot.target);
const contre = new THREE.DirectionalLight(0x6f8fd0, 0.45);
contre.position.set(-2, 4, -5);
scene.add(contre);
const plaquesLum = new THREE.SpotLight(0xfff0d6, 18, 0, 0.7, 0.8, 2);
plaquesLum.position.set(0, 3.2, 4.2); plaquesLum.target.position.set(0, 0.4, 1.3);
scene.add(plaquesLum, plaquesLum.target);

/* ---------- salle : sol de marbre poli, mur à panneaux, cordons ---------- */
function salle() {
  const marbre = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = "#0c1420"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {                         // veines claires, sinueuses
      g.strokeStyle = `rgba(160,170,190,${0.04 + rnd() * 0.07})`; g.lineWidth = 0.6 + rnd() * 1.8;
      g.beginPath(); let x = rnd() * w, y = 0; g.moveTo(x, y);
      while (y < h) { x += (rnd() - 0.5) * 60; y += 20 + rnd() * 40; g.lineTo(x, y); }
      g.stroke();
    }
    g.strokeStyle = "rgba(212,175,55,0.18)"; g.lineWidth = 2;     // joints de dalles, filet doré
    for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, h); g.moveTo(0, k * h / 4); g.lineTo(w, k * h / 4); g.stroke(); }
  });
  marbre.wrapS = marbre.wrapT = THREE.RepeatWrapping; marbre.repeat.set(4, 4);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ map: marbre, roughness: 0.16, metalness: 0.1, envMapIntensity: 0.35 }));
  sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true;
  scene.add(sol);

  const panneaux = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = "#0a1a31"; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 8; k++) {
      const x = k * w / 8;
      const grd = g.createLinearGradient(x, 0, x + w / 8, 0);
      grd.addColorStop(0, "#0c1e38"); grd.addColorStop(0.5, "#0e2342"); grd.addColorStop(1, "#091a30");
      g.fillStyle = grd; g.fillRect(x + 6, 40, w / 8 - 12, h - 80);
      g.strokeStyle = "rgba(212,175,55,0.35)"; g.lineWidth = 2; g.strokeRect(x + 16, 56, w / 8 - 32, h - 112);
    }
  });
  panneaux.wrapS = THREE.RepeatWrapping; panneaux.repeat.set(3, 1);
  const mur = new THREE.Mesh(new THREE.PlaneGeometry(36, 9), new THREE.MeshStandardMaterial({ map: panneaux, roughness: 0.75 }));
  mur.position.set(0, 4.5, -5); mur.receiveShadow = true;
  scene.add(mur);
  // plinthe et corniche dorées
  for (const y of [0.15, 6.2]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(36, 0.08, 0.08), orBrosse); b.position.set(0, y, -4.95); scene.add(b);
  }

  // socle de marbre sombre, filets dorés
  const socle = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.9, 0.72),
    new THREE.MeshStandardMaterial({ map: marbre, color: 0x6b7280, roughness: 0.25, envMapIntensity: 0.4 }));
  socle.position.y = 0.45; socle.castShadow = true; socle.receiveShadow = true;
  scene.add(socle);
  for (const y of [0.05, 0.88]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.035, 0.76), orBrosse); f.position.y = y; scene.add(f);
  }

  // cordons de musée : poteaux dorés et corde de velours grenat
  const poteaux = [-2.6, 2.6].map((x) => {
    const g = new THREE.Group();
    const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 32), or);
    const tige = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 16), or);
    const tete = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), or);
    pied.position.y = 0.02; tige.position.y = 0.5; tete.position.y = 0.99;
    for (const m of [pied, tige, tete]) { m.castShadow = true; g.add(m); }
    g.position.set(x, 0, 2.4); scene.add(g);
    return new THREE.Vector3(x, 0.94, 2.4);
  });
  const courbe = new THREE.CatmullRomCurve3([poteaux[0], new THREE.Vector3(-1.3, 0.72, 2.45), new THREE.Vector3(0, 0.66, 2.48), new THREE.Vector3(1.3, 0.72, 2.45), poteaux[1]]);
  const corde = new THREE.Mesh(new THREE.TubeGeometry(courbe, 48, 0.022, 10), new THREE.MeshPhysicalMaterial({ color: C.grenat, roughness: 0.6, sheen: 1, sheenColor: 0xff4d8d, sheenRoughness: 0.5 }));
  corde.castShadow = true; scene.add(corde);
}

/* ---------- plaques de musée : les noms et le compte des trophées ---------- */
const plaques = {};
function plaque(cote, x) {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const g = new THREE.Group();
  const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 12), laiton); pied.position.y = 0.31;
  const cadre = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.33, 0.02), orBrosse);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.29), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.2 }));
  face.position.z = 0.011;
  const tete = new THREE.Group(); tete.add(cadre, face);
  tete.position.y = 0.66; tete.rotation.x = -0.55;
  g.add(pied, tete); g.position.set(x, 0, 1.35);
  pied.castShadow = cadre.castShadow = true;
  scene.add(g);
  plaques[cote] = { cv, tex, ballons: 0, coupe: false };
  dessinerPlaque(cote);
}
function dessinerPlaque(cote) {
  const P = plaques[cote], g = P.cv.getContext("2d"), w = 512, h = 256;
  g.fillStyle = "#0b1f3a"; g.fillRect(0, 0, w, h);
  g.strokeStyle = "#d4af37"; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28);
  g.fillStyle = "#f1d98a"; g.textAlign = "center";
  g.font = "italic 900 76px Archivo, 'Arial Narrow', Arial, sans-serif";
  g.fillText(cote === "messi" ? "MESSI" : "RONALDO", w / 2, 108);
  g.fillStyle = "#f6f5f0"; g.font = "500 28px 'IBM Plex Mono', ui-monospace, monospace";
  g.fillText(`BALLONS D'OR · ${P.ballons}`, w / 2, 164);
  if (P.coupe) { g.fillStyle = "#d4af37"; g.fillText("COUPE DU MONDE · 1", w / 2, 206); }
  P.tex.needsUpdate = true;
}

/* ---------- la balance ---------- */
const B = { pivot: 2.62, bras: 1.18, suspente: 1.0, rayonPlateau: 0.42 };
const balance = { fleau: null, bras: [], plateaux: {}, chaines: {}, f: { a: 0, v: 0 }, rompue: false };
function construireBalance() {
  const pied = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.07, 48), or); pied.position.y = 0.935;
  const colonne = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, B.pivot - 0.97, 32), or); colonne.position.y = (B.pivot + 0.97) / 2;
  const bagues = [1.25, 1.9].map((y) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 12, 32), or); t.rotation.x = Math.PI / 2; t.position.y = y; return t; });
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.075, 32, 24), or); tete.position.y = B.pivot;
  const fleche = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 24), or); fleche.position.y = B.pivot + 0.17;
  for (const m of [pied, colonne, ...bagues, tete, fleche]) { m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  balance.tete = [tete, fleche];

  const fleau = new THREE.Group(); fleau.position.y = B.pivot; scene.add(fleau);
  for (const s of [-1, 1]) {
    const bras = new THREE.Group();
    const barre = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.034, B.bras, 24), or);
    barre.rotation.z = Math.PI / 2; barre.position.x = s * B.bras / 2;
    const bout = new THREE.Mesh(new THREE.SphereGeometry(0.04, 24, 16), or); bout.position.x = s * B.bras;
    const crochet = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 24), or); crochet.position.set(s * B.bras, -0.045, 0);
    for (const m of [barre, bout, crochet]) { m.castShadow = true; bras.add(m); }
    fleau.add(bras); balance.bras.push(bras);
  }
  balance.fleau = fleau;

  // plateaux : coupelles dorées (tour), suspendues par 3 chaînettes
  const profil = [];
  for (let i = 0; i <= 16; i++) { const u = i / 16; profil.push(new THREE.Vector2(0.02 + u * B.rayonPlateau, 0.09 * u * u)); }
  profil.push(new THREE.Vector2(B.rayonPlateau + 0.012, 0.095));
  const coupelle = new THREE.LatheGeometry(profil, 64);
  for (const cote of ["messi", "ronaldo"]) {
    const p = new THREE.Group();
    const m = new THREE.Mesh(coupelle, new THREE.MeshPhysicalMaterial({ color: 0xe2b443, metalness: 1, roughness: 0.16, clearcoat: 0.5, side: THREE.DoubleSide }));
    m.castShadow = true; m.receiveShadow = true;
    const bord = new THREE.Mesh(new THREE.TorusGeometry(B.rayonPlateau + 0.012, 0.012, 12, 64), or);
    bord.rotation.x = Math.PI / 2; bord.position.y = 0.095;
    p.add(m, bord);
    scene.add(p);
    balance.plateaux[cote] = p;
    const ch = [];
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 6), orBrosse);
      c.castShadow = true; scene.add(c); ch.push(c);
    }
    balance.chaines[cote] = ch;
  }
}

/** Bout du fléau (repère monde) pour l'angle a. Messi à gauche (x < 0). */
function bout(cote, a) {
  const s = cote === "messi" ? -1 : 1;
  return new THREE.Vector3(s * B.bras * Math.cos(a), B.pivot + s * B.bras * Math.sin(a), 0);
}
const vA = new THREE.Vector3(), vB = new THREE.Vector3(), axeY = new THREE.Vector3(0, 1, 0);
function placerChaine(m, a, b) {
  vA.subVectors(b, a);
  m.position.copy(a).addScaledVector(vA, 0.5);
  m.scale.set(1, vA.length(), 1);
  m.quaternion.setFromUnitVectors(axeY, vA.normalize());
}
function majBalance() {
  const a = balance.f.a;
  balance.fleau.rotation.z = a;
  for (const cote of ["messi", "ronaldo"]) {
    const h = bout(cote, a), p = balance.plateaux[cote];
    p.position.set(h.x, h.y - B.suspente - 0.03, 0);
    balance.chaines[cote].forEach((c, k) => {
      const t = (k / 3) * Math.PI * 2 + Math.PI / 2;
      vB.set(p.position.x + Math.cos(t) * B.rayonPlateau, p.position.y + 0.095, Math.sin(t) * B.rayonPlateau);
      placerChaine(c, h, vB);
    });
  }
}

/* ---------- Ballons d'Or (modèle du site, instancié) et Coupe du monde ---------- */
const BO = { echelle: 0.2, inst: [], meshes: [], n: TROPHEES.messi + TROPHEES.ronaldo };
const mat4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3(), e4 = new THREE.Euler();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function ballonsDor(gltf) {
  const sources = [];
  gltf.scene.traverse((o) => { if (o.isMesh) sources.push(o); });
  for (const src of sources) {
    const nom = src.material.name || "";
    const mat = nom.includes("SILVER")
      ? new THREE.MeshPhysicalMaterial({ color: 0xc9ccd2, metalness: 1, roughness: 0.25 })
      : new THREE.MeshPhysicalMaterial({ color: nom.includes("text") ? 0xf0c75a : 0xe4b23c, metalness: 1, roughness: nom.includes("text") ? 0.3 : 0.14, clearcoat: 0.6, clearcoatRoughness: 0.15 });
    const im = new THREE.InstancedMesh(src.geometry, mat, BO.n);
    im.castShadow = true; im.receiveShadow = true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < BO.n; i++) im.setMatrixAt(i, ZERO);
    im.frustumCulled = false;
    scene.add(im); BO.meshes.push(im);
  }
  const pm = places(TROPHEES.messi), pr = places(TROPHEES.ronaldo);
  for (let i = 0; i < BO.n; i++) {
    const cote = i < TROPHEES.messi ? "messi" : "ronaldo", k = cote === "messi" ? i : i - TROPHEES.messi;
    BO.inst.push({ cote, place: (cote === "messi" ? pm : pr)[k], etat: "cache", y: 0, vy: 0, rot: rnd() * Math.PI * 2,
                   corps: null });
  }
}
function majInstance(i, matrice) { for (const im of BO.meshes) im.setMatrixAt(i, matrice); }

function coupeDuMonde() {
  // trophée stylisé (aucune réplique exacte) : socle à anneaux verts, corps torsadé, globe
  const g = new THREE.Group();
  const prof = [[0.0, 0], [0.075, 0], [0.075, 0.012], [0.068, 0.02], [0.068, 0.07], [0.062, 0.078], [0.05, 0.095],
    [0.036, 0.15], [0.03, 0.2], [0.042, 0.245], [0.058, 0.27], [0.06, 0.29], [0.045, 0.305], [0.0, 0.31]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const corps = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), or);
  // torsade : on tord le tour autour de l'axe (spirales des figures, sans les représenter)
  const pos = corps.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), x = pos.getX(i), z = pos.getZ(i);
    if (y > 0.09 && y < 0.3) {
      const a = (y - 0.09) * 9, r = Math.hypot(x, z) * (1 + 0.12 * Math.sin(Math.atan2(z, x) * 3 + a * 2));
      const t = Math.atan2(z, x) + a;
      pos.setX(i, Math.cos(t) * r); pos.setZ(i, Math.sin(t) * r);
    }
  }
  corps.geometry.computeVertexNormals();
  const vert = new THREE.MeshPhysicalMaterial({ color: 0x0f6b3c, roughness: 0.25, clearcoat: 1 });
  const anneaux = [0.034, 0.056].map((y) => { const t = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 12, 48), vert); t.rotation.x = Math.PI / 2; t.position.y = y; return t; });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.068, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xe9bb46, metalness: 1, roughness: 0.22, clearcoat: 0.7 }));
  globe.position.y = 0.36;
  g.add(corps, ...anneaux, globe);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.scale.setScalar(1.25);
  g.visible = false;
  scene.add(g);
  return g;
}

/* ---------- faisceau de lumière et poussière dans le projecteur ---------- */
function faisceau() {
  const h = spot.position.y - 0.0, r = Math.tan(spot.angle) * h * 1.05;
  const geo = new THREE.CylinderGeometry(0.06, r, h, 48, 1, true);
  geo.translate(0, -h / 2, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { force: { value: 0.11 }, couleur: { value: new THREE.Color(0xfff0d6) }, h: { value: h } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float force; uniform vec3 couleur; uniform float h; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float bord = pow(abs(dot(vN, vV)), 2.2); float haut = smoothstep(-h, -h*0.2, vY) * (1.0 - smoothstep(-0.3, 0.0, vY) * 0.6);
        gl_FragColor = vec4(couleur * force * bord * haut, 1.0); }`,
  });
  const cone = new THREE.Mesh(geo, mat);
  cone.position.copy(spot.position);
  cone.lookAt(spot.target.position); cone.rotateX(-Math.PI / 2);
  scene.add(cone);

  const n = LOW ? 260 : 520, pos = new Float32Array(n * 3), graines = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = rnd(), y = 0.2 + t * 5.2, rr = Math.sqrt(rnd()) * Math.tan(spot.angle) * (spot.position.y - y) * 0.95, a = rnd() * Math.PI * 2;
    pos.set([spot.position.x + Math.cos(a) * rr, y, spot.position.z + Math.sin(a) * rr], i * 3); graines[i] = rnd() * 100;
  }
  const geoP = new THREE.BufferGeometry();
  geoP.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geoP.setAttribute("graine", new THREE.BufferAttribute(graines, 1));
  const poussiere = new THREE.Points(geoP, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { temps: { value: 0 }, taille: { value: 22 * Math.min(2, devicePixelRatio || 1) }, extra: { value: 0 } },
    vertexShader: `uniform float temps; uniform float taille; uniform float extra; attribute float graine; varying float vA;
      void main(){ vec3 p = position; p.x += sin(temps*0.13 + graine)*0.25; p.y += sin(temps*0.07 + graine*1.7)*0.35; p.z += cos(temps*0.11 + graine*0.6)*0.25;
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_PointSize = taille / -mv.z * (0.6 + 0.4*sin(graine));
        vA = (0.35 + 0.65*abs(sin(temps*0.8 + graine*3.0))) * (0.55 + extra); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor = vec4(vec3(1.0,0.92,0.78)*smoothstep(0.5,0.0,d)*vA*0.55, 1.0); }`,
  }));
  scene.add(poussiere);
  return { cone, poussiere };
}

/* ---------- débris : corps rigides simples (gravité, sol, socle) ---------- */
const debris = [];
function corps(obj, opts) {
  const c = { obj, p: opts.p.clone(), v: opts.v.clone(), q: opts.q ? opts.q.clone() : new THREE.Quaternion(),
              w: opts.w.clone(), r: opts.r ?? 0.1, inst: opts.inst, echelle: opts.echelle ?? 1 };
  debris.push(c);
  return c;
}
const qd = new THREE.Quaternion();
function majDebris(dt) {
  for (const c of debris) {
    c.v.y -= 9.81 * dt;
    c.p.addScaledVector(c.v, dt);
    const surSocle = Math.abs(c.p.x) < 0.52 && Math.abs(c.p.z) < 0.36;
    const sol = (surSocle ? 0.9 : 0) + c.r;
    if (c.p.y < sol) {
      c.p.y = sol;
      if (c.v.y < -0.8) { c.v.y *= -0.32; if (c.v.y > 1.2) son.tinte(0.6 + rnd() * 0.9); }
      else c.v.y = 0;
      c.v.x *= 0.82; c.v.z *= 0.82; c.w.multiplyScalar(0.8);
    }
    const wn = c.w.length();
    if (wn > 1e-3) { qd.setFromAxisAngle(vA.copy(c.w).divideScalar(wn), wn * dt); c.q.premultiply(qd); }
    if (c.inst != null) { s4.setScalar(c.echelle); mat4.compose(c.p, c.q, s4); majInstance(c.inst, mat4); }
    else { c.obj.position.copy(c.p); c.obj.quaternion.copy(c.q); }
  }
}

/* ---------- post-traitement : bloom léger + bug (« l'écran plante ») ---------- */
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: LOW ? 2 : 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.24, 0.45, 0.92);
composer.addPass(bloom);
const passeBug = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, force: { value: 0 }, temps: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float force; uniform float temps; varying vec2 vUv;
    float h(vec2 c){ return fract(sin(dot(c, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      if (force <= 0.0) { gl_FragColor = texture2D(tDiffuse, uv); return; }
      float pasT = floor(temps * 16.0);
      float bande = floor(uv.y * 22.0);
      if (h(vec2(bande, pasT)) < force * 0.6) uv.x += (h(vec2(bande, pasT + 7.0)) - 0.5) * 0.3 * force;
      if (h(vec2(floor(uv.y * 90.0), pasT)) < force * 0.15) uv.y += 0.04 * force;
      float s = 0.014 * force;
      vec4 c = vec4(texture2D(tDiffuse, uv + vec2(s, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(s, 0.0)).b, 1.0);
      c.rgb = mix(c.rgb, vec3(h(uv * (temps + 1.0))), force * 0.22);
      c.rgb *= 0.9 + 0.1 * sin(uv.y * 900.0);
      if (h(vec2(pasT, 3.0)) < force * 0.07) c.rgb = vec3(0.65, 0.0, 0.27) * (1.0 - c.rgb);
      gl_FragColor = c;
    }`,
});
composer.addPass(passeBug);
composer.addPass(new OutputPass());

function redimensionner() {
  const w = innerWidth, h = innerHeight, portrait = w / h < 1;
  camera.aspect = w / h;
  camera.fov = portrait ? 56 : 38;
  CAM.pos.set(0, portrait ? 2.1 : 1.85, portrait ? 7.4 : 6.2);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(w, h);
  bloom.setSize((w * pixelRatio) / 2, (h * pixelRatio) / 2);
}
addEventListener("resize", redimensionner);

/* ---------- construction ---------- */
salle();
construireBalance();
plaque("messi", -1.25);
plaque("ronaldo", 1.25);
const coupe = coupeDuMonde();
const lumiere = faisceau();
majBalance();
redimensionner();
document.fonts?.ready.then(() => { dessinerPlaque("messi"); dessinerPlaque("ronaldo"); });

/* ---------- séquence ---------- */
const EV = chronologie();
const seq = { t: 0, lance: false, i: 0, compte: { messi: 0, ronaldo: 0 }, pose: { messi: 0, ronaldo: 0 }, coupePosee: false,
              coupe: null, tRupture: null, plante: false, gel: false, bug: 0, secousse: 0, fin: false };

function lancer() {
  seq.lance = true; seq.t = 0;
}
ui.surLancer(lancer);
ui.surPasser(() => { seq.fin = true; seq.gel = true; passeBug.uniforms.force.value = 0; });

function evenement(e) {
  if (e.type === "ballon") {
    const idx = BO.inst.findIndex((b) => b.cote === e.cote && b.etat === "cache");
    if (idx >= 0) { const b = BO.inst[idx]; b.etat = "tombe"; b.y = 2.6; b.vy = 0; }
  } else if (e.type === "coupe") {
    seq.coupe = { t: 0 }; coupe.visible = true; son.coupe();
  } else if (e.type === "rupture") {
    rupture();
  } else if (e.type === "plantage") {
    seq.plante = true; seq.bug = 1; ui.plantage(); ui.cacherPasser();
  } else if (e.type === "message") {
    seq.gel = true; ui.messageErreur();
  } else if (e.type === "question") {
    seq.fin = true; ui.question();
  }
}

function poserBallon(i) {
  const b = BO.inst[i];
  b.etat = "pose";
  seq.pose[b.cote]++;
  plaques[b.cote].ballons = seq.pose[b.cote]; dessinerPlaque(b.cote);
  balance.f.v += (b.cote === "messi" ? 1 : -1) * BALANCE.acoup;
  son.tinte(b.cote === "messi" ? 1 + seq.pose.messi * 0.04 : 0.92 + seq.pose.ronaldo * 0.03);
  if (seq.pose.messi + seq.pose.ronaldo > 8) son.grince(Math.min(1, 0.3 + Math.abs(balance.f.a)));
}

function majBallons(dt) {
  for (let i = 0; i < BO.inst.length; i++) {
    const b = BO.inst[i];
    if (b.etat === "cache" || b.etat === "debris") continue;
    const p = balance.plateaux[b.cote];
    if (b.etat === "tombe") {
      b.vy -= 9.81 * dt; b.y += b.vy * dt;
      if (b.y <= 0) {
        if (b.vy < -2) { b.y = 0; b.vy *= -0.22; if (!b.touche) { b.touche = true; poserBallon(i); } }
        else { b.y = 0; b.vy = 0; if (!b.touche) { b.touche = true; poserBallon(i); } b.etat = "pose"; }
      }
    }
    p4.set(p.position.x + b.place.x, p.position.y + 0.035 + b.place.y + b.y, b.place.z);
    q4.setFromEuler(e4.set(0, b.rot, 0));
    s4.setScalar(BO.echelle);
    mat4.compose(p4, q4, s4);
    majInstance(i, mat4);
  }
  for (const im of BO.meshes) im.instanceMatrix.needsUpdate = true;
}

function majCoupe(dt) {
  if (!seq.coupe || seq.coupe.debris) return;
  const c = seq.coupe; c.t += dt;
  const u = Math.min(1, c.t / 2.0), e = 1 - (1 - u) ** 3;
  const p = balance.plateaux.messi;
  coupe.position.set(p.position.x, p.position.y + 0.32 + (1 - e) * 2.4, 0.02);
  coupe.rotation.y = c.t * 0.9;
  spot.intensity = 260 + 140 * Math.sin(Math.min(1, c.t / 2) * Math.PI);
  lumiere.poussiere.material.uniforms.extra.value = 0.6 * Math.sin(Math.min(1, c.t / 2) * Math.PI);
  if (u >= 1 && !seq.coupePosee) {
    seq.coupePosee = true;
    plaques.messi.coupe = true; dessinerPlaque("messi");
    balance.f.v += 2.4; son.tinte(0.55); son.grince(1);
  }
}

function rupture() {
  if (balance.rompue) return;
  balance.rompue = true;
  seq.tRupture = seq.t; seq.secousse = 1;
  son.casse();
  const a = balance.f.a;
  // le fléau casse au pivot : chaque bras part de son côté
  balance.bras.forEach((bras, k) => {
    const s = k === 0 ? -1 : 1;
    bras.updateMatrixWorld();
    const p = new THREE.Vector3(), q = new THREE.Quaternion();
    bras.getWorldPosition(p); bras.getWorldQuaternion(q);
    scene.attach(bras);
    corps(bras, { p, q, v: new THREE.Vector3(s * 1.2, s < 0 ? -1.5 : 1.6, 0.4), w: new THREE.Vector3(0.6, 0.4, s * 5.5), r: 0.05 });
  });
  for (const m of balance.tete) corps(m, { p: m.position.clone(), v: new THREE.Vector3((rnd() - 0.5) * 2, 2.2, (rnd() - 0.5) * 1.5), w: new THREE.Vector3(rnd() * 6, rnd() * 6, rnd() * 6), r: 0.07 });
  // plateaux et chaînes tombent ; leur contenu s'éparpille
  for (const cote of ["messi", "ronaldo"]) {
    const pl = balance.plateaux[cote], s = cote === "messi" ? -1 : 1;
    corps(pl, { p: pl.position.clone(), v: new THREE.Vector3(s * 0.6, cote === "messi" ? -2.5 : 0.8, 0.5), w: new THREE.Vector3((rnd() - 0.5) * 4, 0, s * 3), r: 0.06 });
    for (const c of balance.chaines[cote]) c.visible = false;
  }
  BO.inst.forEach((b, i) => {
    if (b.etat === "cache") return;
    const pl = balance.plateaux[b.cote], s = b.cote === "messi" ? -1 : 1;
    b.etat = "debris";
    corps(null, { inst: i, echelle: BO.echelle, p: new THREE.Vector3(pl.position.x + b.place.x, pl.position.y + 0.04 + b.place.y, b.place.z),
      q: new THREE.Quaternion().setFromEuler(e4.set(0, b.rot, 0)),
      v: new THREE.Vector3(s * (0.8 + rnd() * 2.2), 1 + rnd() * 2.5, 0.6 + rnd() * 1.8), w: new THREE.Vector3(rnd() * 8 - 4, rnd() * 4, rnd() * 8 - 4), r: 0.06 });
  });
  if (coupe.visible) {
    seq.coupe.debris = true;
    corps(coupe, { p: coupe.position.clone(), v: new THREE.Vector3(-1.4, 2.6, 1.2), w: new THREE.Vector3(3, 1, 5), r: 0.09 });
  }
  // éclats dorés au pivot
  eclats();
}

let gerbe = null;
function eclats() {
  const n = 160, pos = new Float32Array(n * 3), vit = [];
  for (let i = 0; i < n; i++) { pos.set([0, B.pivot, 0], i * 3); vit.push(new THREE.Vector3((rnd() - 0.5) * 6, rnd() * 5, (rnd() - 0.5) * 6)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const m = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffd27a, size: 0.035, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(m);
  gerbe = { m, vit, t: 0 };
}
function majGerbe(dt) {
  if (!gerbe) return;
  gerbe.t += dt;
  const pos = gerbe.m.geometry.attributes.position;
  for (let i = 0; i < gerbe.vit.length; i++) {
    const v = gerbe.vit[i]; v.y -= 9.81 * dt;
    pos.setXYZ(i, pos.getX(i) + v.x * dt, Math.max(0.01, pos.getY(i) + v.y * dt), pos.getZ(i) + v.z * dt);
  }
  pos.needsUpdate = true;
  gerbe.m.material.opacity = Math.max(0, 1 - gerbe.t / 1.6);
}

/* ---------- chargement du Ballon d'Or ---------- */
new GLTFLoader().load("/assets/3d/ballon-dor.glb", (gltf) => {
  ballonsDor(gltf);
  ui.pretA3D();
}, undefined, (err) => { console.warn("Ballon d'Or non chargé :", err); window.__cmpSecours?.(); });

/* ---------- boucle ---------- */
const fpsEl = document.createElement("p");
if (params.has("fps")) { fpsEl.className = "cmp-pill"; fpsEl.style.cssText = "position:fixed;left:18px;top:56px;z-index:30;margin:0"; document.body.append(fpsEl); }
let dernier = performance.now(), images = 0, cumul = 0, sonde = 0, nSonde = 0, regle = false;

function image(now) {
  requestAnimationFrame(image);
  const dtR = Math.min(0.05, (now - dernier) / 1000);
  dernier = now;
  const temps = now / 1000;
  const dt = dtR * VITESSE;

  // la chronologie avance toujours ; l'image se fige après le message (« l'écran a planté »)
  if (seq.lance && !seq.fin) {
    seq.t += dt;
    while (seq.i < EV.length && EV[seq.i].t <= seq.t && !seq.fin) evenement(EV[seq.i++]);
  }
  if (seq.lance && !seq.gel) {
    if (!balance.rompue) {
      const cible = inclinaison(seq.pose.messi, seq.pose.ronaldo, seq.coupePosee);
      ressort(balance.f, cible, dt);
      // au-delà de l'angle de rupture : la casse n'attend pas l'horloge
      if (balance.f.a > BALANCE.rupture && seq.coupePosee) {
        const iR = EV.findIndex((e) => e.type === "rupture");
        if (iR >= seq.i) { seq.t = Math.max(seq.t, EV[iR].t); }
      }
      majBalance();
    }
    majBallons(dt);
    majCoupe(dt);
    majDebris(dt);
    majGerbe(dt);
  } else if (!seq.lance) {
    majBallons(0);
  }

  // caméra : lente dérive, s'approche pendant la séquence ; secousse à la casse
  const prog = seq.lance ? Math.min(1, seq.t / 14) : 0;
  const dz = reduce ? 0 : Math.sin(temps * 0.21) * 0.08;
  camera.position.set(CAM.pos.x + (reduce ? 0 : Math.sin(temps * 0.13) * 0.25), CAM.pos.y + dz, CAM.pos.z - prog * 0.8);
  camera.lookAt(CAM.cible);
  if (seq.secousse > 0 && !reduce) {
    seq.secousse = Math.max(0, seq.secousse - dtR * 2.2);
    camera.position.x += (Math.random() - 0.5) * 0.06 * seq.secousse;
    camera.position.y += (Math.random() - 0.5) * 0.06 * seq.secousse;
  }
  lumiere.poussiere.material.uniforms.temps.value = temps;

  // bug : fort au plantage, puis par à-coups ; image figée après le message
  if (seq.plante && !seq.fin) {
    seq.bug = Math.max(seq.gel ? 0.08 : 0.35, seq.bug - dtR * 0.6);
    const sursaut = Math.random() < 0.04 ? 0.6 : 0;
    passeBug.uniforms.force.value = reduce ? Math.min(0.25, seq.bug) : Math.min(1, seq.bug + sursaut);
  } else if (seq.fin) passeBug.uniforms.force.value = 0;
  passeBug.uniforms.temps.value = temps;

  composer.render(dtR);
  window.__cmpPret = true;

  if (!regle && nSonde < 90) { sonde += dtR; nSonde++; }
  if (!regle && nSonde === 90) {
    regle = true;
    if (sonde / 90 > 1 / 45 && pixelRatio > 1) { pixelRatio = 1; renderer.setPixelRatio(1); redimensionner(); }
  }
  images++; cumul += dtR;
  if (cumul > 0.5) { if (fpsEl.isConnected) fpsEl.textContent = `${Math.round(images / cumul)} i/s · ×${pixelRatio}${LOW ? " · tactile" : ""}`; images = 0; cumul = 0; }
}
requestAnimationFrame(image);

if (params.has("debug")) window.__cmp = { seq, balance, BO, EV, ui, plaques, debris, passeBug };
