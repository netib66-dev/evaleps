# ÉvalEPS – guide pour Claude Code

Application web (PWA) pour les enseignants d'EPS : préparer, conduire et exploiter les évaluations, sur ordinateur, tablette et téléphone, y compris hors connexion au gymnase. Interface, code, commentaires et messages de commit en **français**.

**Aujourd'hui** : application web React 19, React Router 7, Vite 8, installable (PWA), publiée sur GitHub Pages.
**Cible** : la même application, emballée pour l'App Store iOS avec **Capacitor**, **sans réécrire l'interface**. La version web reste publiée et doit continuer à fonctionner. Voir « Cible iOS (Capacitor) ».

## Règles impératives

### 1. Ne jamais casser l'interface existante

- Changer seulement ce qui est demandé. Pas de refonte, de renommage de classe CSS ni de déplacement de bouton « au passage ».
- Réutiliser l'existant avant de créer : classes de `src/styles.css` (`.btn`, `.carte`, `.pile`, `.grille`, `.champ`, `.message`, `.vide`, `.badge`, `.fenetre-maj` + `.carte-maj`), `<Icone nom="…" />`, `<Toast>`, `<Onglets>`. Pas de bibliothèque d'interface ni d'emoji à la place des icônes.
- `src/styles.css` est global et certains sélecteurs y sont définis deux fois (base, puis habillage plus bas) : chercher toutes les occurrences avant de modifier une règle, et vérifier les autres pages qui l'utilisent.
- Garder ce qui sert sur le terrain : boutons d'au moins 48 px de haut, pas de bandeau dans un outil ouvert ni pendant une saisie.
- Garder les routes de `src/App.jsx` et les attributs `data-*` (repères des vérifications automatiques).
- Vérifier tout changement visible dans un navigateur, en téléphone (moins de 700 px), tablette et ordinateur (900 px et plus : barre latérale à la place des onglets du bas), sans erreur dans la console.

### 2. Ne jamais exposer de clé secrète côté client

- Tout le code est livré au navigateur et le dépôt est public : aucune clé, aucun jeton, aucun mot de passe dans le code, les tests, la documentation, les commits ou `public/`.
- Une variable `VITE_*` n'est **pas** secrète : Vite l'écrit en clair dans `dist/`.
- Supabase : seules l'adresse du projet et la clé « anon public » sont admises. L'enseignant les saisit dans « Mon compte » ; elles restent dans le `localStorage` de son appareil. Jamais la clé `service_role`, une clé secrète ni le mot de passe de la base, même temporairement. `lib/synchroDirect.js` refuse les clés secrètes reconnaissables (`estCleSecrete`) : ne pas retirer ce contrôle.
- Application iOS : son contenu se lit aussi facilement que celui du site. Même règle, et jamais dans le dépôt : certificats et clés de signature Apple (`.p8`, `.p12`, `.mobileprovision`), clés App Store Connect.
- Un service qui exige une clé secrète passe par un serveur. Il n'y en a pas aujourd'hui : le signaler et demander, ne pas contourner.
- Les fichiers `.env*` sont ignorés par Git (sauf `.env.example`, sans vraie valeur) : garder ces lignes de `.gitignore`.
- Les codes de verrouillage ne sont jamais gardés en clair (`lib/codeVerrou.js`), et rien de sensible ne va dans `console.log`.

### 3. Toujours gérer le chargement et les erreurs

Chaque lecture ou action asynchrone prévoit quatre états : chargement, erreur, vide, données.

```jsx
const { donnees: classes, chargement, erreur } = useListe('Classe', { archivee: false });
const { erreur: erreurAction, enCours, executer } = useAction();

if (chargement) return <p className="muet" role="status">Chargement…</p>;
if (erreur) return <div className="message erreur" role="alert">{erreur}</div>;
if (!classes.length) return <div className="vide">Aucune classe.</div>;
// …
<button className="btn vert" disabled={enCours} onClick={() => executer(enregistrer)}>Enregistrer</button>
{erreurAction && <div className="message erreur" role="alert">{erreurAction}</div>}
```

- Ne jamais afficher « vide » ou « introuvable » tant que `chargement` est vrai.
- Toute écriture passe par `executer` de `useAction`, avec le bouton désactivé pendant `enCours`.
- Message d'erreur en français, compréhensible par un enseignant, avec quoi faire. Pas de `catch` vide, sauf pour une préférence d'affichage sans conséquence.
- Appel réseau : délai maximal et cas hors connexion prévus, comme `rpc()` dans `lib/synchroDirect.js`. Une saisie ne doit jamais être perdue (`lib/fileSynchro.js`).
- `useEnregistrement` renvoie `{ donnee, chargement }`, sans `erreur` : `donnee` vaut `null` si l'enregistrement n'existe pas ou n'est pas accessible.
- Des écrans plus anciens ne respectent pas encore tout cela. Appliquer la règle à ce qu'on écrit ou modifie, sans reprendre les autres écrans sans demande.

### 4. Respecter les zones sûres iOS

Encoche, îlot, barre d'accueil et coins arrondis ne doivent jamais couvrir un texte ni un bouton, en portrait comme en paysage.

- Garder `viewport-fit=cover` et `black-translucent` dans `index.html` : sans eux, `env(safe-area-inset-*)` vaut 0.
- Tout élément collé à un bord (`position: fixed` ou `sticky`, plein écran, fenêtre) **ajoute** la zone sûre à sa marge, sans la remplacer :

```css
padding-top: calc(10px + env(safe-area-inset-top));
bottom: calc(var(--barre) + env(safe-area-inset-bottom));
```

- Une barre `sticky` sous l'en-tête utilise `top: 'var(--sous-entete)'` (défini dans `src/styles.css`, zone sûre comprise), jamais une valeur en pixels.
- Ne pas retirer les zones sûres existantes : `.entete`, `.principal`, `.onglets-bas`, `.lateral`, `.toast`, `.actions-bas`, `.ecran-ouverture`.
- Une seule source de marge : avec Capacitor, ne pas cumuler un réglage natif (`contentInset`, plugin de barre d'état) avec ces règles CSS.

### 5. Ne jamais casser le hors-ligne

L'application sert dans des gymnases sans réseau : tout doit fonctionner en mode avion après une première ouverture en ligne, sauf la synchronisation wifi facultative.

- Aucune ressource chargée depuis Internet (police, script, image, CDN) : tout est dans le dépôt et mis en cache. Un nouveau type de fichier s'ajoute à `globPatterns` dans `vite.config.js` ; un fichier de plus de 3 Mo ne serait pas mis en cache.
- Une saisie est d'abord écrite sur l'appareil (`lib/fileSynchro.js`, IndexedDB), puis traitée. Ne jamais attendre le réseau pour enregistrer ou afficher.
- Garder `registerType: 'prompt'` : la mise à jour attend l'accord de l'enseignant, jamais de rechargement automatique pendant une saisie.
- Ne pas renommer ni vider une clé de stockage (`evaleps:*`) ou une base IndexedDB sans migration.
- Vérifier après tout changement de chargement, de stockage ou de `vite.config.js` : `npm run build`, `npm run preview`, ouvrir, couper le réseau, recharger, faire une saisie.

## Cible iOS (Capacitor)

**État : phases 1 et 2 faites.** Capacitor 9 est installé (`capacitor.config.json`, identifiant `fr.evaleps.app`) et `ios/` est généré (Swift Package Manager, iOS 16 minimum, iPhone et iPad). Copie de sécurité des données, partage des fichiers et adresse des QR codes sont adaptés, et vérifiés dans un navigateur avec le pont Capacitor simulé. Jamais compilé ni essayé sur un vrai appareil : il faut un Mac avec Xcode.

**Reste à faire** (ne pas commencer sans demande explicite) : essai sur un vrai appareil, accord de l'établissement ou du DPO avant de vraies classes, App Store (dont le fichier `PrivacyInfo.xcprivacy` de l'application, demandé par `@capacitor/filesystem`).

- Capacitor 9 demande **Node 24 ou plus**.
- `npm run ios` construit `dist/` puis le copie dans `ios/`. À relancer après chaque modification.
- Ne pas modifier `ios/App/CapApp-SPM/Package.swift` à la main : Capacitor le réécrit.
- `src/outils/natif.js` (`estNatif()`) dit si l'on est dans l'application iOS.

Principes :

- Capacitor affiche le contenu de `dist/` (`webDir: 'dist'`). Mêmes écrans, mêmes composants, mêmes styles : ni React Native, ni second jeu d'écrans.
- `base: './'` et `HashRouter` conviennent à cet emballage : les garder.
- Pas de `server.url` vers le site publié : les fichiers sont embarqués, sinon le hors-ligne est perdu et Apple peut refuser l'application.
- Le code propre à iOS passe par de petits modules à deux versions (web et native), choisis avec `Capacitor.isNativePlatform()`. Aucun appel à Capacitor dans `src/pages/` ni dans les calculs de `lib/`.
- Le dossier `ios/` est versionné, sans les fichiers de signature.

À adapter, sans changer les écrans :

| Sujet | Où | Pourquoi |
|---|---|---|
| Stockage | `lib/copieDurable.js`, `src/natif/demarrer.jsx` | **Fait** : le stockage web reste la source. Dans l'application iOS, chaque changement est recopié dans un fichier (`Library/NoCloud`, hors iCloud), relu avant le premier affichage si iOS a vidé le stockage. Toute clé `localStorage` qui commence par `evaleps` est copiée d'office. |
| Adresse des QR codes | `src/outils/adresse.js` | **Fait** : l'application iOS utilise l'adresse publique du site (`SITE_PUBLIC`). Ne pas lire `window.location` pour une adresse destinée à un autre appareil. |
| Fichiers exportés | `lib/livraison.js`, `src/natif/partage.js` | **Fait** : feuille de partage iOS, puis fichier temporaire supprimé. Tout nouvel export passe par `livrerPdf` ou `partagerFichier`, jamais par `doc.save` seul. |
| Appareil photo | `ScannerQr.jsx` | Texte d'autorisation `NSCameraUsageDescription` obligatoire. |
| Mise à jour, installation | `BandeauMiseAJour.jsx`, `Installer.jsx`, `AvisNouveauLogo.jsx` | **Fait** : masqués dans l'application iOS, l'App Store s'en charge. |
| Service worker | `vite.config.js` | Utile au web seulement ; dans l'application iOS, les fichiers sont déjà embarqués. |

Avant l'envoi à Apple : politique de confidentialité, déclaration des données, accord de l'établissement et du DPO pour de vraies classes, et un essai sur un vrai iPhone et un vrai iPad (encoche, mode avion, appareil photo, partage, reprise des données après mise à jour).

## Données d'élèves (RGPD)

- Uniquement des données fictives dans le dépôt, les tests et les captures.
- Ne jamais ajouter de champ pour l'adresse, le téléphone, les responsables légaux ou un motif médical.
- Le serveur de synchronisation ne reçoit aucun nom : seulement des identifiants et des valeurs. Pas d'outil de mesure d'audience ni de service tiers.
- Les modes démonstration et établissement ont des clés de stockage séparées et ne se mélangent jamais.

## Stack

| Rôle | Outil |
|---|---|
| Interface | React 19 en JavaScript (JSX, sans TypeScript), React Router 7 avec `HashRouter` |
| Construction | Vite 8, `base: './'` |
| Emballage iOS | Capacitor 9 (Node 24 ou plus) |
| PWA | `vite-plugin-pwa` (Workbox), mise à jour déclenchée par l'utilisateur |
| Styles | un seul fichier CSS, `src/styles.css`, avec variables CSS |
| Icônes | `lucide-react`, uniquement via `src/composants/Icone.jsx` |
| Stockage | `localStorage` (données), IndexedDB (file des saisies), `sessionStorage` (session établissement) |
| Exports, QR codes | `xlsx`, `jspdf`, `qrcode`, `@zxing/browser`, chargés à la demande avec `import()` |
| Synchronisation facultative | Supabase, par `fetch` vers les fonctions de `docs/supabase.sql` (pas de SDK) |
| Tests | Vitest, `lib/tests/` |
| Publication | GitHub Actions puis GitHub Pages |

## Commandes

```bash
npm ci
npm run dev       # http://localhost:5173
npm test          # tests unitaires de lib/
npm run build     # dist/
npm run preview   # sert dist/ (nécessaire pour tester la PWA)
```

Pas de linter configuré. Un envoi sur `main` lance les tests, la construction, puis **la mise en ligne** (`.github/workflows/main.yml`) : `npm test` et `npm run build` doivent passer avant.

## Architecture

```
lib/                  logique métier, sans React
  accesDonnees.js     données métier : lecture, écriture, droits, comptes, modes, migrations
  droits.js           règles d'accès (fonctions pures), appliquées par accesDonnees.js
  service*.js         opérations sur plusieurs entités (référentiel, résultats, confidentialité)
  bareme.js, resultats.js, statistiques.js, outils.js…   calculs purs
  modeEleve.js        séances sur tablette, QR codes, import des saisies
  synchroDirect.js    synchronisation wifi (Supabase)
  protectionDonnees.js  demande au navigateur de conserver les données
  fileSynchro.js      file d'attente hors connexion (IndexedDB)
  sauvegarde.js       fichier de sauvegarde, chiffrement
  sauvegardeAuto.js   sauvegarde automatique dans un dossier, rappel
  donneesFictives.js  jeu de démonstration et activités modèles
  tests/              tests Vitest
src/
  main.jsx, App.jsx   démarrage, routes, choix de l'écran d'ouverture
  composants/         Coque.jsx (navigation) et composants partagés
  pages/              un dossier par espace : classes, evaluations, observations, bilans, outils, eleve, admin
  outils/             hooks (useDonnees.js…), formatage, fichiers, sons
  styles.css          tous les styles
public/               icônes, decor/ (bandeaux), outils/ (tuiles), aide/ (captures de l'Aide)
docs/                 modele-donnees.md, migration.md, supabase.sql, logos
```

Sens des dépendances : `src/pages` → `src/composants` et `src/outils` → `lib`. `lib` n'importe jamais `src`.

- **Données** : les écrans passent par les hooks de `src/outils/useDonnees.js`, `lib/accesDonnees.js` ou un `service*.js`, jamais par `localStorage` directement (sauf préférence d'affichage propre à l'appareil).
- **Droits** : vérifiés dans `accesDonnees.js` à chaque lecture et écriture. Masquer un bouton ne suffit pas. Profils : `admin`, `enseignant`, `consultation`.
- **Barème figé** : une évaluation garde sa copie du barème (`copieCriteres`). Modifier ou supprimer l'activité ne change pas les évaluations existantes ; la copie n'est modifiable qu'en brouillon.
- **Données déjà enregistrées** : elles vivent sur les appareils des enseignants. Tout changement de structure demande une migration dans `assurerBase()`, jouée une seule fois, sans perte.
- **Nommage** : français sans accents pour les fichiers, fonctions et champs ; textes affichés avec accents.
- **Fichiers de `public/`** : utiliser `import.meta.env.BASE_URL`, jamais un chemin commençant par `/`.

## Avant de terminer

1. Test ajouté ou adapté pour tout changement dans `lib/`.
2. `npm test` et `npm run build` passent.
3. Changement visible vérifié dans un navigateur, zones sûres comprises ; hors-ligne vérifié si le chargement ou le stockage change.
4. `docs/modele-donnees.md` et `LISEZMOI.md` à jour si le modèle ou une fonction change ; `src/pages/Aide.jsx` si l'usage change pour l'enseignant.

Détails : `LISEZMOI.md` (fonctions, règles de calcul), `docs/modele-donnees.md` (entités et champs), `docs/migration.md` (passage à un serveur).
