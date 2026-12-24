# Modèle de données

Chaque enregistrement a `id`, `dateCreation` et `enseignantId` (propriétaire), ajoutés par `accesDonnees.creer`. `modifieLe` est ajouté à chaque modification.

```
Etablissement 1──n Classe 1──n Eleve
                     │  1──n Groupe (eleveIds)
                     │  1──n Seance 1──n Presence n──1 Eleve
                     │  1──n Evaluation n──1 Activite
                     │          │ 1──n Observation n──1 Eleve, n──1 Critere (dans copieCriteres)
                     │          │ 1──n Resultat    n──1 Eleve
Activite 1──n Competence 1──n Critere
Utilisateur : propriétaire (enseignantId) et partages (partageModificationIds, partageLectureIds)
Journal n──1 Utilisateur
```

| Entité | Champs |
|---|---|
| Utilisateur | email, nom, role (admin, enseignant, consultation) |
| Etablissement | nom, ville, uai |
| Classe | nom, anneeScolaire, niveau (6e, 5e, 4e, 3e, 2nde, 1re, Tle, autre), etablissementId, enseignantId, partageModificationIds[], partageLectureIds[], archivee |
| Eleve | idInterne, idExterne, nom, prenom, sexe (F, M, non_renseigne), classeId, groupeId, aptitude (apte, partielle, inapte), actif |
| Groupe | nom, classeId, eleveIds[], usage |
| Seance | classeId, date, activiteId, evaluationId, notes |
| Presence | seanceId, eleveId, statut (present, absent, dispense, retard), commentaire |
| Activite | nom, champApprentissage (CA1 à CA5), niveau, enseignantId, estModele, outil (facultatif : outil de terrain lié, ex. `orientation` ; repris dans `copieCriteres.activite`) |
| Competence | activiteId, nom, description, poids, ordre |
| Critere | competenceId, libelle, typeSaisie (case, echelle, score, temps, distance, nombre, texte), unite, sens (plus_haut, plus_bas), poids, ordre, bareme (JSON), nbEssais, essaiRetenu (meilleur, dernier, moyenne) |
| Evaluation | nom, activiteId, classeId, dateDebut, dateFin, mode (individuel, collectif), statut (brouillon, en_cours, cloturee), noteMax, pasArrondi, baremesSexues, copieCriteres (JSON), epreuve (facultatif, course au score : lieu, limite en minutes, nbBalises, reference `classe`/`sexe`/`groupe`/`manuel`, usageGroupes, ratioMax, retard `decote`/`plafond`, plafond, pas, minBalises, parcours `{ nom, balises }`, equipes : listes d’ids d’élèves, le rang donne le numéro de fiche) |
| Observation | evaluationId, eleveId, groupeId, critereId, valeur, essai, commentaire, saisieLe, saisiePar, idClient, observateurEleveId, tabletteId, douteuse |
| Resultat | evaluationId, eleveId, note, nonEvaluable, motif, scoresCompetences (JSON), commentaire, calculeLe, verrouille, ajusteManuellement, motifAjustement |
| Journal | utilisateurId, action, entite, entiteId, details, date |

Une Observation est unique pour (evaluationId, eleveId, critereId, essai) : une nouvelle saisie la remplace.

## Format de `bareme`

| typeSaisie | bareme |
|---|---|
| case | `{ points }` |
| echelle | `{ niveaux: [{ libelle, points }] }` |
| score, temps, distance, nombre | `{ mode: "paliers", paliers: [{ de, a, points }], paliersF, paliersM, distinctsFM }` ou `{ mode: "lineaire", min, max, pointsMax, minF, maxF, minM, maxM, distinctsFM }` |
| texte | `{}` (pas de points) |

En mode paliers, `pointsSur` (facultatif) fixe le maximum du critère quand le meilleur palier ne l’atteint pas (ex. natation : contrat de 6 minutes plafonné à 5 points sur 8). Sans lui, le maximum est le meilleur palier.

`ecartAvec` (facultatif, critères numériques) : liste d’ids de critères de la même activité. Le barème s’applique alors à l’écart absolu entre la valeur saisie et la valeur retenue du premier de ces critères qui est rempli (ex. vitesse projetée / vitesse réalisée). Sans valeur de référence, le critère n’est pas compté.

Sur une compétence, `auChoix: true` signifie qu’un seul de ses critères est à remplir (ex. une durée parmi six) : elle est entièrement observée dès qu’un critère l’est, et si plusieurs le sont, le meilleur compte.

En mode linéaire, `min` est la valeur qui donne 0 point et `max` celle qui donne `pointsMax` (pour un temps, `min` est donc le temps le plus lent). Les temps sont stockés en secondes. `paliersF` / `paliersM` (et `minF`… `maxM`) ne servent que si l’évaluation a `baremesSexues`.

## Format de `copieCriteres`

```json
{
  "activite": { "id": "…", "nom": "Demi-fond", "champApprentissage": "CA1" },
  "figeLe": "2026-12-20T10:00:00.000Z",
  "competences": [
    { "id": "…", "nom": "…", "poids": 2, "ordre": 1,
      "criteres": [ { "id": "…", "libelle": "…", "typeSaisie": "temps", "sens": "plus_bas", "poids": 2, "bareme": { }, "nbEssais": 1, "essaiRetenu": "meilleur" } ] }
  ]
}
```

Compétence **efficience** (course au score) : `efficience: { balises, temps, …réglages par défaut }`, où `balises` et `temps` sont les ids de ses deux critères (`bareme.mode` `quotient` : comptés, sans points propres). `bareme.saisie: 'minutes'` fait saisir un temps en minutes et secondes.

Échelle en **niveaux de maîtrise** : chaque entrée de `bareme.niveaux` porte `maitrise` (1 à 4) et ses points ; `bareme.maitrises` contient les quatre descripteurs. La valeur enregistrée reste l’indice dans `niveaux`.

## État des outils de terrain

`evaleps:outils:v1` (démonstration) et `evaleps:etab:outils:v1` (établissement) : `{ [utilisateurId]: { orientation: { parcours, brouillon, course… } } }`. Seulement des identifiants d’élèves, aucun nom. Structure de `course` décrite en tête de `lib/orientation.js` (avec `balises[].signe`, motif à cocher, `balises[].motif`, trous des pinces en mm, et par équipe `carton`, `aVerifier`, `sansPoincon`, `aLire`). Aucune image n’est gardée. Hors sauvegarde.

## Mode élève (sans serveur)

- **Fichier de séance** (`evaleps-seance`) : évaluation (copie figée des critères), classe, élèves (id, prénom, initiale du nom — quelques lettres de plus seulement si deux élèves ont le même prénom et la même initiale), sexe (F / M) seulement si l’évaluation a des barèmes filles / garçons, empreinte SHA-256 salée du code enseignant. Barème des critères chiffrés (paliers « pliés » en suites régulières, champs `pz`, `pzF`, `pzM`) pour afficher les points dans la case de saisie ; ni poids, ni points des niveaux d’échelle, ni note finale, aucune autre donnée personnelle.
- **Fichier de saisies** (`evaleps-saisies`) : saisies de la tablette, chacune avec `observateurEleveId` (élève qui a saisi), `tabletteId` et `saisieLe`.
- **Binôme d'observateurs** : une tablette peut servir à deux élèves. L'observateur de la tablette vaut alors `id1+id2`. Sur une saisie, `observateurEleveId` vaut l'autre membre quand le binôme observe l'un des siens, sinon `id1+id2`. L'alerte « même nom sur plusieurs tablettes » regarde chaque élève séparément. Côté Supabase, `observateur_id` accepte 80 caractères (relancer `docs/supabase.sql` sur une base existante).
- À l'import, une saisie ne remplace une observation existante que si elle est plus récente. Un même observateur sur plusieurs tablettes est signalé.
- `douteuse: true` (tablette exclue) : l'observation reste visible mais ne compte pas dans les notes (`observationsValides`).
- Sur la tablette, la séance est stockée sous `evaleps:eleve:v1` et effacée à la fin (« Terminer »).
- **QR code** : le fichier de séance (critères allégés, sans poids ; barèmes chiffrés pliés) est compressé (deflate) et placé après `#/seance/` dans l'adresse. Cette partie de l'adresse n'est pas envoyée au serveur.
- **Retour par QR code** : la tablette affiche ses saisies sous forme compacte et compressée, en une ou plusieurs parties (`EVQ1|lot|n|total|données`). L'enseignant les scanne dans n'importe quel ordre (caméra ou photo) ; le lot est importé quand toutes ses parties sont lues.

## Synchronisation wifi (Supabase)

Script : `docs/supabase.sql` (idempotent). Tables avec RLS active et sans règle, donc inaccessibles directement :

- `evaleps_seances(id, secret_hash, cree_le, expire_le, fermee)`
- `evaleps_tablettes(seance_id, tablette_id, nom, observateur_id, vu_le, exclue)`
- `evaleps_saisies(seance_id, tablette_id, eleve_id, critere_id, essai, valeur, saisie_le, observateur_id, recu_le)`. La saisie la plus récente (`saisie_le`) gagne.

Fonctions (security definer) : `evaleps_ping`, `evaleps_creer_seance`, `evaleps_envoyer` (tablettes, sans secret), `evaleps_lire`, `evaleps_exclure`, `evaleps_fermer` (avec le secret de l’enseignant).

Le paquet de séance contient alors `direct: { url, cle, seance }` (sans le secret). Stockage local :
- `evaleps:supabase:v1` contient la configuration ;
- `evaleps:seancesDirectes:v1` contient les séances ouvertes par évaluation, avec le secret et la date de dernière lecture.
