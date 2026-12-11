/* =========================================================
   Test de bout en bout de la page 404 « comparaison » (Playwright + Chromium).

   Prérequis : un serveur sur la racine du site, par ex.
     python3 -m http.server 8404
   puis :
     node tests/e2e/404.e2e.cjs [http://localhost:8404]
   Si cdn.jsdelivr.net n'est pas joignable : THREE_LOCAL=<dossier du paquet npm three@0.170.0>.
   ========================================================= */
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), assert = require("assert/strict");

const BASE = process.argv[2] || "http://localhost:8404";
const LOCAL = process.env.THREE_LOCAL;
const GL = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

async function ouvrir(browser, { sansCdn = false, requete = "?debug&vitesse=3" } = {}) {
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const erreurs = [];
  p.on("pageerror", (e) => erreurs.push(e.message));
  if (LOCAL && !sansCdn) await p.route(/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\/(.*)$/, (r) => r.fulfill({
    body: fs.readFileSync(path.join(LOCAL, r.request().url().split("three@0.170.0/")[1])), contentType: "application/javascript" }));
  if (sansCdn) await p.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
  await p.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  await p.goto(`${BASE}/404.html${requete}`);
  return { p, erreurs };
}

(async () => {
  const ok = [];
  const bien = (n) => { ok.push(n); console.log("ok -", n); };
  const browser = await chromium.launch({ args: GL });

  // ---------- animation complète ----------
  const { p, erreurs } = await ouvrir(browser);
  await p.waitForFunction(() => !document.querySelector("[data-cmp-lancer]").disabled, null, { timeout: 120000 });
  assert.match(await p.textContent("#cmp-titre"), /On a trouvé une erreur/);
  bien("intro : salle chargée, bouton « Lancer la comparaison »");
  await p.click("[data-cmp-lancer]");

  const ev = await p.evaluate(() => window.__cmp.EV.map((e) => e.type));
  await p.waitForFunction(() => window.__cmp.seq.coupePosee, null, { timeout: 300000 });
  const pose = await p.evaluate(() => ({ ...window.__cmp.seq.pose, plaqueM: window.__cmp.plaques.messi.ballons, plaqueR: window.__cmp.plaques.ronaldo.ballons }));
  assert.deepEqual(pose, { messi: 8, ronaldo: 5, plaqueM: 8, plaqueR: 5 });
  assert.ok(ev.indexOf("coupe") > ev.lastIndexOf("ballon"));
  bien("8 Ballons d'Or côté Messi, 5 côté Ronaldo, puis la Coupe du monde côté Messi");
  const a = await p.evaluate(() => window.__cmp.balance.f.a);
  assert.ok(a > 0.3, `la balance penche côté Messi (${a.toFixed(2)} rad)`);

  await p.waitForFunction(() => window.__cmp.balance.rompue, null, { timeout: 120000 });
  await p.waitForFunction(() => window.__cmp.debris.length > 10, null, { timeout: 30000 });
  bien("la balance se brise (fléau, plateaux et trophées en débris)");

  await p.waitForFunction(() => window.__cmp.seq.plante && window.__cmp.passeBug.uniforms.force.value > 0, null, { timeout: 120000 });
  bien("l'écran plante : bug visuel");
  await p.waitForFunction(() => document.querySelector("[data-cmp-bug-texte]").textContent === "ERREUR 404 — Comparaison impossible.", null, { timeout: 120000 });
  bien("« ERREUR 404 — Comparaison impossible. »");

  await p.waitForSelector("[data-cmp-question].is-on", { timeout: 120000 });
  assert.match(await p.textContent("#cmp-q"), /Qui est le meilleur/);
  bien("question : « Qui est le meilleur ? », boutons Messi et Ronaldo");

  // ---------- Ronaldo : bug, puis le bouton s'enfuit ----------
  await p.click("[data-cmp-ronaldo]");
  await p.waitForFunction(() => document.querySelector("[data-cmp-bug-texte]").textContent === "Réponse introuvable. Réessaie.", null, { timeout: 10000 });
  bien("Ronaldo : « Réponse introuvable. Réessaie. »");
  await p.waitForSelector("[data-cmp-question].is-on", { timeout: 30000 });
  await p.waitForTimeout(400);
  const r0 = await p.$eval("[data-cmp-ronaldo]", (e) => e.getBoundingClientRect().toJSON());
  await p.mouse.move(r0.x + r0.width / 2 - 70, r0.y + r0.height / 2, { steps: 5 });
  await p.waitForTimeout(400);
  const r1 = await p.$eval("[data-cmp-ronaldo]", (e) => e.getBoundingClientRect().toJSON());
  assert.ok(Math.hypot(r1.x - r0.x, r1.y - r0.y) > 100, "le bouton Ronaldo s'est enfui");
  // même en visant directement, il part avant le clic
  await p.mouse.move(r1.x + r1.width / 2, r1.y + r1.height / 2);
  await p.mouse.down(); await p.mouse.up();
  await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => document.querySelector("[data-cmp-question]").classList.contains("is-on")), true);
  bien("le bouton Ronaldo s'enfuit quand on veut cliquer dessus");

  // ---------- Messi : bonne réponse puis accueil ----------
  await p.click("[data-cmp-messi]");
  await p.waitForSelector("[data-cmp-fin].is-on");
  assert.match(await p.textContent("[data-cmp-fin] .cmp-titre"), /Bonne réponse/);
  await p.waitForURL(`${BASE}/`, { timeout: 15000 });
  bien("Messi : « Bonne réponse. » puis retour à l'accueil");
  assert.deepEqual(erreurs, [], erreurs.join("\n"));
  bien("aucune erreur JavaScript");
  await p.close();

  // ---------- secours : Three.js ne se charge pas ----------
  const s1 = await ouvrir(browser, { sansCdn: true, requete: "" });
  await s1.p.waitForSelector("[data-cmp-question].is-on", { timeout: 30000 });
  bien("sans Three.js : la question directement");
  await browser.close();

  // ---------- secours : pas de WebGL ----------
  const b2 = await chromium.launch({ args: ["--disable-webgl", "--disable-3d-apis"] });
  const s2 = await ouvrir(b2, { requete: "" });
  await s2.p.waitForSelector("[data-cmp-question].is-on", { timeout: 30000 });
  bien("sans WebGL : la question directement");
  await b2.close();

  console.log(`\n${ok.length} vérifications réussies`);
})().catch((e) => { console.error("ÉCHEC :", e.message); process.exit(1); });
