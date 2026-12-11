/* =========================================================
   Gardien (module pur, testable sous Node)

   Attente : debout sur sa ligne (décalé vers le second poteau, le mur
   couvrant le premier), corps + bras = deux capsules.
   Réaction : le mur lui cache le départ du ballon ; il réagit 0,32 à 0,44 s
   après la frappe, puis attend pour être étendu juste quand le ballon arrive. Il estime alors le point d'arrivée en prolongeant la
   trajectoire avec seulement 35 % de l'effet (il lit mal la courbe), plus
   une petite erreur aléatoire, plonge vers ce point et corrige sa cible
   pendant les premiers 80 % de son extension : un tir bien enroulé le
   trompe d'autant plus qu'il tourne encore quand il est engagé.
   Plongeon : 0,42 s pour s'étendre ; les hanches se déplacent d'au plus
   1,8 m sur le côté et 0,35 m en hauteur (il n'avance vers le ballon que de ce
   que ses bras ne couvrent pas), le corps (pieds → bout des doigts, bras
   tendus au-dessus de la tête) pivote vers le ballon. Vers une lucarne, il
   doit s'élever en même temps et s'étend moins (jusqu'à -40 %) : les tirs
   enroulés en lucarne passent le plus souvent. Il retombe ensuite au sol.
   ========================================================= */
import { CAGE, K_MAGNUS, franchissement } from "./physique.js";

export const GARDIEN = {
  x: -0.6, z: 0.45,
  // calibré par simulation (tests/coupfranc/calibrage.test.mjs) : ~1 tir bien placé sur 3 rentre
  // (34 %), ~3 lucarnes bien enroulées sur 4 (73 %), presque aucun tir moyen (2 %)
  reaction: 0.32, reactionAlea: 0.12, erreur: 0.14, anticipation: 0.35, correction: 0.8,
  dureePlongeon: 0.42, pousseeX: 1.8, pousseeY: 0.35, perteLucarne: 0.4,
  hanches: 0.95, versPieds: 0.95, versMains: 1.4, rayonPlongeon: 0.22, mains: 0.22,
};

export function creerGardien(o = {}) {
  const g = { ...GARDIEN, ...o };
  return { cfg: g, x: g.x, z: g.z, phase: "attente", tFrappe: null, reaction: g.reaction, tPlonge: 0,
           H0: { x: g.x, y: g.hanches }, Hf: null, dirF: null, estimation: null, rnd: o.rnd || Math.random };
}

export function frappe(g, t) {
  g.tFrappe = t;
  g.reaction = g.cfg.reaction + g.rnd() * g.cfg.reactionAlea;
}

/** Plan du plongeon vers le point estimé E = {x, y} (dans le plan du gardien). */
function planifier(g, E) {
  const c = g.cfg, H0 = g.H0;
  // vers une lucarne, il doit s'élever en même temps : extension réduite (jusqu'à -35 %)
  const haut = Math.min(1, Math.max(0, (E.y - 1.8) / 0.6));
  g.portee = c.versMains * (1 - c.perteLucarne * haut);
  let dx = E.x - H0.x, dy = E.y - H0.y, d = Math.hypot(dx, dy) || 1;
  // hanches : il n'avance vers E que de ce que ses bras ne couvrent pas (jamais à reculons)
  const avance = Math.max(0, d - g.portee * 0.9) / d;
  let hx = H0.x + dx * avance, hy = H0.y + dy * avance;
  hx = H0.x + Math.max(-c.pousseeX, Math.min(c.pousseeX, hx - H0.x));
  hy = H0.y + Math.max(-c.pousseeY, Math.min(c.pousseeY, hy - H0.y));
  dx = E.x - hx; dy = E.y - hy; d = Math.hypot(dx, dy) || 1;
  if (d < 0.3) { dx = 0; dy = 1; d = 1; }                   // ballon sur lui : il reste droit
  g.Hf = { x: hx, y: hy };
  g.dirF = { x: dx / d, y: dy / d };
}

/** Mise à jour à l'instant t ; balle = {p, v} (état courant du ballon). */
export function majGardien(g, t, balle) {
  // correction en cours de plongeon : il relit la trajectoire tant qu'il n'est pas engagé à 60 %
  if (g.phase === "plonge" && t - g.tPlonge < g.cfg.dureePlongeon * g.cfg.correction) {
    const E = franchissement(balle.p, balle.v, balle.w, g.z, { magnus: K_MAGNUS * g.cfg.anticipation });
    if (E) {
      g.estimation = { x: E.x + g.bruit.x, y: E.y + g.bruit.y };
      planifier(g, { x: g.estimation.x, y: Math.max(0.15, g.estimation.y) });   // nouvelle cible, même élan
    }
    return g;
  }
  if (g.phase !== "attente" || g.tFrappe == null || t - g.tFrappe < g.reaction) return g;
  // il ne lit qu'une partie de l'effet (anticipation 0..1)
  const E = franchissement(balle.p, balle.v, balle.w, g.z, { magnus: K_MAGNUS * g.cfg.anticipation });
  if (!E) { g.phase = "regarde"; return g; }
  const err = g.cfg.erreur;
  g.bruit = { x: (g.rnd() - 0.5) * 2 * err, y: (g.rnd() - 0.5) * 2 * err * 0.6 };
  E.x += g.bruit.x; E.y += g.bruit.y;
  g.estimation = E;
  // hors cadre largement : il ne plonge pas
  if (Math.abs(E.x) > CAGE.demiLargeur + 0.6 || E.y > CAGE.hauteur + 0.5) { g.phase = "regarde"; return g; }
  planifier(g, { x: E.x, y: Math.max(0.15, E.y) });
  // il part pour être étendu au moment où le ballon arrive (pas avant sa réaction)
  g.phase = "plonge"; g.tPlonge = Math.max(t, t + E.t - g.cfg.dureePlongeon - 0.03);
  return g;
}

/** Avancement du plongeon 0..1 (sortie amortie). */
export function avancement(g, t) {
  if (g.phase !== "plonge") return 0;
  const u = Math.min(1, Math.max(0, (t - g.tPlonge) / g.cfg.dureePlongeon));
  return 1 - (1 - u) * (1 - u);
}

/** Pose courante : hanches H, direction du corps dir (vers les mains), roulis (rad). */
export function pose(g, t) {
  const c = g.cfg, k = avancement(g, t);
  if (g.phase !== "plonge") return { H: { ...g.H0 }, dir: { x: 0, y: 1 }, roulis: 0, k: 0 };
  const a1 = Math.atan2(g.dirF.x, g.dirF.y);
  let a = a1 * k, hy = g.H0.y + (g.Hf.y - g.H0.y) * k;
  // retombée : 0,1 s après l'extension complète, il tombe au sol en 0,35 s, allongé
  const chute = Math.min(1, Math.max(0, (t - g.tPlonge - c.dureePlongeon - 0.1) / 0.35));
  if (chute > 0 && Math.abs(a1) > 0.35) {
    const f = chute * chute;
    hy += (0.3 - hy) * f;
    a += (Math.sign(a1) * Math.PI / 2 - a) * f;
  }
  return {
    H: { x: g.H0.x + (g.Hf.x - g.H0.x) * k, y: hy },
    dir: { x: Math.sin(a), y: Math.cos(a) }, roulis: a, k,
  };
}

export function capsulesGardien(g, t) {
  const c = g.cfg, z = g.z;
  if (g.phase !== "plonge") {
    return [
      { a: { x: g.x, y: 0.12, z }, b: { x: g.x, y: 1.78, z }, r: 0.24, type: "arret", restitution: 0.3 },
      { a: { x: g.x - 0.55, y: 1.15, z }, b: { x: g.x + 0.55, y: 1.15, z }, r: 0.09, type: "arret", restitution: 0.3 },
    ];
  }
  const { H, dir } = pose(g, t);
  const portee = g.portee ?? c.versMains;
  const mx = H.x + dir.x * portee, my = H.y + dir.y * portee;
  return [
    { a: { x: H.x - dir.x * c.versPieds, y: Math.max(0.1, H.y - dir.y * c.versPieds), z }, b: { x: mx, y: my, z },
      r: c.rayonPlongeon, type: "arret", restitution: 0.3 },
    // mains ouvertes : petite barre perpendiculaire au bout des bras
    { a: { x: mx - dir.y * c.mains, y: my + dir.x * c.mains, z }, b: { x: mx + dir.y * c.mains, y: my - dir.x * c.mains, z },
      r: 0.1, type: "arret", restitution: 0.3 },
  ];
}
