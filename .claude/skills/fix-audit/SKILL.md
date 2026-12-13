---
name: fix-audit
description: Corrige un ou plusieurs points du rapport d'audit AUDIT.md, identifiés par leur numéro, consigne les problèmes voisins découverts en chemin comme nouveaux items, puis coche la case correspondante. Utiliser quand l'utilisateur tape "/fix-audit 4", "/fix-audit 1,2,3", "corrige le point 12 de l'audit", ou demande de traiter un item du fichier d'audit.
---

# fix-audit

Corrige le(s) point(s) du rapport `AUDIT.md` désigné(s) par leur numéro, puis coche la case.

## Argument

`$1` = un ou plusieurs numéros d'items : `4`, `1,2,3`, `1 2 3`, ou `1-4`.

Si aucun numéro n'est fourni, lis `AUDIT.md`, liste les items non cochés avec leur
numéro et leur titre, et demande à l'utilisateur lequel traiter. N'en choisis pas un toi-même.

## Procédure

### 1. Lire le rapport

Lis `AUDIT.md` à la racine du projet.

Si le fichier n'existe pas, dis-le et arrête-toi — ne devine pas le contenu et ne recrée
pas le rapport.

### 2. Localiser l'item

Chaque item a la forme :

```markdown
### [ ] 4. Requêtes N+1 au chargement d'une catégorie — **PERF**
`src/screens/CategoryScreen.js:198`
...description, symptôme, fix suggéré...
```

Repère le bloc dont le numéro correspond, jusqu'au `---` ou au `###` suivant.

Cas particuliers, à traiter avant toute modification de code :

- **Numéro introuvable** → signale-le et arrête-toi.
- **Déjà coché `[x]`** → signale-le, et demande confirmation avant de refaire le travail.
- **Plusieurs numéros demandés** → traite-les dans l'ordre croissant, un par un,
  en appliquant toute la procédure à chacun.

### 3. Vérifier avant de corriger

Le rapport a été écrit à un instant donné : le code a pu changer depuis.

Lis le ou les fichiers cités dans l'item. Confirme que le problème décrit est **toujours
présent** et que les numéros de ligne correspondent encore. Les numéros de ligne du
rapport sont des indices, pas des ancres fiables — retrouve le code par son contenu.

Si le problème n'existe plus, ne modifie rien : coche la case (étape 5), note dans ton
compte rendu que l'item était déjà résolu, et explique ce que tu as constaté.

### 4. Corriger

Applique la correction. Le rapport propose souvent un fix sous **Fix :** — c'est une
piste de départ, pas une contrainte. Si tu vois mieux après avoir lu le code réel,
suis ton jugement et explique l'écart dans ton compte rendu.

Règles à respecter :

- **Reste dans le périmètre de l'item.** Si tu repères un autre problème en chemin,
  ne le corrige pas au passage : ajoute-le au rapport (étape 5).
- **Épouse le style du code environnant** : l'app est en français (messages
  utilisateur, commentaires), en JavaScript sans TypeScript, avec `StyleSheet.create`
  et les tokens de `src/constants/theme.js`. Pas de hardcoding de couleurs ou d'espacements.
- **Ne committe rien.** L'utilisateur relit et committe lui-même.
- Si l'item est ambigu ou plus profond qu'annoncé (ex. #6 le token Turso, #17 le mode
  hors-ligne), n'improvise pas une refonte : expose les options et demande à
  l'utilisateur de trancher avant d'écrire du code.

### 5. Consigner les problèmes voisins découverts

Corriger un item fait souvent découvrir autre chose. Ces trouvailles ont plus de valeur
que l'audit initial : elles viennent d'une lecture en profondeur, pas d'un survol.

Ajoute au rapport tout problème qui vaut d'être traité un jour, en respectant ces
critères :

- **Un vrai problème**, constaté dans le code — pas une préférence de style, pas un
  « on pourrait aussi ». Si tu hésites, ne l'ajoute pas.
- **Hors du périmètre de l'item en cours.** Ce qui fait partie intégrante de la
  correction se corrige, ne se consigne pas.
- **Pas un doublon.** Relis les items existants, cochés comme non cochés, avant
  d'écrire. Si le sujet recoupe un item existant, enrichis-le plutôt que d'en créer un.

Écris le nouvel item dans la section qui convient (🐛 Bugs / ✨ Features / 🎨 UI-UX),
**à la fin de cette section**, en respectant le format existant : numéro suivant
disponible (au-delà du plus grand numéro du fichier, toutes sections confondues, pour
que les numéros restent stables), case `[ ]`, chemin `fichier:ligne`, description du
symptôme, et une ligne **Fix :** quand la piste est claire.

Ajoute la mention `*(découvert en traitant #N)*` sous le titre, pour garder la trace de
l'origine.

Ne renumérote jamais les items existants : l'utilisateur les désigne par leur numéro
d'un prompt à l'autre.

### 6. Cocher la case

Une fois la correction faite, remplace `### [ ] N.` par `### [x] N.` pour cet item —
uniquement la case de l'item traité, sans toucher au reste du rapport.

Si le travail est resté **partiel** (bloqué, ou en attente d'une décision de
l'utilisateur), laisse la case décochée et dis pourquoi.

### 7. Rendre compte

En quelques lignes :

- ce qui a été changé, avec les chemins `fichier:ligne`
- l'écart éventuel avec le fix suggéré dans le rapport, et pourquoi
- ce qui reste à vérifier à la main (l'app se teste sur appareil : beaucoup de
  corrections d'UI ne sont pas vérifiables autrement)
- les items ajoutés au rapport à l'étape 5, avec leur numéro et une phrase de résumé,
  pour que l'utilisateur puisse décider d'en traiter un tout de suite

Ne relance pas l'app pour vérifier sauf si l'utilisateur le demande.
