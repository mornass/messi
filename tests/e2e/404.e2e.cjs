/* =========================================================
   Test de bout en bout de la page 404 (Playwright + Chromium).

   Prérequis : un serveur sur la racine du site, par ex.
     python3 -m http.server 8404
   puis :
     node tests/e2e/404.e2e.cjs [http://localhost:8404]

   Si cdn.jsdelivr.net n'est pas joignable, THREE_LOCAL=<dossier du paquet
   npm three@0.170.0> sert Three.js depuis le disque.

   Vérifie : écran d'intro (textes, bouton Jouer, aucun lien vers le site),
   geste ignoré avant « Jouer », sons démarrés, messages de tir raté et
   remise du ballon (essais illimités), but (ralenti, filet, foule, « BUT ! »,
   bouton « Retour à l'accueil »), et le lien de secours sans 3D.
   ========================================================= */
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), assert = require("assert/strict");

const BASE = process.argv[2] || "http://localhost:8404";
const LOCAL = process.env.THREE_LOCAL;
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

// tirs dont l'issue est connue contre un gardien sans hasard (rnd = 0,5)
const TIRS = {
  but: { vitesse: 22, angle: -0.27, elevation: 0.18, effet: 1, puissance: 0.4 },
  arret: { vitesse: 22, angle: -0.24, elevation: 0.18, effet: 1, puissance: 0.4 },
  mur: { vitesse: 22, angle: -0.06, elevation: 0.12, effet: 0.6, puissance: 0.4 },
  poteau: { vitesse: 26, angle: -0.27, elevation: 0.12, effet: 1, puissance: 0.6 },
  cote: { vitesse: 22, angle: -0.3, elevation: 0.12, effet: -1, puissance: 0.4 },
};

async function page(browser, opts = {}) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 1024 } });
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(e.message));
  if (LOCAL) {
    await p.route(/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\/(.*)$/, (r) => r.fulfill({
      body: fs.readFileSync(path.join(LOCAL, r.request().url().split("three@0.170.0/")[1])), contentType: "application/javascript" }));
  }
  if (opts.sansCdn) await p.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
  await p.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await p.goto(`${BASE}/404.html?debug`);
  return { p, erreurs };
}

const visibles = (p) => p.$$eval('a[href="/"]', (as) => as.filter((a) => {
  const r = a.getBoundingClientRect(), s = getComputedStyle(a), e = a.closest(".cf-ecran, .cf-secours");
  const cache = e && (getComputedStyle(e).visibility === "hidden" || getComputedStyle(e).display === "none" || getComputedStyle(e).opacity === "0");
  return r.width > 0 && s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0" && !cache;
}).length);

async function tirer(p, nom) {
  await p.waitForFunction(() => window.__cf.jeu.etat === "pret", null, { timeout: 60000 });
  await p.evaluate((g) => window.__cf.tirer(g, { rnd: 0.5 }), TIRS[nom]);
}

(async () => {
  const resultats = [];
  const ok = (nom) => { resultats.push(nom); console.log("ok -", nom); };
  const browser = await chromium.launch({ args: GL });

  // ---------- partie complète ----------
  const { p, erreurs } = await page(browser);
  await p.waitForSelector("[data-cf-intro].is-on");
  assert.equal((await p.textContent(".cf-kicker")).trim(), "Camp Nou · 01.05.2019 · Ligue des champions");
  assert.equal((await p.textContent("#cf-title")).replace(/\s+/g, " ").trim(), "404 — Tu t'es perdu.");
  assert.equal((await p.textContent(".cf-lead")).trim(), "Mets-le au fond pour revenir à l'accueil.");
  assert.equal(await p.$(".cf-skip"), null);
  assert.equal(await visibles(p), 0, "aucun lien vers le site avant le but");
  ok("intro : textes, pas de bouton « Passer », aucun lien vers le site");

  await p.waitForFunction(() => !document.querySelector("[data-cf-jouer]").disabled, null, { timeout: 90000 });
  // un geste avant « Jouer » ne tire pas
  const b = await p.evaluate(() => window.__cf.ecranBallon());
  await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x, b.y - 300, { steps: 4 }); await p.mouse.up();
  assert.equal(await p.evaluate(() => window.__cf.jeu.etat), "intro");
  ok("geste ignoré tant qu'on n'a pas cliqué sur Jouer");

  await p.click("[data-cf-jouer]");
  await p.waitForFunction(() => !document.querySelector("[data-cf-intro]").classList.contains("is-on"));
  assert.equal(await p.evaluate(() => window.__cf.jeu.etat), "pret");
  assert.ok(await p.evaluate(() => window.__cf.son.pret), "contexte audio créé au clic");
  ok("Jouer : intro masquée, sons démarrés (foule, sifflet)");

  // ---------- ratés : message court, ballon remis tout seul ----------
  const attendus = { mur: "Dans le mur.", arret: "Arrêté.", poteau: "Poteau !", cote: "À côté." };
  for (const [nom, texte] of Object.entries(attendus)) {
    await tirer(p, nom);
    await p.waitForFunction((t) => document.querySelector("[data-cf-msg]").textContent === t
      && document.querySelector("[data-cf-msg]").classList.contains("is-on"), texte, { timeout: 120000 });
    await p.waitForFunction(() => window.__cf.jeu.etat === "pret", null, { timeout: 60000 });
    const pos = await p.evaluate(() => window.__cf.jeu.tir);
    assert.equal(pos, null, "ballon remis au point de coup franc");
    assert.equal(await visibles(p), 0);
    ok(`raté (${nom}) : « ${texte} », ballon remis, on peut retirer`);
  }

  // ---------- but ----------
  await tirer(p, "but");
  await p.waitForFunction(() => window.__cf.jeu.etat === "but", null, { timeout: 120000 });
  const lent = await p.evaluate(async () => {
    const t0 = window.__cf.jeu.tTir; await new Promise((r) => setTimeout(r, 400)); return window.__cf.jeu.tTir - t0;
  });
  assert.ok(lent < 0.4 * 0.6, `ralenti (${lent.toFixed(3)} s de jeu en 0,4 s)`);
  ok("but : ralenti");
  await p.waitForFunction(() => window.__cf.filet.t != null && Math.abs(window.__cf.filet.A) > 0.05, null, { timeout: 120000 });
  ok("but : le filet bouge");
  assert.ok(await p.evaluate(() => window.__cf.anim.liesse > 0.5));
  ok("but : la foule explose (rangées qui sautent, flashs)");
  await p.waitForSelector("[data-cf-but].is-on");
  assert.match(await p.textContent(".cf-but-titre"), /But/i);
  await p.waitForSelector("[data-cf-but].is-bouton", { timeout: 30000 });
  assert.equal(await visibles(p), 1, "un seul lien vers le site : le bouton après le but");
  assert.equal(await p.getAttribute("[data-cf-retour]", "href"), "/");
  ok("but : « BUT ! » puis bouton « Retour à l'accueil »");
  await p.screenshot({ path: process.env.CAPTURE || "/dev/null" }).catch(() => {});
  assert.deepEqual(erreurs, [], erreurs.join("\n"));
  ok("aucune erreur JavaScript");
  await p.close();

  // ---------- secours : CDN injoignable ----------
  const s1 = await page(browser, { sansCdn: true });
  await s1.p.waitForSelector(".cf-secours", { state: "visible", timeout: 30000 });
  assert.equal(await visibles(s1.p), 1);
  ok("secours si Three.js ne se charge pas : lien simple vers l'accueil");
  await s1.p.close();
  await browser.close();

  // ---------- secours : pas de WebGL ----------
  const b2 = await chromium.launch({ args: ["--disable-webgl", "--disable-3d-apis", "--disable-gpu"] });
  const s2 = await page(b2);
  await s2.p.waitForSelector(".cf-secours", { state: "visible", timeout: 30000 });
  assert.equal(await visibles(s2.p), 1);
  ok("secours sans WebGL : lien simple vers l'accueil");
  await b2.close();

  console.log(`\n${resultats.length} vérifications réussies`);
})().catch((e) => { console.error("ÉCHEC :", e.message); process.exit(1); });
