// Tests de la lecture du geste — lancer : node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { lireGeste, lancer, GESTE } from "../../js/coupfranc/geste.js";
import { franchissement } from "../../js/coupfranc/physique.js";

const CTX = { balle: { x: 600, y: 700 }, rayonDepart: 70, hauteur: 800 };

/** Geste de (x0, y0) à (x1, y1) en `ms`, bombé de `bombe` px vers la droite (signé), n points. */
function geste(x0, y0, x1, y1, ms, bombe = 0, n = 16) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), rx = -dy / l, ry = dx / l;
  return Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1), b = bombe * 4 * u * (1 - u);
    return { x: x0 + dx * u + rx * b, y: y0 + dy * u + ry * b, t: ms * u };
  });
}

test("un geste trop court ne déclenche rien", () => {
  assert.deepEqual(lireGeste(geste(600, 700, 605, 670, 80), CTX), { ok: false, raison: "court" });
  assert.equal(lireGeste([{ x: 600, y: 700, t: 0 }], CTX).ok, false);
});

test("un geste vers le bas, ou presque à plat, ne déclenche rien", () => {
  assert.equal(lireGeste(geste(600, 700, 610, 900, 120), CTX).raison, "bas");
  assert.equal(lireGeste(geste(600, 700, 900, 680, 120), CTX).raison, "bas");
});

test("le geste doit partir du ballon", () => {
  assert.equal(lireGeste(geste(300, 700, 300, 300, 150), CTX).raison, "depart");
});

test("geste droit vers le haut : tir axial, sans effet", () => {
  const g = lireGeste(geste(600, 700, 600, 350, 160), CTX);
  assert.ok(g.ok);
  assert.ok(Math.abs(g.angle) < 1e-9);
  assert.equal(g.effet, 0);
  assert.ok(g.vitesse >= GESTE.balleMin && g.vitesse <= GESTE.balleMax);
});

test("la vitesse du geste donne la puissance (bornée)", () => {
  const lent = lireGeste(geste(600, 700, 600, 350, 600), CTX);
  const vif = lireGeste(geste(600, 700, 600, 350, 150), CTX);
  const eclair = lireGeste(geste(600, 700, 600, 350, 20), CTX);
  assert.ok(vif.puissance > lent.puissance);
  assert.ok(vif.vitesse > lent.vitesse);
  assert.equal(eclair.puissance, 1);
  assert.equal(eclair.vitesse, GESTE.balleMax);
});

test("la direction donne l'angle : à droite > 0, à gauche < 0, symétrique", () => {
  const d = lireGeste(geste(600, 700, 750, 380, 160), CTX);
  const g = lireGeste(geste(600, 700, 450, 380, 160), CTX);
  assert.ok(d.angle > 0 && g.angle < 0);
  assert.ok(Math.abs(d.angle + g.angle) < 1e-9);
  assert.ok(Math.abs(d.angle) <= GESTE.angleMax);
});

test("un geste plus long vise plus haut", () => {
  const court = lireGeste(geste(600, 700, 600, 560, 120), CTX);
  const long = lireGeste(geste(600, 700, 600, 300, 200), CTX);
  assert.ok(long.elevation > court.elevation);
});

test("la courbe donne l'effet : bombé à droite → effet > 0, à gauche → < 0, petit écart → nul", () => {
  const droite = lireGeste(geste(600, 700, 600, 350, 160, 60), CTX);
  const gauche = lireGeste(geste(600, 700, 600, 350, 160, -60), CTX);
  const tremble = lireGeste(geste(600, 700, 600, 350, 160, 5), CTX);
  assert.ok(droite.effet > 0.5 && gauche.effet < -0.5);
  assert.equal(tremble.effet, 0);
});

test("un geste bombé vers la droite fait tourner le ballon vers la droite", () => {
  const balle = { x: 3.4, y: 0.11, z: 28.6 };
  const tir = (b) => { const L = lancer(lireGeste(geste(600, 700, 600, 380, 170, b), CTX), balle); return franchissement(balle, L.v, L.w); };
  const neutre = tir(0), droite = tir(60), gauche = tir(-60);
  assert.ok(droite.x > neutre.x + 1, `droite ${droite.x.toFixed(2)} vs ${neutre.x.toFixed(2)}`);
  assert.ok(gauche.x < neutre.x - 1, `gauche ${gauche.x.toFixed(2)} vs ${neutre.x.toFixed(2)}`);
});

test("lancer : un geste vers la droite part à droite de l'axe ballon → cage", () => {
  const balle = { x: 3.4, y: 0.11, z: 28.6 };
  const axe = lancer({ vitesse: 25, angle: 0, elevation: 0.3, effet: 0 }, balle).v;
  const droite = lancer({ vitesse: 25, angle: 0.2, elevation: 0.3, effet: 0 }, balle).v;
  assert.ok(axe.z < 0, "vers la cage");
  assert.ok(droite.x > axe.x);
  assert.ok(Math.abs(Math.hypot(droite.x, droite.y, droite.z) - 25) < 1e-9);
});
