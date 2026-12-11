/* =========================================================
   Sons générés par le code (Web Audio), aucun fichier audio.

   - foule : bruit filtré en boucle, avec une respiration lente (rumeur),
     qui monte pendant le vol du ballon ;
   - sifflet : deux sinus aigus (≈ 2,9 et 3,15 kHz) modulés en trille ;
   - frappe : « thump » (sinus qui chute de 170 à 45 Hz) + claquement bref ;
   - poteau : son métallique (partiels inharmoniques qui s'éteignent) ;
   - clameur : « BUT ! » (la foule explose, longue retombée) ou « ooh » (raté).

   Le contexte audio n'est créé qu'au clic sur « Jouer » (obligatoire sur iPad).
   ========================================================= */

export function creerSon() {
  let ctx = null, maitre = null, foule = null, actif = true;

  function bruit(sec = 4) {
    // bruit rose approché (filtre de Paul Kellet), en boucle sans couture audible
    const n = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    return buf;
  }

  function demarrer() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    maitre = ctx.createGain();
    maitre.gain.value = actif ? 0.9 : 0;
    maitre.connect(ctx.destination);
    // foule : bruit rose → passe-bande « voix » + passe-bas, rumeur lente
    const src = ctx.createBufferSource();
    src.buffer = bruit(6); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 520; bp.Q.value = 0.6;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200;
    const g = ctx.createGain(); g.gain.value = 0.22;
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.13; lfoG.gain.value = 0.06;
    lfo.connect(lfoG).connect(g.gain);
    src.connect(bp).connect(lp).connect(g).connect(maitre);
    src.start(); lfo.start();
    foule = { g, bp, src };
  }

  const t0 = () => ctx.currentTime;

  function sifflet(long = 0.42) {
    if (!ctx) return;
    const t = t0(), out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.22, t + 0.03);
    out.gain.setValueAtTime(0.22, t + long - 0.06);
    out.gain.linearRampToValueAtTime(0, t + long);
    const trille = ctx.createGain(); trille.gain.value = 0.6;
    const mod = ctx.createOscillator(), modG = ctx.createGain();
    mod.frequency.value = 27; modG.gain.value = 0.4;
    mod.connect(modG).connect(trille.gain);
    for (const f of [2900, 3150]) {
      const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f;
      o.connect(trille); o.start(t); o.stop(t + long + 0.05);
    }
    trille.connect(out).connect(maitre);
    mod.start(t); mod.stop(t + long + 0.05);
  }

  function frappe(force = 0.8) {
    if (!ctx) return;
    const t = t0();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.13);
    g.gain.setValueAtTime(0.9 * force, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(maitre); o.start(t); o.stop(t + 0.2);
    // claquement du cuir
    const n = ctx.createBufferSource(); n.buffer = bruit(0.05);
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1500;
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.5 * force, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    n.connect(hp).connect(gn).connect(maitre); n.start(t);
  }

  function poteau() {
    if (!ctx) return;
    const t = t0();
    for (const [f, a, d] of [[523, 0.25, 0.9], [1347, 0.16, 0.6], [2410, 0.1, 0.4], [3790, 0.05, 0.25]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
      o.connect(g).connect(maitre); o.start(t); o.stop(t + d + 0.05);
    }
  }

  /** type : "but" (explosion) ou "rate" (« ooh » déçu). */
  function clameur(type = "but") {
    if (!ctx) return;
    const t = t0(), but = type === "but";
    const src = ctx.createBufferSource(); src.buffer = bruit(but ? 8 : 3);
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = but ? 0.5 : 1.4;
    bp.frequency.setValueAtTime(but ? 600 : 420, t);
    bp.frequency.linearRampToValueAtTime(but ? 1150 : 300, t + (but ? 0.6 : 1.4));
    const g = ctx.createGain();
    const pic = but ? 1.1 : 0.45, monte = but ? 0.35 : 0.25, tient = but ? 2.2 : 0.3, descend = but ? 4.5 : 1.3;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pic, t + monte);
    g.gain.setValueAtTime(pic, t + monte + tient);
    g.gain.exponentialRampToValueAtTime(0.001, t + monte + tient + descend);
    src.connect(bp).connect(g).connect(maitre);
    src.start(t); src.stop(t + monte + tient + descend + 0.1);
    if (but && foule) {                                   // la rumeur reste plus forte ensuite
      foule.g.gain.cancelScheduledValues(t);
      foule.g.gain.setTargetAtTime(0.34, t + 0.3, 1.5);
    }
  }

  /** Tension pendant le vol : la rumeur monte, puis redescend. */
  function tension(on) {
    if (!foule) return;
    const t = t0();
    foule.g.gain.cancelScheduledValues(t);
    foule.g.gain.setTargetAtTime(on ? 0.32 : 0.22, t, on ? 0.25 : 0.8);
    foule.bp.frequency.setTargetAtTime(on ? 700 : 520, t, 0.4);
  }

  function couper(muet) {
    actif = !muet;
    if (maitre) maitre.gain.setTargetAtTime(actif ? 0.9 : 0, t0(), 0.05);
  }

  return { demarrer, sifflet, frappe, poteau, clameur, tension, couper, get actif() { return actif; }, get pret() { return !!ctx; } };
}
