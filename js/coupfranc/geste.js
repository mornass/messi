/* =========================================================
   Lecture du geste de tir (module pur, testable sous Node)

   Entrée : points du glissé en pixels CSS {x, y, t} (y vers le bas, t en ms),
   position du ballon à l'écran, hauteur de l'écran.

   Règles
   - le geste doit partir du ballon (rayon de départ) ;
   - trop court (< max(40 px, 7 % de la hauteur)) : rien ;
   - vers le bas, ou presque à plat (plus de 75° de la verticale) : rien ;
   - vitesse du geste (corde / durée, en hauteurs d'écran par seconde)
     → puissance 0..1 → vitesse du ballon 14..34 m/s ;
   - direction de la corde → angle horizontal (droite = positif) ;
   - longueur du geste → hauteur visée (élévation 7°..23°) ;
   - courbe : écart maximal du tracé à la corde (signé, droite = positif),
     rapporté à la longueur → effet -1..1 ; un geste bombé vers la droite
     fait tourner le ballon vers la droite.
   ========================================================= */

export const GESTE = {
  longueurMin: 40, longueurMinRel: 0.07,
  angleMaxVertical: (75 * Math.PI) / 180,
  vitesseMin: 0.6, vitesseMax: 5,          // hauteurs d'écran par seconde
  balleMin: 14, balleMax: 34,              // m/s
  gainAngle: 0.4, angleMax: 0.5,           // rad de visée par rad de geste
  elevMin: (7 * Math.PI) / 180, elevMax: (23 * Math.PI) / 180,
  effetZoneMorte: 0.03, effetPlein: 0.25,
  spinMax: 70,                             // rad/s
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * @param {{x:number,y:number,t:number}[]} pts
 * @param {{balle:{x:number,y:number}, rayonDepart:number, hauteur:number}} ctx
 */
export function lireGeste(pts, ctx) {
  if (!pts || pts.length < 2) return { ok: false, raison: "court" };
  const a = pts[0], b = pts[pts.length - 1];
  if (Math.hypot(a.x - ctx.balle.x, a.y - ctx.balle.y) > ctx.rayonDepart) return { ok: false, raison: "depart" };
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  if (len < Math.max(GESTE.longueurMin, GESTE.longueurMinRel * ctx.hauteur)) return { ok: false, raison: "court" };
  const haut = -dy;                                        // composante vers le haut de l'écran
  if (haut <= len * Math.cos(GESTE.angleMaxVertical)) return { ok: false, raison: "bas" };

  const duree = Math.max(40, b.t - a.t) / 1000;
  const vitesse = len / duree / ctx.hauteur;
  const puissance = clamp((vitesse - GESTE.vitesseMin) / (GESTE.vitesseMax - GESTE.vitesseMin), 0, 1);

  const angleGeste = Math.atan2(dx, haut);                 // 0 = droit vers le haut, > 0 = vers la droite
  const angle = clamp(angleGeste * GESTE.gainAngle, -GESTE.angleMax, GESTE.angleMax);
  const elevation = GESTE.elevMin + (GESTE.elevMax - GESTE.elevMin) * clamp((len / ctx.hauteur - 0.1) / 0.4, 0, 1);

  // courbe : écart signé maximal à la corde (normale droite de la corde = (-uy, ux) en repère écran)
  const ux = dx / len, uy = dy / len;
  let ecart = 0;
  for (const p of pts) {
    const d = (p.x - a.x) * -uy + (p.y - a.y) * ux;
    if (Math.abs(d) > Math.abs(ecart)) ecart = d;
  }
  const bombe = ecart / len;
  const effet = Math.abs(bombe) < GESTE.effetZoneMorte ? 0 : clamp(bombe / GESTE.effetPlein, -1, 1);

  return {
    ok: true, puissance, vitesse: GESTE.balleMin + (GESTE.balleMax - GESTE.balleMin) * puissance,
    angle, elevation, effet, bombe,
  };
}

/**
 * Vitesse et spin initiaux du ballon pour un geste lu (repère du stade :
 * le tireur regarde vers -z, la droite est +x ; spinY < 0 → courbe vers +x).
 */
export function lancer(g, balle, cible = { x: 0, z: 0 }) {
  let dx = cible.x - balle.x, dz = cible.z - balle.z;
  const n = Math.hypot(dx, dz); dx /= n; dz /= n;
  const rx = -dz, rz = dx;                                 // droite du tireur
  const c = Math.cos(g.angle), s = Math.sin(g.angle);
  const hx = dx * c + rx * s, hz = dz * c + rz * s;
  const ce = Math.cos(g.elevation), se = Math.sin(g.elevation);
  return {
    v: { x: g.vitesse * ce * hx, y: g.vitesse * se, z: g.vitesse * ce * hz },
    w: { x: 0, y: -g.effet * GESTE.spinMax, z: 0 },
  };
}
