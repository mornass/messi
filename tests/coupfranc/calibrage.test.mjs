// Tests du mur, du gardien et du calibrage (Monte-Carlo) — lancer : node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { viser, BALLON } from "../../js/coupfranc/physique.js";
import { creerMur, hauteurSaut, capsulesMur, MUR } from "../../js/coupfranc/mur.js";
import { creerGardien, frappe, majGardien, pose } from "../../js/coupfranc/gardien.js";
import { jouerTir } from "../../js/coupfranc/tir.js";

const BALLE = { x: 3.4, y: BALLON.r, z: 28.6 };

function generateur(seed) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return { rnd, u: (a, b) => a + rnd() * (b - a), signe: () => (rnd() < 0.5 ? -1 : 1) };
}

test("le mur : 4 joueurs à 9,15 m du ballon, épaule contre épaule, tournés vers le ballon", () => {
  const m = creerMur(BALLE);
  assert.equal(m.joueurs.length, 4);
  const cx = m.joueurs.reduce((a, j) => a + j.x, 0) / 4, cz = m.joueurs.reduce((a, j) => a + j.z, 0) / 4;
  assert.ok(Math.abs(Math.hypot(cx - BALLE.x, cz - BALLE.z) - 9.15) < 1e-9);
  for (let i = 1; i < 4; i++) assert.ok(Math.abs(Math.hypot(m.joueurs[i].x - m.joueurs[i - 1].x, m.joueurs[i].z - m.joueurs[i - 1].z) - MUR.ecart) < 1e-9);
});

test("le mur saute au moment de la frappe, puis retombe", () => {
  const m = creerMur(BALLE);
  assert.equal(hauteurSaut(m, 0.3), 0, "pas de saut avant la frappe");
  m.tFrappe = 0;
  assert.equal(hauteurSaut(m, 0.05), 0, "petit temps de réaction");
  const sommet = hauteurSaut(m, MUR.delai + MUR.duree / 2);
  assert.ok(Math.abs(sommet - MUR.saut) < 1e-9);
  assert.equal(hauteurSaut(m, 2), 0);
  assert.ok(capsulesMur(m, MUR.delai + MUR.duree / 2)[0].b.y > capsulesMur(m, 0)[0].b.y);
});

test("un tir à ras de terre dans le mur est contré", () => {
  const m = creerMur(BALLE), j = m.joueurs[1];
  const d = Math.hypot(j.x - BALLE.x, j.z - BALLE.z);
  const v = { x: ((j.x - BALLE.x) / d) * 25, y: 0, z: ((j.z - BALLE.z) / d) * 25 };
  assert.equal(jouerTir(BALLE, v, { x: 0, y: 0, z: 0 }, m, null), "mur");
});

test("le gardien ne bouge pas avant son temps de réaction, puis plonge du bon côté", () => {
  const g = creerGardien({ rnd: () => 0.5 });
  const a = viser(BALLE, { x: -3, y: 1 }, 26, 0);
  frappe(g, 0);
  const balle = { p: { ...BALLE }, v: a.v, w: a.w };
  majGardien(g, g.reaction - 0.01, balle);
  assert.equal(g.phase, "attente");
  majGardien(g, g.reaction + 0.01, balle);
  assert.equal(g.phase, "plonge");
  const p = pose(g, g.reaction + 1);
  assert.ok(p.H.x < g.x && p.dir.x < 0, "il plonge vers sa droite (x négatif)");
});

test("le gardien arrête un tir moyen, au centre", () => {
  const a = viser(BALLE, { x: -0.3, y: 1.2 }, 24, 0);
  assert.equal(jouerTir(BALLE, a.v, a.w, creerMur(BALLE), creerGardien({ rnd: () => 0.5 })), "arret");
});

/** Monte-Carlo : proportion de buts parmi les tirs qui rentreraient sans gardien. */
function tauxDeButs(tirage, N, seed) {
  const G = generateur(seed);
  let cadres = 0, buts = 0;
  for (let i = 0; i < N; i++) {
    const { cx, cy, vit, spin } = tirage(G);
    const a = viser(BALLE, { x: cx, y: cy }, vit, spin);
    if (jouerTir(BALLE, a.v, a.w, creerMur(BALLE), null) !== "but") continue;   // pas « bien placé »
    cadres++;
    if (jouerTir(BALLE, a.v, a.w, creerMur(BALLE), creerGardien({ rnd: G.rnd })) === "but") buts++;
  }
  return { taux: buts / cadres, cadres };
}

test("calibrage : environ un tir bien placé sur trois rentre", () => {
  const { taux, cadres } = tauxDeButs((G) => ({ cx: G.signe() * G.u(2.3, 3.4), cy: G.u(0.3, 2.3), vit: G.u(23, 31), spin: G.u(-70, 70) }), 220, 7);
  assert.ok(cadres > 100);
  assert.ok(taux > 0.25 && taux < 0.45, `taux ${(taux * 100).toFixed(0)} %`);
});

test("calibrage : les tirs moyens sont presque tous arrêtés", () => {
  const { taux } = tauxDeButs((G) => ({ cx: G.u(-1.8, 1.8), cy: G.u(0.4, 1.9), vit: G.u(20, 28), spin: G.u(-25, 25) }), 220, 7);
  assert.ok(taux < 0.12, `taux ${(taux * 100).toFixed(0)} %`);
});

test("calibrage : les tirs bien enroulés en lucarne passent le plus souvent", () => {
  const { taux } = tauxDeButs((G) => ({ cx: G.signe() * G.u(2.8, 3.4), cy: G.u(1.9, 2.3), vit: G.u(25, 31), spin: G.signe() * G.u(50, 70) }), 220, 7);
  assert.ok(taux > 0.6, `taux ${(taux * 100).toFixed(0)} %`);
});

test("le gardien est étendu quand le ballon arrive, puis retombe au sol", () => {
  const g = creerGardien({ rnd: () => 0.5 });
  const a = viser(BALLE, { x: -3, y: 1.4 }, 26, 0);
  frappe(g, 0);
  majGardien(g, g.reaction + 0.001, { p: { ...BALLE }, v: a.v, w: a.w });
  const arrivee = g.tPlonge + g.cfg.dureePlongeon;
  assert.ok(g.tPlonge > g.reaction, "il attend avant de partir");
  assert.equal(pose(g, g.tPlonge - 0.05).k, 0, "pas encore parti");
  assert.ok(pose(g, arrivee).k > 0.99, "étendu à l'arrivée du ballon");
  const sol = pose(g, arrivee + 1);
  assert.ok(sol.H.y < 0.35 && Math.abs(sol.roulis) > 1.4, "allongé au sol");
});
