/* =========================================================
   Sons générés par le code (Web Audio), aucun fichier audio.
   Salle de musée : petite réverbération (réponse impulsionnelle calculée).

   - ambiance : souffle grave de la salle ;
   - tinte : un trophée qui tombe dans un plateau (métal, hauteur variable) ;
   - grince : le fléau qui penche ;
   - coupe : montée lumineuse quand la Coupe du monde descend ;
   - casse : la balance se brise (craquement, choc grave, éclats) ;
   - bug : grésillements numériques du plantage ;
   - erreur : « bip-bip » de mauvaise réponse ;
   - juste : petit carillon de bonne réponse.

   Le contexte audio n'est créé qu'après un geste (obligatoire sur iPad).
   ========================================================= */

export function creerSon() {
  let ctx = null, maitre = null, salle = null, actif = true, ambiance = null;

  function bruit(sec) {
    const n = Math.max(1, Math.floor(ctx.sampleRate * sec)), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function demarrer() {
    if (ctx) { ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    maitre = ctx.createGain(); maitre.gain.value = actif ? 0.85 : 0; maitre.connect(ctx.destination);
    // réverbération de salle : bruit qui décroît en 2,2 s
    salle = ctx.createConvolver();
    const n = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    salle.buffer = ir;
    const humide = ctx.createGain(); humide.gain.value = 0.32;
    salle.connect(humide).connect(maitre);
    // ambiance : souffle grave
    const src = ctx.createBufferSource(); src.buffer = bruit(4); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 180;
    const g = ctx.createGain(); g.gain.value = 0.09;
    src.connect(lp).connect(g).connect(maitre); src.start();
    ambiance = g;
    return true;
  }

  const sortie = (g) => { g.connect(maitre); g.connect(salle); };

  function partiels(defs, t0 = ctx.currentTime, vol = 1) {
    const g = ctx.createGain(); g.gain.value = vol; sortie(g);
    for (const [f, a, d, type] of defs) {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.type = type || "sine"; o.frequency.value = f;
      e.gain.setValueAtTime(0.0001, t0); e.gain.exponentialRampToValueAtTime(a, t0 + 0.004);
      e.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(e).connect(g); o.start(t0); o.stop(t0 + d + 0.05);
    }
  }

  function tinte(hauteur = 1) {
    if (!ctx) return;
    const f = 880 * hauteur, t = ctx.currentTime;
    partiels([[f, 0.22, 1.4], [f * 2.76, 0.1, 0.9], [f * 5.4, 0.05, 0.5], [f * 0.5, 0.08, 0.3]], t);
    // choc sourd du plateau
    const o = ctx.createOscillator(), e = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    e.gain.setValueAtTime(0.35, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(e); sortie(e); o.start(t); o.stop(t + 0.2);
  }

  function grince(force = 0.5) {
    if (!ctx) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = bruit(0.6);
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 18;
    bp.frequency.setValueAtTime(420, t); bp.frequency.linearRampToValueAtTime(300 + 200 * force, t + 0.5);
    const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.25 * force, t + 0.08); e.gain.linearRampToValueAtTime(0, t + 0.55);
    src.connect(bp).connect(e); sortie(e); src.start(t);
  }

  function coupe() {
    if (!ctx) return;
    const t = ctx.currentTime, g = ctx.createGain(); sortie(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 1.6); g.gain.linearRampToValueAtTime(0, t + 3.2);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(3200, t + 1.8);
    lp.connect(g);
    for (const f of [261.6, 329.6, 392, 523.3]) for (const d of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = d;
      o.connect(lp); o.start(t); o.stop(t + 3.3);
    }
  }

  function casse() {
    if (!ctx) return;
    const t = ctx.currentTime;
    // craquement
    const s = ctx.createBufferSource(); s.buffer = bruit(0.5);
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1200;
    const e = ctx.createGain(); e.gain.setValueAtTime(0.7, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    s.connect(hp).connect(e); sortie(e); s.start(t);
    // choc grave
    const o = ctx.createOscillator(), eo = ctx.createGain();
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.6);
    eo.gain.setValueAtTime(0.9, t); eo.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    o.connect(eo); sortie(eo); o.start(t); o.stop(t + 0.85);
    // éclats métalliques qui retombent
    for (let i = 0; i < 9; i++) {
      const ti = t + 0.15 + i * 0.09 + Math.random() * 0.12;
      partiels([[600 + Math.random() * 1600, 0.08, 0.35], [2400 + Math.random() * 2000, 0.04, 0.2]], ti, 0.9 - i * 0.07);
    }
  }

  function bug(duree = 1.2) {
    if (!ctx) return;
    const t = ctx.currentTime, g = ctx.createGain(); g.gain.value = 0.11; sortie(g);
    for (let k = 0; k < duree / 0.06; k++) {
      if (Math.random() < 0.35) continue;
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.type = "square"; o.frequency.value = 80 + Math.random() * 1800;
      const ti = t + k * 0.06;
      e.gain.setValueAtTime(1, ti); e.gain.setValueAtTime(0, ti + 0.03 + Math.random() * 0.03);
      o.connect(e).connect(g); o.start(ti); o.stop(ti + 0.07);
    }
  }

  function erreur() {
    if (!ctx) return;
    const t = ctx.currentTime;
    partiels([[220, 0.18, 0.18, "square"]], t, 0.6);
    partiels([[165, 0.18, 0.3, "square"]], t + 0.2, 0.6);
  }

  function juste() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [523.3, 659.3, 784, 1046.5].forEach((f, i) => partiels([[f, 0.16, 1.2], [f * 2, 0.04, 0.6]], t + i * 0.11));
  }

  function couper(muet) {
    actif = !muet;
    if (maitre) maitre.gain.setTargetAtTime(actif ? 0.85 : 0, ctx.currentTime, 0.05);
  }

  return { demarrer, tinte, grince, coupe, casse, bug, erreur, juste, couper,
           get actif() { return actif; }, get pret() { return !!ctx; }, get ambiance() { return ambiance; } };
}
