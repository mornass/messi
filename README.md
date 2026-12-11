# messi

Projet personnel d'entraînement (non officiel) : hommage à Lionel Messi.
HTML, CSS, JS, GSAP, Lenis, Three.js.

## Page 404 : « Comparaison impossible »

`404.html` met en scène la plus grosse erreur possible : comparer Messi et
Ronaldo. Dans une salle de musée en 3D (Three.js 0.170), les Ballons d'Or
tombent dans une balance dorée (8 contre 5), puis la Coupe du monde arrive
côté Messi : la balance se brise, l'écran plante, « ERREUR 404 — Comparaison
impossible. ». Vient ensuite la question « Qui est le meilleur ? » :
- Ronaldo : écran de bug, puis le bouton s'enfuit ;
- Messi : « Bonne réponse. » et retour à l'accueil.

Sans WebGL, la question s'affiche directement.

- `js/comparaison404.js` : la salle 3D ;
- `js/comparaison/scenario.js` : chronologie et mécanique de la balance ;
- `js/comparaison/question.js` : intro, plantage, question (sans Three.js) ;
- `js/comparaison/son.js` : sons générés en Web Audio.

Tests :

```sh
node --test "tests/**/*.test.mjs"
python3 -m http.server 8404 &
node tests/e2e/404.e2e.cjs http://localhost:8404
```
