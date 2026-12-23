# ÉvalEPS – guide pour Claude Code

Application web (PWA) pour les enseignants d'EPS : préparer, conduire et exploiter les évaluations, sur ordinateur, tablette et téléphone, y compris hors connexion au gymnase. Interface, code, commentaires et messages de commit en **français**.

## Règles impératives

### 1. Ne jamais casser l'interface existante

- Changer seulement ce qui est demandé. Pas de refonte, de renommage de classe CSS ni de déplacement de bouton « au passage ».
- Réutiliser l'existant avant de créer : classes de `src/styles.css` (`.btn`, `.carte`, `.pile`, `.grille`, `.champ`, `.message`, `.vide`, `.badge`, `.fenetre-maj` + `.carte-maj`), `<Icone nom="…" />`, `<Toast>`, `<Onglets>`. Pas de bibliothèque d'interface ni d'emoji à la place des icônes.
- `src/styles.css` est global et certains sélecteurs y sont définis deux fois (base, puis habillage plus bas) : chercher toutes les occurrences avant de modifier une règle, et vérifier les autres pages qui l'utilisent.
- Garder ce qui sert sur le terrain : boutons d'au moins 48 px de haut, `env(safe-area-inset-*)` (iPhone installé), pas de bandeau dans un outil ouvert ni pendant une saisie.
- Garder les routes de `src/App.jsx` et les attributs `data-*` (repères des vérifications automatiques).
- Vérifier tout changement visible dans un navigateur, en téléphone (moins de 700 px), tablette et ordinateur (900 px et plus : barre latérale à la place des onglets du bas), sans erreur dans la console.

### 2. Ne jamais exposer de clé secrète côté client

- Tout le code est livré au navigateur et le dépôt est public : aucune clé, aucun jeton, aucun mot de passe dans le code, les tests, la documentation, les commits ou `public/`.
- Une variable `VITE_*` n'est **pas** secrète : Vite l'écrit en clair dans `dist/`.
- Supabase : seules l'adresse du projet et la clé « anon public » sont admises. L'enseignant les saisit dans « Mon compte » ; elles restent dans le `localStorage` de son appareil. Jamais la clé `service_role`, une clé secrète ni le mot de passe de la base, même temporairement. `lib/synchroDirect.js` refuse les clés secrètes reconnaissables (`estCleSecrete`) : ne pas retirer ce contrôle.
- Un service qui exige une clé secrète passe par un serveur. Il n'y en a pas aujourd'hui : le signaler et demander, ne pas contourner.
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
  fileSynchro.js      file d'attente hors connexion (IndexedDB)
  sauvegarde.js       fichier de sauvegarde, chiffrement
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
3. Changement visible vérifié dans un navigateur.
4. `docs/modele-donnees.md` et `LISEZMOI.md` à jour si le modèle ou une fonction change ; `src/pages/Aide.jsx` si l'usage change pour l'enseignant.

Détails : `LISEZMOI.md` (fonctions, règles de calcul), `docs/modele-donnees.md` (entités et champs), `docs/migration.md` (passage à un serveur).
