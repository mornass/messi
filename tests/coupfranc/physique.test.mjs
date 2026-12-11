// Tests de la physique du ballon — lancer : node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  etat, avancer, simuler, acceleration, chocCapsule, franchissement, viser,
  G, K_TRAINEE, K_MAGNUS, TAU_SPIN, BALLON, CAGE,
} from "../../js/coupfranc/physique.js";

const VIDE = { trainee: 0, magnus: 0, sansCage: true };
const BALLE = { x: 3.4, y: BALLON.r, z: 28.6 };

test("sans air, la portée suit la formule balistique v²·sin(2θ)/g", () => {
  const v = 20, th = Math.PI / 4;
  const e = etat({ x: 0, y: BALLON.r, z: 0 }, { x: 0, y: v * Math.sin(th), z: -v * Math.cos(th) });
  while (!(e.t > 0.1 && e.p.y <= BALLON.r + 1e-9)) avancer(e, 1 / 240, VIDE);
  const portee = -e.p.z, attendu = (v * v * Math.sin(2 * th)) / G;
  assert.ok(Math.abs(portee - attendu) < 0.15, `portée ${portee.toFixed(2)} ≠ ${attendu.toFixed(2)}`);
});

test("la traînée raccourcit la portée et vaut ½ρCdA|v|v/m", () => {
  const v0 = { x: 0, y: 12, z: -20 };
  const air = etat({ x: 0, y: BALLON.r, z: 0 }, v0), vide = etat({ x: 0, y: BALLON.r, z: 0 }, v0);
  avancer(air, 1.2, { sansCage: true }); avancer(vide, 1.2, VIDE);
  assert.ok(-air.p.z < -vide.p.z - 2, "le ballon freiné va moins loin");
  const a = acceleration({ x: 0, y: 0, z: -28 }, { x: 0, y: 0, z: 0 });
  assert.ok(Math.abs(a.z - K_TRAINEE * 28 * 28) < 1e-9, "opposée à la vitesse");
  assert.ok(a.z > 8 && a.z < 13, "≈ 10 m/s² de freinage à 28 m/s");
});

test("effet Magnus : spinY < 0 enroule vers la droite (+x), > 0 vers la gauche, nul = tout droit", () => {
  const v = { x: 0, y: 7, z: -26 };
  const fin = (wy) => { const e = etat(BALLE, v, { x: 0, y: wy, z: 0 }); avancer(e, 1, { sansCage: true }); return e.p.x - BALLE.x; };
  assert.ok(Math.abs(fin(0)) < 1e-9);
  assert.ok(fin(-60) > 1.5, `droite : ${fin(-60).toFixed(2)} m`);
  assert.ok(fin(60) < -1.5, `gauche : ${fin(60).toFixed(2)} m`);
  assert.ok(Math.abs(fin(-60) + fin(60)) < 1e-6, "symétrique");
  const a = acceleration(v, { x: 0, y: -60, z: 0 }, { trainee: 0, gravite: 0 });
  assert.ok(Math.abs(a.x - K_MAGNUS * 60 * 26) < 1e-9, "k_m · (ω × v)");
});

test("un coup franc enroulé dévie de 2 à 4 m sur 29 m", () => {
  const sans = franchissement(BALLE, { x: -3, y: 7.5, z: -26 }, { x: 0, y: 0, z: 0 });
  const avec = franchissement(BALLE, { x: -3, y: 7.5, z: -26 }, { x: 0, y: -60, z: 0 });
  const d = avec.x - sans.x;
  assert.ok(d > 2 && d < 4, `déviation ${d.toFixed(2)} m`);
  assert.ok(sans.t > 1 && sans.t < 1.8, `durée de vol ${sans.t.toFixed(2)} s`);
});

test("le spin s'amortit avec le temps caractéristique", () => {
  const e = etat(BALLE, { x: 0, y: 30, z: 0 }, { x: 0, y: 50, z: 0 });
  avancer(e, TAU_SPIN, VIDE);
  assert.ok(Math.abs(e.w.y - 50 / Math.E) < 0.05);
});

test("rebond au sol : il remonte moins haut, puis roule et s'arrête", () => {
  const e = etat({ x: 0, y: 2, z: 10 }, { x: 0, y: 0, z: 0 });
  let haut = 0, apres = false;
  for (let i = 0; i < 2400; i++) {
    avancer(e, 1 / 240, VIDE);
    if (e.rebonds >= 1) { apres = true; haut = Math.max(haut, e.p.y); }
  }
  assert.ok(apres && haut < 1 && haut > 0.3, `hauteur après rebond ${haut.toFixed(2)}`);
  const r = etat({ x: 0, y: BALLON.r, z: 20 }, { x: 0, y: 0, z: -3 });
  simuler(r, 10, VIDE);
  assert.ok(r.auRepos, "le ballon qui roule finit par s'arrêter");
});

test("issues : but dans le cadre, à côté, au-dessus", () => {
  const tir = (x, y) => { const a = viser(BALLE, { x, y }, 27, 0); return simuler(etat(BALLE, a.v, a.w)).issue; };
  assert.equal(tir(0, 1.2), "but");
  assert.equal(tir(-1.5, 0.5), "but");
  assert.equal(tir(-5.5, 1), "cote");
  assert.equal(tir(0, 3.4), "dessus");
});

test("le poteau renvoie le ballon", () => {
  const x = CAGE.demiLargeur + CAGE.poteau;
  const e = etat({ x, y: 1, z: 3 }, { x: 0, y: 0, z: -20 });
  simuler(e, 2, { gravite: 0, trainee: 0 });
  assert.equal(e.issue === "poteau" || e.issue === "court" || e.issue === "cote", true);
  assert.ok(e.touche === undefined);
  const f = etat({ x, y: 1, z: 3 }, { x: 0, y: 0, z: -20 });
  for (let i = 0; i < 400 && !f.issue; i++) avancer(f, 1 / 240, { gravite: 0, trainee: 0 });
  assert.equal(f.issue, "poteau");
  assert.ok(f.v.z > 0, "le ballon repart vers le terrain");
});

test("choc sur une capsule : le ballon est repoussé hors de l'obstacle et ralenti", () => {
  const e = etat({ x: 0, y: 1, z: 0.3 }, { x: 0, y: 0, z: -20 });
  const touche = chocCapsule(e, { x: 0, y: 0, z: 0 }, { x: 0, y: 2, z: 0 }, 0.24, 0.4);
  assert.ok(touche);
  assert.ok(e.p.z >= 0.24 + BALLON.r - 1e-9, "sorti de la capsule");
  assert.ok(e.v.z > 0 && e.v.z <= 8.0001, "renvoyé avec restitution 0,4");
});

test("visée : le solveur atteint la cible demandée, avec ou sans effet", () => {
  for (const [x, y, s] of [[0, 1.2, 0], [-3, 2.2, -50], [3, 2.1, 50], [-2.5, 0.8, 30]]) {
    const a = viser(BALLE, { x, y }, 27, s);
    const f = franchissement(BALLE, a.v, a.w);
    assert.ok(Math.hypot(f.x - x, f.y - y) < 0.05, `(${x}, ${y}) → (${f.x.toFixed(2)}, ${f.y.toFixed(2)})`);
  }
});
