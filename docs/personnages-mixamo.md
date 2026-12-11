# Remplacer le mannequin par des personnages Mixamo

La page 404 (coup franc) affiche pour l'instant le mannequin **Xbot** fourni par
Three.js (`assets/3d/joueurs/xbot.glb`), avec les tenues peintes par le code.
Ce guide explique comment le remplacer par vos personnages Mixamo, sans toucher
à la physique, au mur ni au gardien.

## 1. Ce qu'il faut télécharger sur mixamo.com

Deux personnages : un pour le **mur** (le même modèle sert aux 4 joueurs) et un
pour le **gardien**. Pour chacun, il faut le personnage et ses animations.

| Rôle | Animation Mixamo conseillée | Nom à donner au clip | Réglages Mixamo |
|---|---|---|---|
| mur et gardien | *Breathing Idle* (ou *Goalkeeper Idle* pour le gardien) | `Idle` | — |
| mur | *Jump* (saut sur place) | `Jump` | **In Place** coché |
| gardien | *Goalkeeper Diving Save* | `Dive_Left` | **In Place** coché |
| gardien | la même, avec **Mirror** coché | `Dive_Right` | **In Place** coché |

Format de téléchargement :

- **le personnage** : *FBX Binary*, **With Skin**, pose T (*T-Pose*) ;
- **chaque animation** : *FBX Binary*, **Without Skin**, 30 images/s.

Les noms de clips reconnus sont listés dans `js/coupfranc404.js`
(constante `CLIPS`). Les noms d'origine de Mixamo (`Breathing Idle`,
`Goalkeeper Idle`…) sont acceptés aussi. Un clip manquant n'est pas une erreur :
le mouvement procédural actuel prend le relais (saut du mur, plongeon du gardien).

## 2. Assembler un fichier .glb par personnage (Blender)

Three.js charge du glTF binaire (`.glb`), pas du FBX.

1. Blender → *File › Import › FBX* : importer le personnage (*With Skin*).
   Dans les options d'import, décocher *Automatic Bone Orientation*.
2. Importer chaque FBX d'animation de la même façon. Chacun crée une armature
   avec une *Action* : dans l'*Action Editor* (Dope Sheet), assigner cette
   action à l'armature du personnage, la renommer (`Idle`, `Jump`,
   `Dive_Left`…), cliquer sur *Push Down*, puis supprimer l'armature importée.
3. *File › Export › glTF 2.0* :
   - Format : **glTF Binary (.glb)** ;
   - *Include* : cocher *Selected Objects* (personnage + armature) ;
   - *Transform* : **+Y Up** ;
   - *Animation* : cocher *Animation*, mode **Actions** (ou *NLA Tracks*),
     décocher *Always Sample Animations* si le fichier est lourd.
4. Vérifier le fichier dans https://gltf-viewer.donmccurdy.com : le personnage
   doit être debout, face à vous, et chaque clip doit apparaître dans la liste.

Alternative sans Blender : l'outil en ligne de commande **FBX2glTF**
(`FBX2glTF --binary personnage.fbx`), puis fusion des animations avec
`gltf-transform merge`.

## 3. Alléger pour l'iPad

Visez **moins de 5 Mo par fichier** et des textures de 1024 px au plus :

```sh
npx @gltf-transform/cli resize gardien.glb gardien.glb --width 1024 --height 1024
npx @gltf-transform/cli dedup gardien.glb gardien.glb
npx @gltf-transform/cli prune gardien.glb gardien.glb
```

N'utilisez pas la compression Draco ou Meshopt : la page ne charge pas leurs
décodeurs.

## 4. Brancher les fichiers

1. Copier les fichiers dans `assets/3d/joueurs/`, par exemple `mur.glb` et
   `gardien.glb`.
2. Dans `js/coupfranc404.js`, modifier la constante `PERSONNAGES` :

```js
const PERSONNAGES = {
  mur: { fichier: "/assets/3d/joueurs/mur.glb", peindre: false, taille: 1.8 },
  gardien: { fichier: "/assets/3d/joueurs/gardien.glb", peindre: false, taille: 1.9 },
};
```

- `fichier` : chemin du `.glb`.
- `peindre` : `false` garde les textures du personnage Mixamo (déjà en maillot
  rouge ou jaune). Avec `true`, le code repeint le personnage par zones du corps
  (maillot, short, chaussettes, peau) aux couleurs de `TENUES` : utile pour un
  personnage neutre, à condition que sa pose de liaison soit la pose T.
- `taille` : hauteur en mètres ; le code met le personnage à l'échelle d'après
  ses os (`mixamorig:HeadTop_End`, `mixamorig:Hips`).

Les noms d'os doivent rester ceux de Mixamo (`mixamorig:…`) : le code s'en sert
pour l'échelle, le pivot aux hanches du plongeon et les bras levés du mode
procédural.

**Pas de logo :** choisissez des personnages sans écusson ni sponsor, ou
repeignez leurs textures (ou gardez `peindre: true`).

## 5. Ce que fait le code avec les clips

- **Attente** : `Idle` tourne en boucle, décalé d'un joueur à l'autre.
- **Mur** : à la frappe (+ 0,12 s), `Jump` est joué une fois, accéléré pour durer
  0,75 s. Les collisions suivent toujours le saut calculé par `js/coupfranc/mur.js`
  (32 cm) : choisissez un saut d'amplitude comparable.
- **Gardien** : `Dive_Left` ou `Dive_Right` selon le côté, joué une fois et calé
  pour que l'extension corresponde au calcul du plongeon. Le déplacement des
  hanches (latéral et vertical) vient toujours de `js/coupfranc/gardien.js`,
  d'où le réglage **In Place**. Le roulis et les bras viennent alors du clip, et
  le code ne les force plus.
- Après chaque tir, tout revient à `Idle` en fondu.

La difficulté (environ un tir bien placé sur trois qui rentre) ne dépend pas
des modèles : elle est réglée dans `js/coupfranc/gardien.js` et vérifiée par
`node --test "tests/**/*.test.mjs"`.

## 6. Vérifier

```sh
python3 -m http.server 8000
```

Ouvrir http://localhost:8000/404.html?fps, puis tirer :

- les 4 joueurs du mur et le gardien respirent ;
- le mur saute à la frappe ;
- le gardien plonge du bon côté ;
- l'affichage reste à 50–60 images/s sur l'iPad.

`404.html?debug` expose `window.__cf` dans la console, avec par exemple
`__cf.tirer({ vitesse: 27, angle: 0.02, elevation: 0.36, effet: 0.9 })` pour
rejouer un tir précis.
