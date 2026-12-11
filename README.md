# messi

Projet personnel d'entraînement (non officiel) : hommage à Lionel Messi.
HTML, CSS, JS, GSAP, Lenis, Three.js.

## Page 404 : coup franc

`404.html` est un mini-jeu en Three.js 0.170 : un coup franc au Camp Nou, avec
un mur de 4 joueurs et un gardien. Le ballon se tire au geste, à la souris ou
au doigt, et on ne revient sur le site qu'en marquant. Sans WebGL, la page
affiche un simple lien vers l'accueil. La physique, la lecture du geste, le
mur et le gardien sont dans `js/coupfranc/`, en modules purs testés sous Node :

```sh
node --test "tests/**/*.test.mjs"
```

Test de bout en bout (Playwright + Chromium, serveur local lancé) :

```sh
python3 -m http.server 8404 &
node tests/e2e/404.e2e.cjs http://localhost:8404
```

Pour remplacer le mannequin par des personnages Mixamo : `docs/personnages-mixamo.md`.
