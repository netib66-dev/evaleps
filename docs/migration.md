# Migration vers un back-end

Seul `lib/accesDonnees.js` sait où sont les données. Pour passer de localStorage à Base44, Supabase, Firebase ou une API maison, réécrivez ce fichier en gardant les mêmes signatures. Les écrans, les calculs (`bareme.js`, `statistiques.js`…) et les services ne changent pas.

## Fonctions à réimplémenter

| Fonction | Rôle |
|---|---|
| `utilisateurCourant()` | utilisateur connecté (`{ id, email, nom, role }`) ou `null` ; synchrone (mettre en cache après connexion) |
| `connexion(email, nom)` / `deconnexion()` | à remplacer par l’authentification du back-end |
| `comptesDemo()` | à supprimer (ou renvoyer `[]`) en production |
| `lister(entite, filtre)` | enregistrements visibles ; `filtre` : `{ champ: valeur }` ou `{ champ: [valeurs] }` (égalité ou appartenance) |
| `lire(entite, id)` | un enregistrement ou `null` |
| `creer(entite, donnees)` / `creerPlusieurs(entite, liste)` | ajoute `id`, `dateCreation`, `enseignantId` |
| `modifier(entite, id, modifications)` | mise à jour partielle, renvoie l’enregistrement complet |
| `supprimer(entite, id)` | suppression ; inscrire l’action au Journal |
| `enregistrerParCle(entite, champsCle, donnees)` | créer ou mettre à jour l’enregistrement qui a les mêmes valeurs pour `champsCle` (idéalement une contrainte d’unicité côté serveur) |
| `journaliser(action, entite, entiteId, details)` | ajoute une ligne au Journal |
| `abonner(fn)` | appelle `fn(entite)` à chaque changement (temps réel du back-end, ou après chaque écriture) |
| `reinitialiserDemo()`, `exporterTout()` | facultatives |

## Droits d’accès

`lib/droits.js` décrit les règles (fonction `autorise`). En local, `accesDonnees.js` les applique avant chaque opération. Sur un serveur, il faut les appliquer **côté serveur** : règles RLS de Base44 ou de Supabase, règles de sécurité Firebase, ou contrôles dans l’API. Gardez `droits.js` comme référence et pour l’affichage.

## Correspondances

- **Base44** : une entité Base44 par entité du modèle, mêmes noms de champs ; `lister` → `base44.entities.X.filter(filtre)` ; règles RLS à partir de `droits.js` ; le rôle dans le champ `role` de l’utilisateur.
- **Supabase** : une table par entité, champs JSON en `jsonb` (`bareme`, `copieCriteres`, `scoresCompetences`, `eleveIds`, partages) ; politiques RLS ; `abonner` via les canaux Realtime.
- **Firebase** : une collection par entité ; règles de sécurité ; `abonner` via `onSnapshot`.

## Données

`exporterTout()` (disponible dans `accesDonnees.js`) renvoie toutes les données visibles, entité par entité, pour les réimporter dans le nouveau back-end.

## File hors ligne

`lib/fileSynchro.js` ne dépend pas du back-end : il appelle `serviceResultats` qui appelle `accesDonnees`. Grâce à `idClient` et à `enregistrerParCle`, un envoi répété ne crée pas de doublon.
