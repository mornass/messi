/* =========================================================
   Physique du ballon (module pur, sans Three.js : testable sous Node)

   Repère du stade : x = largeur, y = hauteur, z = longueur ;
   ligne de but en z = 0, cage centrée en x = 0, le tireur est en z > 0.

   Forces (par unité de masse) :
     gravité        a = (0, -g, 0)
     traînée        a = -k_d · |v| · v          k_d = ½ ρ C_d A / m
     effet Magnus   a =  k_m · (ω × v)          k_m = ½ ρ C_L A r / m
   avec ρ = 1,2 kg/m³, A = π r², r = 0,11 m, m = 0,43 kg, C_d = 0,25, C_L = 0,5.
   À 28 m/s : traînée ≈ 10 m/s², et pour ω = 60 rad/s un écart latéral de 2 à 3 m
   sur 29 m, l'ordre de grandeur des coups francs enroulés.
   Le spin s'amortit (temps caractéristique 6 s). Intégration semi-implicite
   (Euler symplectique) en sous-pas de 1/240 s.

   Convention de spin : ω vertical négatif (spinY < 0) → le ballon tourne vers
   +x (la droite du tireur, qui regarde vers -z).
   ========================================================= */

export const BALLON = { r: 0.11, m: 0.43 };
const RHO = 1.2, CD = 0.25, CL = 0.5;
const AIRE = Math.PI * BALLON.r * BALLON.r;
export const K_TRAINEE = (0.5 * RHO * CD * AIRE) / BALLON.m;
export const K_MAGNUS = (0.5 * RHO * CL * AIRE * BALLON.r) / BALLON.m;
export const G = 9.81;
export const TAU_SPIN = 6;
export const PAS = 1 / 240;

// filet : fond incliné, 2,2 m de profondeur au sol, 1,2 m sous la barre (comme la cage de la scène)
export const CAGE = { demiLargeur: 3.66, hauteur: 2.44, poteau: 0.06, profondeur: 2.2, profondeurHaut: 1.2 };

/** z du fond du filet à la hauteur y. */
export function fondFilet(y) {
  const k = Math.min(1, Math.max(0, y / CAGE.hauteur));
  return -(CAGE.profondeur - (CAGE.profondeur - CAGE.profondeurHaut) * k);
}

/** Nouvel état : position p, vitesse v, spin w (rad/s), tous en {x, y, z}. */
export function etat(p, v, w = { x: 0, y: 0, z: 0 }) {
  return { p: { ...p }, v: { ...v }, w: { ...w }, t: 0, issue: null, rebonds: 0, auRepos: false, dansLeBut: false };
}

/** Accélération aérienne (gravité + traînée + Magnus). Options : coefficients à 0 pour les tests. */
export function acceleration(v, w, o = {}) {
  const kd = o.trainee ?? K_TRAINEE, km = o.magnus ?? K_MAGNUS, g = o.gravite ?? G;
  const s = Math.hypot(v.x, v.y, v.z);
  // ω × v
  const cx = w.y * v.z - w.z * v.y, cy = w.z * v.x - w.x * v.z, cz = w.x * v.y - w.y * v.x;
  return {
    x: -kd * s * v.x + km * cx,
    y: -g - kd * s * v.y + km * cy,
    z: -kd * s * v.z + km * cz,
  };
}

function rebondSurCylindre(e, cx, cy, cz, axe, restitution) {
  // cylindre infini d'axe x ou y passant par (cx, cy, cz) ; renvoie true en cas de contact
  const p = e.p, v = e.v, R = CAGE.poteau + BALLON.r;
  let dx = 0, dy = 0, dz = p.z - cz;
  if (axe === "y") dx = p.x - cx; else dy = p.y - cy;
  const d = Math.hypot(dx, dy, dz);
  if (d >= R || d === 0) return false;
  const nx = dx / d, ny = dy / d, nz = dz / d;
  const vn = v.x * nx + v.y * ny + v.z * nz;
  // ressort hors du montant
  p.x += nx * (R - d); p.y += ny * (R - d); p.z += nz * (R - d);
  if (vn < 0) {
    v.x -= (1 + restitution) * vn * nx; v.y -= (1 + restitution) * vn * ny; v.z -= (1 + restitution) * vn * nz;
  }
  return true;
}

/**
 * Choc ballon / capsule (segment a→b de rayon r) : le ballon est repoussé,
 * sa vitesse normale réfléchie (restitution), la tangentielle freinée.
 * Renvoie true en cas de contact.
 */
export function chocCapsule(e, a, b, r, restitution = 0.35) {
  const p = e.p, v = e.v;
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz || 1e-9;
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2));
  const cx = a.x + abx * t, cy = a.y + aby * t, cz = a.z + abz * t;
  let nx = p.x - cx, ny = p.y - cy, nz = p.z - cz;
  const d = Math.hypot(nx, ny, nz), R = r + BALLON.r;
  if (d >= R) return false;
  if (d < 1e-6) { nx = 0; ny = 0; nz = 1; } else { nx /= d; ny /= d; nz /= d; }
  p.x = cx + nx * R; p.y = cy + ny * R; p.z = cz + nz * R;
  const vn = v.x * nx + v.y * ny + v.z * nz;
  if (vn < 0) {
    const tx = v.x - vn * nx, ty = v.y - vn * ny, tz = v.z - vn * nz;
    v.x = tx * 0.7 - restitution * vn * nx; v.y = ty * 0.7 - restitution * vn * ny; v.z = tz * 0.7 - restitution * vn * nz;
    e.w.x *= 0.3; e.w.y *= 0.3; e.w.z *= 0.3;
  }
  return true;
}

/** Un sous-pas : mouvement, sol, obstacles (mur, gardien), montants, ligne de but, filet. */
export function pas(e, dt = PAS, o = {}) {
  const { p, v, w } = e;
  const a = acceleration(v, w, o);
  v.x += a.x * dt; v.y += a.y * dt; v.z += a.z * dt;
  const zAvant = p.z;
  p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
  const amort = Math.exp(-dt / TAU_SPIN);
  w.x *= amort; w.y *= amort; w.z *= amort;
  e.t += dt;

  // sol : rebond (restitution 0,55), frottement de la pelouse
  if (p.y < BALLON.r) {
    p.y = BALLON.r;
    if (v.y < -0.6) { v.y = -0.55 * v.y; e.rebonds++; v.x *= 0.85; v.z *= 0.85; }
    else { v.y = 0; const f = Math.exp(-1.6 * dt); v.x *= f; v.z *= f; }
  }

  e.auRepos = p.y <= BALLON.r + 1e-3 && Math.hypot(v.x, v.z) < 0.25 && Math.abs(v.y) < 0.1;

  // obstacles : o.obstacles(t) → [{a, b, r, type, restitution}] (mur, gardien)
  if (o.obstacles && !e.dansLeBut) {
    for (const c of o.obstacles(e.t)) {
      if (chocCapsule(e, c.a, c.b, c.r, c.restitution) && e.issue !== "but") {
        e.issue = c.type; e.touche = e.touche || c.type; e.tTouche ??= e.t;
      }
    }
  }
  if (o.sansCage) return e;
  const L = CAGE.demiLargeur + CAGE.poteau, H = CAGE.hauteur + CAGE.poteau;
  // montants et barre transversale
  if (p.y < H + CAGE.poteau && Math.abs(p.z) < 0.5) {
    for (const x of [-L, L]) if (rebondSurCylindre(e, x, 0, 0, "y", 0.7)) { e.montant = true; e.tTouche ??= e.t; if (!e.issue) e.issue = "poteau"; }
  }
  if (Math.abs(p.x) < L && Math.abs(p.z) < 0.5) {
    if (rebondSurCylindre(e, 0, H, 0, "x", 0.7)) { e.montant = true; e.tTouche ??= e.t; if (!e.issue) e.issue = "barre"; }
  }
  // franchissement de la ligne de but (centre du ballon entièrement derrière la ligne)
  if (zAvant > -BALLON.r && p.z <= -BALLON.r) {
    const dedans = Math.abs(p.x) < CAGE.demiLargeur - BALLON.r * 0.2 && p.y < CAGE.hauteur;
    if (dedans) { e.issue = "but"; e.dansLeBut = true; e.tBut = e.t; }
    else if (!e.issue || e.issue === "poteau" || e.issue === "barre") e.issue = p.y >= CAGE.hauteur && Math.abs(p.x) < L ? "dessus" : "cote";
    else if (e.issue === "mur" || e.issue === "arret") e.horsJeu = true;   // dévié en corner : l'issue reste
  }
  // filet : le ballon est freiné et retenu dans la cage
  if (e.dansLeBut) {
    const f = Math.exp(-6 * dt);
    v.x *= f; v.z *= f;
    const fond = fondFilet(p.y) + BALLON.r;
    if (p.z < fond) { p.z = fond; v.z = Math.max(0, v.z) * 0.2; e.auFond ??= e.t; }
    if (Math.abs(p.x) > CAGE.demiLargeur - BALLON.r) { p.x = Math.sign(p.x) * (CAGE.demiLargeur - BALLON.r); v.x *= -0.2; }
    if (p.y > CAGE.hauteur - BALLON.r) { p.y = CAGE.hauteur - BALLON.r; v.y = Math.min(0, v.y); }
  }
  return e;
}

/** Avance de dt secondes en sous-pas fixes. */
export function avancer(e, dt, o = {}) {
  let reste = dt;
  while (reste > 1e-9) { const h = Math.min(PAS, reste); pas(e, h, o); reste -= h; }
  return e;
}

/** Simule jusqu'à une issue définitive, l'arrêt ou tMax ; renvoie l'état final. */
export function simuler(e, tMax = 6, o = {}) {
  while (e.t < tMax) {
    pas(e, PAS, o);
    if (e.issue === "but" || e.issue === "cote" || e.issue === "dessus" || e.horsJeu || e.auRepos) break;
  }
  if (!e.issue) e.issue = e.p.z > 0 ? "court" : "cote";
  return e;
}

/**
 * Point où le ballon franchit le plan z = zPlan (sans obstacles) : {x, y, t} ou null.
 * Options physiques transmises (ex. { magnus: 0 } pour une estimation sans effet).
 */
export function franchissement(p, v, w, zPlan = 0, o = {}, tMax = 4) {
  const e = etat(p, v, w);
  let prev = { ...e.p };
  while (e.t < tMax) {
    pas(e, PAS, { ...o, sansCage: true });
    if (e.p.z <= zPlan) {
      const f = (prev.z - zPlan) / (prev.z - e.p.z || 1e-9);
      return { x: prev.x + (e.p.x - prev.x) * f, y: prev.y + (e.p.y - prev.y) * f, t: e.t - PAS * (1 - f) };
    }
    if (e.v.z >= 0) return null;
    prev = { ...e.p };
  }
  return null;
}

/**
 * Visée : élévation et lacet (rad) pour que le ballon passe par cible {x, y}
 * sur la ligne de but, à la vitesse et au spin donnés (méthode de la sécante
 * simplifiée, ~10 itérations). Utilisé par les tests et la calibration.
 */
export function viser(balle, cible, vitesse, spinY = 0) {
  // axe tireur → milieu de la cage, et sa droite (rx, rz) ≈ +x
  let dx = -balle.x, dz = -balle.z;
  const n = Math.hypot(dx, dz); dx /= n; dz /= n;
  const rx = -dz, rz = dx;
  const vitesseDe = (el, ya) => {
    const c = Math.cos(ya), s = Math.sin(ya);
    const hx = dx * c + rx * s, hz = dz * c + rz * s;
    return { x: vitesse * Math.cos(el) * hx, y: vitesse * Math.sin(el), z: vitesse * Math.cos(el) * hz };
  };
  let elev = 0.25, lacet = 0;
  for (let i = 0; i < 16; i++) {
    const f = franchissement(balle, vitesseDe(elev, lacet), { x: 0, y: spinY, z: 0 });
    if (!f) { elev += 0.05; continue; }
    const ex = cible.x - f.x, ey = cible.y - f.y;     // la ligne de but est presque perpendiculaire à l'axe
    lacet += (ex / n) * 0.95;
    elev += (ey / n) * 0.95;
    if (Math.abs(ex) < 0.01 && Math.abs(ey) < 0.01) break;
  }
  return { elevation: elev, lacet, v: vitesseDe(elev, lacet), w: { x: 0, y: spinY, z: 0 } };
}
