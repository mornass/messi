// Tests du scénario de la balance — lancer : node --test "tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { chronologie, etatA, inclinaison, ressort, places, TROPHEES, BALANCE } from "../../js/comparaison/scenario.js";

test("8 Ballons d'Or côté Messi, 5 côté Ronaldo, un par un, dans l'ordre du temps", () => {
  const ev = chronologie(), ballons = ev.filter((e) => e.type === "ballon");
  assert.equal(ballons.filter((e) => e.cote === "messi").length, TROPHEES.messi);
  assert.equal(ballons.filter((e) => e.cote === "ronaldo").length, TROPHEES.ronaldo);
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].t > ev[i - 1].t, "un événement à la fois");
  // en alternance tant que Ronaldo en a, puis les 3 derniers de Messi seuls
  assert.deepEqual(ballons.slice(0, 10).map((e) => e.cote), Array.from({ length: 10 }, (_, i) => (i % 2 ? "ronaldo" : "messi")));
  assert.deepEqual(ballons.slice(10).map((e) => e.cote), ["messi", "messi", "messi"]);
});

test("la Coupe du monde arrive après tous les Ballons d'Or, côté Messi seulement, puis la balance casse", () => {
  const ev = chronologie(), types = ev.map((e) => e.type);
  const iCoupe = types.indexOf("coupe");
  assert.equal(types.filter((t) => t === "coupe").length, 1);
  assert.equal(ev[iCoupe].cote, "messi");
  assert.ok(types.lastIndexOf("ballon") < iCoupe);
  assert.deepEqual(types.slice(iCoupe), ["coupe", "rupture", "plantage", "message", "question"]);
});

test("la balance penche de plus en plus côté Messi, et la coupe la fait dépasser l'angle de rupture", () => {
  const ev = chronologie();
  let avant = -Infinity;
  for (const e of ev.filter((x) => x.type === "ballon" && x.cote === "messi" && x.n > TROPHEES.ronaldo)) {
    const a = etatA(e.t, ev).cible;
    assert.ok(a > avant, "penche davantage à chaque Ballon d'Or en plus");
    avant = a;
  }
  assert.ok(inclinaison(8, 5) < BALANCE.rupture, "les Ballons d'Or seuls ne la cassent pas");
  assert.ok(inclinaison(8, 5, true) > BALANCE.rupture, "la Coupe du monde la casse");
  assert.equal(inclinaison(3, 3), 0, "à égalité, elle est droite");
  assert.ok(inclinaison(100, 0) <= BALANCE.butee);
});

test("le ressort du fléau converge vers l'angle visé, sans s'emballer", () => {
  const f = { a: 0, v: 0 };
  let max = 0;
  for (let i = 0; i < 600; i++) { ressort(f, 0.3, 1 / 120); max = Math.max(max, f.a); }
  assert.ok(Math.abs(f.a - 0.3) < 0.005);
  assert.ok(max < 0.3 * 1.5, "dépassement limité");
});

test("les trophées tiennent dans le plateau", () => {
  for (const n of [5, 8]) {
    const p = places(n);
    assert.equal(p.length, n);
    for (const q of p) assert.ok(Math.hypot(q.x, q.z) < 0.42 - 0.08, "dans le rayon du plateau");
  }
});
