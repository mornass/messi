/* =========================================================
   Mur de 4 joueurs (module pur, testable sous Node)

   Placé à 9,15 m du ballon, perpendiculaire à l'axe ballon → point couvert
   (entre le milieu de la cage et le poteau côté ballon), épaule contre épaule.
   Chaque joueur = une capsule verticale (pieds → tête). Au moment de la
   frappe, le mur saute : départ 0,12 s après la frappe, 0,5 s en l'air,
   32 cm de hauteur (parabole).
   ========================================================= */
import { CAGE } from "./physique.js";

export const MUR = { distance: 9.15, joueurs: 4, ecart: 0.5, rayon: 0.24, hauteur: 1.74, saut: 0.32, delai: 0.12, duree: 0.5 };

/** Positions des joueurs (au sol) et orientation vers le ballon. */
export function creerMur(balle, couvert = { x: CAGE.demiLargeur * 0.6, z: 0 }) {
  let dx = couvert.x - balle.x, dz = couvert.z - balle.z;
  const n = Math.hypot(dx, dz); dx /= n; dz /= n;
  const cx = balle.x + dx * MUR.distance, cz = balle.z + dz * MUR.distance;
  const px = -dz, pz = dx;                                  // perpendiculaire
  const joueurs = [];
  for (let i = 0; i < MUR.joueurs; i++) {
    const o = (i - (MUR.joueurs - 1) / 2) * MUR.ecart;
    joueurs.push({ x: cx + px * o, z: cz + pz * o, cap: Math.atan2(balle.x - (cx + px * o), balle.z - (cz + pz * o)) });
  }
  return { joueurs, tFrappe: null };
}

/** Hauteur du saut (m) à l'instant t (s), la frappe ayant eu lieu à tFrappe. */
export function hauteurSaut(m, t) {
  if (m.tFrappe == null) return 0;
  const u = (t - m.tFrappe - MUR.delai) / MUR.duree;
  return u <= 0 || u >= 1 ? 0 : 4 * MUR.saut * u * (1 - u);
}

export function capsulesMur(m, t) {
  const h = hauteurSaut(m, t), r = MUR.rayon;
  return m.joueurs.map((j) => ({
    a: { x: j.x, y: r * 0.6 + h, z: j.z }, b: { x: j.x, y: MUR.hauteur - r * 0.4 + h, z: j.z },
    r, type: "mur", restitution: 0.4,
  }));
}
