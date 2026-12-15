---
name: build-release
description: Prépare et lance un build de production Android de mavy avec EAS. Relit les commits depuis le dernier build, ajoute les changements importants en tête de src/constants/changelog.json avec la nouvelle version (mineure par défaut, patch ou majeure sur demande), committe et tague, puis lance `eas build --profile production`. Utiliser dès que l'utilisateur veut builder, livrer, sortir une version, faire une release ou un APK de l'app, ou tape "/build-release", "/build-release patch", "/build-release majeure", même s'il ne mentionne pas le changelog.
---

# build-release

Sort une nouvelle version de mavy : changelog → commit + tag → build EAS production.

## Argument

`$1` = le niveau d'incrément, optionnel :

| Argument (FR ou EN)          | Effet sur `1.2.3` |
|------------------------------|-------------------|
| *(rien)*, `minor`, `mineure` | `1.3.0`           |
| `patch`, `correctif`         | `1.2.4`           |
| `major`, `majeure`           | `2.0.0`           |

Un argument qui n'est aucun de ceux-là (par ex. un numéro précis comme `1.5.0`) : utilise-le
tel quel s'il est plus grand que la version actuelle, sinon demande.

## Comment la version circule dans ce projet

- `src/constants/changelog.json` est la **seule source** de la version : `app.config.js` lit
  `changelog[0].version`, et la page « À propos » affiche ce même fichier. Ajouter une entrée
  en tête suffit donc à changer la version de l'app. Ne touche pas à `package.json` (sa
  `version` n'est pas utilisée).
- Le numéro de build Android (`versionCode`) est géré par EAS (`appVersionSource: remote`,
  `autoIncrement: true`) : rien à faire de ce côté.

## Procédure

### 1. Vérifier que le dépôt est propre

```bash
git status --porcelain
```

EAS envoie l'arbre de travail tel quel mais associe le build au commit `HEAD`. Des changements
non committés partiraient donc dans l'APK sans apparaître dans le tag ni dans le prochain
calcul « depuis le dernier build ». S'il y en a, arrête-toi et demande à l'utilisateur de les
committer ou de les mettre de côté.

### 2. Trouver le dernier build

Dans l'ordre :

1. **Le dernier tag de version**, s'il en existe :
   `git describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null`
   Chaque passage de ce skill en pose un, c'est la référence normale.
2. **Sinon, le dernier build EAS terminé** (tous profils), qui enregistre son commit :
   ```bash
   eas build:list --platform android --status finished --limit 1 --json --non-interactive
   ```
   Prends `gitCommitHash`, et note `appVersion` (utile à l'étape 4).

Si aucune des deux ne donne de résultat, demande à l'utilisateur depuis quel commit partir.

### 3. Lire les commits depuis ce build

```bash
git log <ref>..HEAD --no-merges --format='%h %s%n%b'
```

Pour un message trop vague (« various fixes », « ui update »…), regarde le diff
(`git show --stat <hash>`, puis le code si besoin) plutôt que de deviner.

S'il n'y a **aucun** commit, dis-le et demande si l'utilisateur veut quand même rebuilder la
même version (dans ce cas, pas de nouvelle entrée ni de tag : passe directement à l'étape 7).

### 4. Détecter une entrée déjà préparée mais pas encore buildée

Il arrive que l'entrée en tête de `changelog.json` ait été écrite à la main avant le build.
Elle est **en attente** si aucun tag `v<sa version>` n'existe
(`git tag -l "v<version>"`) **et**, quand la référence vient d'EAS, si elle est plus grande que
l'`appVersion` du dernier build.

- Entrée en attente → ne crée pas de nouvelle version : complète cette entrée avec les
  changements qui n'y figurent pas encore, et mets sa date à jour. Incrémenter par-dessus
  sauterait une version jamais sortie. Signale-le à l'utilisateur dans le récapitulatif.
- Sinon → calcule la nouvelle version à partir de `changelog[0].version` et de l'argument.

### 5. Écrire l'entrée du changelog

Ajoute en tête du tableau (ou complète l'entrée en attente) :

```json
{
  "version": "1.3.0",
  "date": "AAAA-MM-JJ",
  "changes": [
    "…"
  ]
}
```

`date` = date du jour. Garde l'indentation à 2 espaces du fichier.

Ce texte s'affiche tel quel dans la page « À propos » de l'app : il s'adresse à l'utilisateur
de l'app, pas au développeur. D'où ces règles :

- **En français**, une phrase courte par changement, sans point final, dans le ton des entrées
  existantes (lis-les avant d'écrire). Les commits sont souvent en anglais : traduis le sens,
  pas les mots.
- **Ce qui se voit ou se ressent** : fonctionnalités, changements de comportement, bugs
  corrigés que l'utilisateur pouvait rencontrer, montée de version d'Expo.
- **Laisse de côté** le refactoring, le code mort, la doc, les tests, les références d'audit
  (`#aud-…`), les commits de merge, les explorations abandonnées (seul le résultat final
  compte : 10 commits d'essais de logo = « Nouvelle icône d'application »).
- **Regroupe** plusieurs commits sur un même sujet en une seule ligne.
- Aucun nom de fichier, de fonction ou de hash.

Exemple — commits :
```
d5820f8 Allow to delete actions with entries
11efc1c Remove dead code #aud-10 #aud-20
cec5ae0 some doc #aud-6 #aud-30
acb5c65 fix(rappels): demander la permission de notification sur Android 13+
```
Entrée :
```json
"changes": [
  "Une action peut être supprimée même si elle a déjà des entrées",
  "La permission de notification est demandée sur Android 13+"
]
```

Si rien n'a d'importance pour l'utilisateur (que du refactoring, par exemple), mets une seule
ligne honnête comme « Améliorations internes et corrections mineures ».

### 6. Committer et taguer

Vérifie que le JSON est toujours valide :
`node -e "require('./src/constants/changelog.json')"`

Puis :

```bash
git add src/constants/changelog.json
git commit -m "Release <version>"   # + les lignes d'attribution demandées dans la session
git tag -a "v<version>" -m "Release <version>"
git push && git push origin "v<version>"
```

Pousse le commit et le tag sans demander : l'utilisateur l'a autorisé une fois pour toutes
pour ce skill. Si le push échoue (rejet, branche en retard…), montre l'erreur et continue
quand même vers le build : EAS build depuis le dépôt local, le push pourra être refait ensuite.

### 7. Rappel des migrations

Si des commits de la plage touchent `migrations/` (`git diff --stat <ref>..HEAD -- migrations/`),
le build de production va tourner sur la base prod : rappelle à l'utilisateur
`npm run migration:prod up` (sans `up`, `geni` affiche juste l'aide) et **demande** s'il faut le lancer avant le build. Ne le lance pas
de toi-même, c'est la base de production.

### 8. Lancer le build

```bash
eas build --platform android --profile production --non-interactive --no-wait
```

`--no-wait` rend la main dès que le build est en file (il dure souvent 20 à 40 min avec
l'attente) ; la commande affiche l'URL de la page du build. Si la commande échoue (non
connecté, variable d'environnement manquante…), montre l'erreur : le commit et le tag sont
déjà posés, l'utilisateur pourra relancer la même commande sans repasser par le changelog.

### 9. Récapitulatif

Termine par :

- la version (`1.2.0 → 1.3.0`, ou « entrée 1.3.0 complétée » si elle était en attente)
- l'entrée ajoutée au changelog
- les commits écartés, en une ligne (pour que l'utilisateur voie ce qui n'a pas été retenu)
- l'URL du build EAS
- le résultat du push (ou l'erreur et la commande à relancer : `git push && git push origin v<version>`)
