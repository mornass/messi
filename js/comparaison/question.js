/* =========================================================
   Interface de la 404 « comparaison » (sans Three.js : fonctionne aussi
   quand la 3D ne peut pas tourner).

   intro (« Lancer la comparaison ») → [animation 3D] → plantage (bug visuel)
   → « ERREUR 404 — Comparaison impossible. » → « Qui est le meilleur ? »
     - Ronaldo : écran de bug « Réponse introuvable. Réessaie. », puis le
       bouton Ronaldo s'enfuit dès qu'on veut cliquer dessus ;
     - Messi : « Bonne réponse. » puis retour à l'accueil.
   Sans 3D : la question s'affiche directement.
   ========================================================= */
import { creerSon } from "./son.js";

const $ = (s) => document.querySelector(s);
export const son = creerSon();
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const el = {
  intro: $("[data-cmp-intro]"), lancer: $("[data-cmp-lancer]"),
  bug: $("[data-cmp-bug]"), bugCanvas: $("[data-cmp-bug-canvas]"), bugTexte: $("[data-cmp-bug-texte]"),
  question: $("[data-cmp-question]"), messi: $("[data-cmp-messi]"), ronaldo: $("[data-cmp-ronaldo]"),
  fin: $("[data-cmp-fin]"), son: $("[data-cmp-son]"), passer: $("[data-cmp-passer]"),
};

export const etat = { ecran: "intro", fuyard: false, tentatives: 0, accueil: "/" };

function montrer(nom) {
  for (const k of ["intro", "question", "fin"]) el[k].classList.toggle("is-on", k === nom);
  etat.ecran = nom;
}

/* ---------- bug visuel (calque canvas : bruit, bandes décalées, couleurs séparées) ---------- */
let bugAnim = 0;
export function glitch(duree = 1.2, intensite = 1) {
  const cv = el.bugCanvas, g = cv.getContext("2d");
  const dpr = Math.min(1.5, devicePixelRatio || 1);
  cv.width = Math.round(innerWidth * dpr / 3); cv.height = Math.round(innerHeight * dpr / 3);
  el.bug.classList.add("is-on");
  const fin = performance.now() + duree * 1000, id = ++bugAnim;
  const pas = () => {
    if (id !== bugAnim) return;
    const w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    if (!reduce || Math.random() < 0.2) {
      for (let i = 0; i < 18 * intensite; i++) {
        const y = Math.random() * h, bh = 1 + Math.random() * h * 0.06;
        const c = [["165,0,68"], ["0,77,152"], ["246,245,240"], ["0,255,180"]][Math.floor(Math.random() * 4)];
        g.fillStyle = `rgba(${c},${0.15 + Math.random() * 0.5})`;
        g.fillRect(Math.random() * w * 0.3 - w * 0.1, y, w * (0.4 + Math.random() * 0.8), bh);
      }
      const img = g.createImageData(w, Math.max(1, Math.round(h * 0.12)));
      for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data.set([v, v, v, Math.random() < 0.5 ? 40 : 0], i); }
      g.putImageData(img, 0, Math.random() * h);
    }
    el.bug.style.setProperty("--dx", `${(Math.random() - 0.5) * 14 * intensite}px`);
    if (performance.now() < fin) requestAnimationFrame(pas);
    else { g.clearRect(0, 0, w, h); el.bug.classList.remove("is-on"); el.bug.style.setProperty("--dx", "0px"); }
  };
  requestAnimationFrame(pas);
}

/** Message plein écran, en style « bug » (texte doublé décalé rouge / bleu). */
export function texteBug(txt, ms) {
  el.bugTexte.textContent = txt;
  el.bugTexte.setAttribute("data-texte", txt);
  el.bugTexte.classList.add("is-on");
  if (ms) setTimeout(() => el.bugTexte.classList.remove("is-on"), ms);
}
export function cacherTexteBug() { el.bugTexte.classList.remove("is-on"); }

/* ---------- déroulé appelé par la scène 3D ---------- */
export function plantage() {
  son.bug(1.4);
  glitch(1.5, 1.2);
  document.documentElement.classList.add("cmp-plante");
}
export function messageErreur() {
  texteBug("ERREUR 404 — Comparaison impossible.");
  glitch(0.5, 0.6);
}
export function question() {
  cacherTexteBug();
  montrer("question");
  setTimeout(() => el.messi.focus({ preventScroll: true }), 300);
}

/* ---------- réponses ---------- */
el.messi.addEventListener("click", () => {
  son.demarrer(); son.juste();
  montrer("fin");
  setTimeout(() => { location.href = etat.accueil; }, 1900);
});

function bugRonaldo() {
  etat.tentatives++;
  son.demarrer(); son.erreur(); son.bug(0.9);
  el.question.classList.remove("is-on");
  glitch(1.1, 1);
  texteBug(etat.tentatives === 1 ? "Réponse introuvable. Réessaie." : "Toujours introuvable. Réessaie.");
  setTimeout(() => { cacherTexteBug(); question(); etat.fuyard = true; el.ronaldo.classList.add("is-fuyard"); }, 2300);
}

/** Le bouton Ronaldo s'enfuit loin du pointeur, en restant à l'écran. */
function fuir(px, py) {
  const b = el.ronaldo, r = b.getBoundingClientRect(), m = 16;
  let best = null, dMax = -1;
  for (let i = 0; i < 14; i++) {
    const x = m + Math.random() * (innerWidth - r.width - 2 * m), y = m + 60 + Math.random() * (innerHeight - r.height - 2 * m - 60);
    const d = Math.hypot(x + r.width / 2 - px, y + r.height / 2 - py);
    if (d > dMax) { dMax = d; best = { x, y }; }
  }
  b.style.position = "fixed";
  b.style.left = `${best.x}px`; b.style.top = `${best.y}px`;
  b.classList.add("a-fui");
  etat.fuites = (etat.fuites || 0) + 1;
}
el.ronaldo.addEventListener("click", (e) => {
  if (etat.fuyard) { e.preventDefault(); if (e.detail === 0) bugRonaldo(); return; }   // clavier : encore le bug
  bugRonaldo();
});
el.ronaldo.addEventListener("pointerdown", (e) => {
  if (!etat.fuyard) return;
  e.preventDefault();
  fuir(e.clientX, e.clientY);
});
addEventListener("pointermove", (e) => {
  if (!etat.fuyard || etat.ecran !== "question") return;
  const r = el.ronaldo.getBoundingClientRect();
  const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
  if (d < Math.max(110, r.width * 0.9)) fuir(e.clientX, e.clientY);
}, { passive: true });

/* ---------- son ---------- */
try { if (localStorage.getItem("cmp-son") === "0") { son.couper(true); el.son.setAttribute("aria-pressed", "false"); } } catch { /* stockage indisponible */ }
el.son.addEventListener("click", () => {
  son.demarrer();
  const muet = son.actif;
  son.couper(muet);
  el.son.setAttribute("aria-pressed", String(!muet));
  try { localStorage.setItem("cmp-son", muet ? "0" : "1"); } catch { /* stockage indisponible */ }
});

/* ---------- intro, passer, secours ---------- */
let lancement = null;
export function surLancer(f) { lancement = f; }
el.lancer.addEventListener("click", () => {
  son.demarrer();
  montrer(null);
  el.passer.hidden = false;
  if (lancement) lancement();
  else question();
});
let passement = null;
export function surPasser(f) { passement = f; }
el.passer.addEventListener("click", () => { el.passer.hidden = true; if (passement) passement(); question(); });
export function cacherPasser() { el.passer.hidden = true; }

/** Sans 3D : la question tout de suite. */
export function sans3D() {
  document.documentElement.classList.add("cmp-sans-3d");
  el.passer.hidden = true;
  question();
}
export function pretA3D() { el.lancer.disabled = false; el.lancer.textContent = "Lancer la comparaison"; }

if (document.documentElement.classList.contains("cmp-sans-3d") || window.__cmpSans3D) sans3D();
addEventListener("cmp:sans-3d", sans3D);
