/* =========================================================
   Un tir complet : ballon + mur + gardien (module pur, testable sous Node).
   La scène l'avance image par image (avancerTir) ; les tests le jouent
   d'un bloc (jouerTir).
   ========================================================= */
import { etat, pas, PAS } from "./physique.js";
import { capsulesMur } from "./mur.js";
import { frappe, majGardien, capsulesGardien } from "./gardien.js";

export function nouveauTir(balle, v, w, mur, gardien) {
  if (mur) mur.tFrappe = 0;
  if (gardien) frappe(gardien, 0);
  const e = etat(balle, v, w);
  const obstacles = (t) => [...(mur ? capsulesMur(mur, t) : []), ...(gardien ? capsulesGardien(gardien, t) : [])];
  return { e, mur, gardien, obstacles, fini: false };
}

const FINAL = new Set(["cote", "dessus"]);

export function avancerTir(T, dt) {
  let reste = dt;
  while (reste > 1e-9 && !T.fini) {
    const h = Math.min(PAS, reste);
    if (T.gardien) majGardien(T.gardien, T.e.t, T.e);
    pas(T.e, h, { obstacles: T.obstacles });
    reste -= h;
    // un but continue dans le filet (jusqu'au repos, 2,5 s au plus) pour l'animation
    const butFini = T.e.issue === "but" && (T.e.auRepos || T.e.t - T.e.tBut > 2.5);
    if (FINAL.has(T.e.issue) || butFini || T.e.horsJeu || T.e.auRepos || T.e.t > 6) T.fini = true;
  }
  return T;
}

/** Joue le tir jusqu'au bout ; renvoie l'issue : but, arret, mur, poteau, barre, cote, dessus, court. */
export function jouerTir(balle, v, w, mur, gardien) {
  const T = nouveauTir(balle, v, w, mur, gardien);
  while (!T.fini) avancerTir(T, 0.05);
  return T.e.issue || "court";
}
