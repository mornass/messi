/* =========================================================
   Scénario de la balance (module pur, sans Three.js : testable sous Node)

   Les Ballons d'Or tombent un par un, en alternance : 8 côté Messi,
   5 côté Ronaldo (les 3 derniers de Messi arrivent seuls, la balance
   penche de plus en plus). Puis la Coupe du monde descend côté Messi :
   la balance dépasse son angle de rupture et se brise.

   Fléau : angle θ (rad), positif = plateau de Messi (à gauche) vers le bas.
   Il suit un ressort amorti vers l'angle d'équilibre ; chaque trophée qui
   tombe donne un petit à-coup.
   ========================================================= */

export const TROPHEES = { messi: 8, ronaldo: 5 };

export const BALANCE = {
  parBallon: 0.06,        // rad d'inclinaison par Ballon d'Or d'écart
  coupe: 0.36,            // la Coupe du monde pèse lourd
  butee: 0.62,            // angle maximal avant rupture
  rupture: 0.5,           // au-delà, le fléau casse
  raideur: 26, amorti: 5.5,
  acoup: 0.9,             // vitesse angulaire donnée par un trophée qui tombe (rad/s)
};

/** Angle d'équilibre selon le contenu des plateaux. */
export function inclinaison(messi, ronaldo, coupe = false) {
  const a = BALANCE.parBallon * (messi - ronaldo) + (coupe ? BALANCE.coupe : 0);
  return Math.max(-BALANCE.butee, Math.min(BALANCE.butee, a));
}

/** Un pas de ressort amorti : état {a, v} vers la cible. */
export function ressort(f, cible, dt) {
  const acc = BALANCE.raideur * (cible - f.a) - BALANCE.amorti * f.v;
  f.v += acc * dt;
  f.a += f.v * dt;
  return f;
}

/**
 * Chronologie des événements (secondes, vitesse 1).
 * { t, type: "ballon" | "coupe" | "rupture" | "plantage" | "message" | "question", cote, n }
 */
export function chronologie() {
  const ev = [];
  let t = 1.4, m = 0, r = 0;
  const pas = (i) => Math.max(0.55, 0.95 - i * 0.03);      // le rythme s'accélère un peu
  let i = 0;
  while (m < TROPHEES.messi || r < TROPHEES.ronaldo) {
    if (m < TROPHEES.messi) { m++; ev.push({ t, type: "ballon", cote: "messi", n: m }); t += pas(i++); }
    if (r < TROPHEES.ronaldo && r < m) { r++; ev.push({ t, type: "ballon", cote: "ronaldo", n: r }); t += pas(i++); }
  }
  t += 0.9;
  ev.push({ t, type: "coupe", cote: "messi" });              // descend lentement (2 s)
  t += 2.3;
  ev.push({ t, type: "rupture" });
  t += 1.1;
  ev.push({ t, type: "plantage" });
  t += 1.4;
  ev.push({ t, type: "message" });
  t += 2.8;
  ev.push({ t, type: "question" });
  return ev;
}

/** Contenu des plateaux après les événements déjà passés à l'instant t. */
export function etatA(t, ev = chronologie()) {
  let messi = 0, ronaldo = 0, coupe = false, rompu = false;
  for (const e of ev) {
    if (e.t > t) break;
    if (e.type === "ballon") e.cote === "messi" ? messi++ : ronaldo++;
    else if (e.type === "coupe") coupe = true;
    else if (e.type === "rupture") rompu = true;
  }
  return { messi, ronaldo, coupe, rompu, cible: inclinaison(messi, ronaldo, coupe) };
}

/** Places des Ballons d'Or dans un plateau (repère du plateau, en m) : une couronne puis une pile. */
export function places(n, rayon = 0.24, h = 0.2) {
  const out = [];
  const couronne = Math.min(n, 5);
  for (let i = 0; i < couronne; i++) {
    const a = (i / couronne) * Math.PI * 2 + 0.3;
    out.push({ x: Math.cos(a) * rayon, y: 0, z: Math.sin(a) * rayon * 0.8 });
  }
  for (let i = couronne; i < n; i++) {
    const k = i - couronne, a = (k / 3) * Math.PI * 2 + 1.1;
    out.push({ x: Math.cos(a) * rayon * 0.42, y: h * 0.82, z: Math.sin(a) * rayon * 0.36 });
  }
  return out;
}
