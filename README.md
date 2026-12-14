# Charybde Kolors

Application Android de gestion de peinture de figurines et d'impression résine.
Design dérivé du design system **Remora** (fond bleu-noir, hairlines, panneaux carrés,
IBM Plex Sans + JetBrains Mono), accent **turquoise** `#22D8E6`.

## Fonctionnalités

**Pipette**
- Import depuis la galerie ou l'appareil photo, pipette avec **loupe** (15×15 px),
  zoom au pincement, déplacement pixel par pixel, moyenne 1×1 à 9×9.
- Vue en niveaux de gris pour lire les **valeurs** de l'image.
- Extraction automatique de la **palette** dominante (k-means en Lab).
- **Relevé** : plusieurs couleurs nommées par zone (cape, peau…).

**Correspondances & recettes en gouttes**
- Peinture seule la plus proche (ΔE2000) et **mélanges de 2 ou 3 peintures**
  exprimés en gouttes (ex. 3× Sapphire Blue + 2× Underdark Indigo).
- Mélange simulé par modèle spectral **Kubelka-Munk** (spectral.js).
- Filtres : ma collection / tout le catalogue, marques, types (opaque, air, contrast…),
  peintures et gouttes max. Les peintures non possédées sont marquées « à acheter ».
- Fiche recette : méthode, **ombres & lumières** dérivées, enregistrement par projet,
  ajout des manquantes à la liste de courses.

**Bibliothèque** — 4 992 références, filtrables par gamme réelle (SoFlat, 3rd Gen, Quick Gen…) : Citadel, The Army Painter, AK Interactive, Vallejo,
Golden (dont les 60 SoFlat), Kimera Kolors, Kaleido ColorWorks, Pro Acryl, Scale75,
Green Stuff World, Reaper, P3, Turbo Dork.
- Statuts possédée / presque vide / envie, notes, **mode inventaire** (cochage rapide).
- **Équivalences** inter-marques, ou dans ta collection uniquement.
- **Calibration** d'une peinture depuis une photo de ta propre goutte séchée, ou saisie hex.
- Peintures personnalisées.

**Atelier de mélange** — roue chromatique (teinte × saturation) avec ta collection,
pistes de mélange (lumières, lumières chaudes, ombres colorées/froides, ton cassé,
intensifier, réchauffer/refroidir), harmonies reliées à tes peintures, **couverture** de ta
collection (teintes atteignables seules ou à 2) et **suggestions d'achat** classées par
nombre de teintes débloquées.

**Sets** — packs fabricant (Golden SoFlat Pop/Zing, AK 3rd Gen 116xx, AK Quick Gen 175xx…) :
ajout du set entier à la collection / aux envies / aux courses, ou peinture par peinture.

**Toxicité** — pigments à risque signalés (cadmium, cobalt, nickel, chrome… sur les gammes
artistes Golden), marquage manuel possible, option pour les exclure des mélanges.

**Projets** — étapes Impression → Nettoyage → Cure → Ébavurage → Sous-couche →
Peinture → Vernis → Soclage → Terminé, photos, recettes liées, notes, historique.

**Impression 3D** — journal (résine, profil, ml, durée, température, réussite / cause
d'échec), stats et causes d'échec, stock de **résines** décompté à chaque impression
(coût au litre), **profils d'exposition**, **minuteurs** (lavage IPA, cure UV, séchages)
avec notification.

**Plus** — liste de courses (partageable), recettes, harmonies de couleurs,
thème clair/sombre, sauvegarde/restauration JSON (photos incluses).

Tout est stocké localement sur le téléphone, sans compte.

## Obtenir l'APK

### Option 1 — GitHub Actions (rien à installer)
1. Secrets du repo (*Settings → Secrets and variables → Actions*) :
   `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
2. Chaque push sur `main` produit un **APK signé** (artefact du run, onglet *Actions*).
3. Release : `git tag v1.1.0 && git push --tags` → l'APK est attaché à la Release.

Le `versionCode` augmente à chaque run : les nouvelles versions s'installent **par-dessus**
l'ancienne, sans perdre les données. Garde le keystore et son mot de passe en lieu sûr :
sans eux, plus aucune mise à jour possible. Sans secrets, le CI produit un APK debug.

### Option 2 — en local (Android Studio / SDK 36, JDK 21)
```bash
npm ci
npm run android:apk          # build web + cap sync + gradlew assembleDebug
# APK : android/app/build/outputs/apk/debug/app-debug.apk
```
Ou `npx cap open android` pour ouvrir dans Android Studio.

Installe l'APK sur le téléphone (autoriser les sources inconnues).

## Développement
```bash
npm run dev        # http://localhost:5173, tester en mode mobile du navigateur
npm run typecheck
```
Base de peintures : `scripts/build-paints.py` régénère `src/data/paints.json` depuis
le dépôt [miniature-paints](https://github.com/Arcturus5404/miniature-paints).

## Limites connues
- Les hex des catalogues viennent de nuanciers publics ; **Kaleido** est estimé
  (badge « hex estimé »). Calibre tes pots les plus utilisés.
- Un hex ne dit rien du fini, de la transparence (contrast, lavis) ni des métalliques :
  par défaut seuls les opaques entrent dans les mélanges.
- Golden SoFlat : 40 teintes présentes dans la source.

## Licences
Code : MIT. Données couleurs : miniature-paints © Rick Fleuren (MIT).
spectral.js © Ronald van Wijnen (MIT). Polices : SIL OFL. Icônes : Lucide (ISC).
