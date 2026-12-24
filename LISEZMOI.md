# ÉvalEPS

Application web responsive pour les enseignants d’EPS : préparer, conduire et exploiter les évaluations (ordinateur, tablette, smartphone). Interface en français.

> **Deux modes, séparés.** Au premier lancement, on choisit la **démonstration** (données fictives, connexion par e-mail sans mot de passe) ou le **mode établissement** (application vide, protégée par un code de verrouillage). Les données restent dans le navigateur (localStorage). N’utilisez de vraies données d’élèves qu’en mode établissement, après l’accord du chef d’établissement et l’avis du DPO.

## Lancer l’application

```bash
npm install
npm run dev        # développement : http://localhost:5173
npm test           # tests unitaires des fonctions de /lib
npm run build      # version statique dans dist/ (hébergeable sur GitHub Pages)
```

Comptes de démonstration (écran de connexion) :

| Compte | Profil | Ce qu’il voit |
|---|---|---|
| admin@demo.fr | Administrateur | tout ; utilisateurs, réattribution des classes, journal, suppression d’une année |
| prof@demo.fr | Enseignant | ses classes 4e B et 3e B, les 4 activités modèles et les 4 évaluations |
| collegue@demo.fr | Enseignant | la 4e B et la 3e B en lecture seule (partagées) ; les 4 activités modèles |
| coord@demo.fr | Consultation | les bilans de la 4e B (lecture seule, sans observations détaillées ni exports) |
| autre adresse e-mail | Enseignant (compte créé) | la 4e B et la 3e B partagées en modification ; les 4 activités modèles |

Évaluations de démonstration : **Demi-fond – évaluation finale** (4e B, en cours), **Natation – Nager long** (4e B, brouillon), **Handball – fiche d’observation** (3e B, brouillon) et **Course d’orientation** (4e B, brouillon). Chaque navigateur a sa propre démonstration : rien n’est partagé entre appareils.

En démonstration, un rappel « noms inventés » s’affiche à la création d’une classe, à l’ajout d’un élève et à l’import, et l’import demande de confirmer que le fichier ne contient que des élèves fictifs (`src/composants/AvertissementDemo.jsx`).

L’administrateur peut réinitialiser les données de démonstration depuis « Mon compte ».

## Structure des dossiers

```
lib/                      logique métier, sans interface
  bareme.js               calcul des points, des compétences et de la note finale
  statistiques.js         moyenne, médiane, écart-type, histogramme, réussite, progression
  importCsv.js            décodage, séparateur, colonnes, anomalies, plan d'import, initiale du nom (abregerNoms)
  resultats.js            résultats d'une évaluation, taux de complétion
  groupes.js              groupes aléatoires, déplacement d'un élève
  temps.js, arrondi.js    temps mm:ss,cc et arrondi au pas
  droits.js               règles d'accès par profil
  accesDonnees.js         SEUL module qui lit et écrit les données
  fileSynchro.js          file locale (IndexedDB) des saisies, envoi au retour du réseau
  serviceResultats.js     observations -> résultats, verrouillage, ajustements
  serviceReferentiel.js   activités (duplication, suppression), création, barème et statuts des évaluations
  serviceConfidentialite.js  archivage, suppression d'une année, export d'un élève
  codeVerrou.js           code de verrouillage du mode établissement (empreinte PBKDF2)
  modeEleve.js            séances sur tablette, QR codes, plan d'import des saisies
  synchroDirect.js        synchronisation wifi facultative (Supabase)
  sauvegarde.js           fichier de sauvegarde, chiffrement par mot de passe
  protectionDonnees.js    demande au navigateur de conserver les données de l'appareil
  finAnnee.js             échéance de suppression des données d'une année
  outils.js               calculs de l'espace Outils
  orientation.js          calculs de la course d'orientation
  cartonOrientation.js    fiche d'équipe : disposition, lecture des croix et des poinçons
  cartonPdf.js            PDF des fiches et des affiches de balises
  exports.js              PDF (jsPDF) et Excel (SheetJS) générés dans le navigateur
  donneesFictives.js      jeu de démonstration (élèves aux noms inventés)
  tests/                  tests unitaires (Vitest)
src/
  App.jsx                 routes
  composants/             navigation, recherche globale, graphiques, champs communs, icônes (Icone.jsx : Lucide, licence ISC, intégrées au code)
  pages/                  un dossier par espace : classes, evaluations, observations, bilans, outils, eleve, admin
  outils/                 crochets React (useListe…) et formatage d'affichage
  styles.css              tous les styles
public/
  decor/                  illustrations d’espace (bandeau en haut des pages et filigrane)
  outils/                 illustrations des tuiles Outils (générées par IA avec Canva, personnages fictifs, sans texte ni logo ; webp 800 × 450)
  aide/                   captures d’écran de la rubrique Aide
docs/
  modele-donnees.md       entités, champs et relations
  migration.md            quitter le stockage local pour un back-end
  supabase.sql            script de la synchronisation wifi
CLAUDE.md                 règles et repères pour Claude Code
```

Règles d’architecture :

- Les calculs sont dans `/lib` et ne dépendent pas de l’interface.
- Les écrans n’accèdent aux données que par `lib/accesDonnees.js` (directement ou via les `service*.js`).
- Les noms d’entités, de champs, de fichiers et de fonctions sont en français, sans accents.

## Entités

Utilisateur, Etablissement, Classe, Eleve, Groupe, Seance, Presence, Activite, Competence, Critere, Evaluation, Observation, Resultat, Journal. Détail des champs dans [docs/modele-donnees.md](docs/modele-donnees.md).

## Règles d’accès

Appliquées dans `accesDonnees.js` à chaque lecture et écriture (`lib/droits.js`), pas seulement en masquant des boutons.

| Profil | Peut faire | Ne peut pas faire |
|---|---|---|
| Administrateur | tout : utilisateurs et rôles, toutes les classes, réattribuer une classe, journal | — |
| Enseignant | tout sur ses classes et celles partagées en modification ; lecture des classes partagées en lecture ; ses activités ; lecture des activités modèles | voir les classes des autres sans partage ; réattribuer une classe |
| Consultation | lire les classes partagées avec lui : élèves, groupes, évaluations, résultats | saisir, modifier, voir les observations détaillées, exporter |

Le Journal enregistre les suppressions, partages, ajustements de notes, verrouillages, réouvertures, réattributions, changements de rôle, archivages et exports de données d’élève.

## Calcul des notes

- Points d’un critère selon son barème : case à cocher, échelle de niveaux, paliers ou linéaire (score, temps, distance, nombre), barèmes filles / garçons si l’évaluation les active. Essais multiples : meilleur, dernier ou moyenne.
- Score d’une compétence : moyenne pondérée des critères observés (points / points max), avec un niveau : Non atteint < 25 % ≤ Partiellement < 50 % ≤ Atteint < 75 % ≤ Dépassé.
- Note finale : moyenne pondérée des compétences, ramenée à la note maximale et arrondie au pas choisi.
- Un critère non observé est exclu (il ne vaut pas zéro). Si moins de 50 % du poids total est observé, la note est « Non évaluable ». Exceptions : un élève en aptitude partielle est noté sur les critères observés ; un élève inapte est « Non évaluable ».
- Les observations qualitatives (texte) n’entrent pas dans la note.
- Le calcul utilise toujours la copie des critères figée dans l’évaluation (`copieCriteres`).

## Saisie hors ligne

Chaque saisie est écrite dans une file IndexedDB avec un `idClient`, puis envoyée. En cas d’échec ou hors réseau, elle repart au retour de la connexion (et toutes les 15 s). L’indicateur de l’écran Observations est vert (enregistré), orange (en attente) ou rouge (erreur). Il propose aussi « Simuler le mode hors ligne » pour tester. **Testez la saisie dans un gymnase avant une vraie évaluation.**

## Limites connues

- Pas de serveur : données locales au navigateur. Le code de verrouillage protège l’accès à l’application, pas le fichier du navigateur lui-même : l’appareil doit rester personnel et verrouillé (code de session).
- Pas de dictée vocale intégrée : la reconnaissance vocale des navigateurs peut envoyer la voix à leur éditeur (Google, Microsoft, Apple). Elle a été retirée pour que rien ne sorte de l’appareil.
- L’application est installable (PWA) et fonctionne hors connexion, mais elle doit avoir été ouverte en ligne une première fois.
- Sur iPhone et iPad, l’icône de l’écran d’accueil ne change pas toute seule : après un changement de logo, sauvegarder ses données, supprimer l’application puis l’ajouter de nouveau depuis Safari.

## Publication sur GitHub Pages

Le workflow `.github/workflows/main.yml` lance les tests et la construction à chaque envoi sur `main`, puis publie `dist/`. Pour l’activer : dans le dépôt, **Settings → Pages → Source : GitHub Actions**.

## Application iOS (Capacitor)

Le dossier `ios/` contient le projet Xcode, qui affiche la même application. Il faut un Mac avec Xcode et Node 24 ou plus :

```bash
npm ci
npm run ios        # construit l'application et la copie dans ios/
npx cap open ios   # ouvre le projet dans Xcode
```

Dans Xcode : cible **App → Signing & Capabilities**, choisir son compte Apple, puis lancer sur un iPhone ou un simulateur.

Dans l'application iOS, les données sont aussi copiées dans un fichier de l'application, hors iCloud, et retrouvées si iOS vide le stockage. Elles disparaissent si l'application est supprimée ou l'appareil perdu : faites des sauvegardes. Les exports passent par la feuille de partage, et les QR codes ouvrent la version web.

**À essayer d'abord avec des données fictives** : l'application n'a pas encore été testée sur un vrai appareil. Ne jamais déposer ici de certificat ni de clé Apple.

## Mode élève (tablettes, sans serveur)

1. Dans **Observations**, ouvrez l'évaluation en cours puis **Mode élève (tablettes)** et choisissez un code à 4 chiffres.
2. **Sur cet appareil** : la tablette se verrouille sur l'écran de saisie ; **🔒 Enseignant** + code pour terminer et intégrer les saisies.
3. **D'autres tablettes** : affichez le **QR code** et scannez-le avec l'appareil photo de chaque tablette (ÉvalEPS s'ouvre directement en mode élève), ou envoyez le **fichier de séance** ; sur chaque tablette, **Je suis élève** → ouvrir le fichier. À la fin, **🔒 Enseignant** → **Montrer le QR code des saisies**, que vous scannez sur la page Mode élève (**Scanner les QR codes des tablettes**) ; ou **Envoyer les saisies par fichier**, puis importez les fichiers.

**Une tablette pour deux élèves** : sur « Qui êtes-vous ? », les deux élèves touchent leur nom puis **Commencer à deux**. Le binôme apparaît en tête de la liste et chacun peut observer l'autre ; une saisie sur l'un des deux est enregistrée au nom de l'autre, une saisie sur un autre camarade au nom des deux. Avec la synchronisation wifi déjà installée, relancez `docs/supabase.sql` une fois (limite de l'identifiant d'observateur portée à 80 caractères).

**Tablettes partagées entre enseignants** : quand une tablette reçoit le QR code d’une autre séance, elle bascule tout de suite si toutes ses saisies ont été récupérées (QR code des saisies, fichier ou wifi). Sinon, la nouvelle séance est **mise en attente** : la tablette garde la séance en cours et affiche le nombre de saisies non récupérées. L’enseignant concerné tape son code, récupère les saisies puis termine la séance, et la nouvelle séance démarre aussitôt. Le code d’un autre enseignant ne permet pas de les effacer.

Sur les tablettes, le QR code et le fichier de séance, les élèves apparaissent sous la forme **prénom + initiale du nom** (« Zoé B. »). Le nom complet reste uniquement sur l’appareil de l’enseignant. Pour afficher les points des critères chiffrés dans la case de saisie (ex. vitesse sur 10), le fichier de séance contient le barème de ces critères et, si l’évaluation a des barèmes filles / garçons, le sexe (F / M) de chaque élève. À mentionner dans la fiche DPO.

Sur la tablette, le mode élève ne se verrouille jamais (pas de code ni de délai pour les élèves) : `src/outils/useEcranAllume.js` garde l’écran allumé avec l’API Screen Wake Lock (redemandée au retour sur la page et au premier toucher). L’élève observé est gardé en `sessionStorage` si la page se recharge. Le verrouillage automatique du mode établissement ne concerne que l’espace enseignant, jamais le mode élève.

## Synchronisation wifi (Supabase, facultative)

Avec le wifi, les saisies des tablettes arrivent en direct chez l’enseignant, sans scanner de QR code de retour.

1. Créez un projet gratuit sur supabase.com (région Europe).
2. Dans **SQL Editor**, collez le script `docs/supabase.sql` (bouton « Copier le script » dans **Mon compte**) puis **Run**.
3. Dans **Project Settings → API**, recopiez la **Project URL** et la clé **anon public** dans **Mon compte → Synchronisation wifi**, puis « Tester et enregistrer ».

Ne saisissez jamais la clé `service_role` ni le mot de passe de la base. L’adresse et la clé sont gardées sur l’appareil (localStorage), jamais dans le code. ÉvalEPS refuse une clé secrète reconnaissable (jeton `service_role`, clé `sb_secret_…`, adresse de connexion à la base) avant tout envoi, et efface celle qui aurait été enregistrée auparavant. Le mot de passe de la base, lui, ne peut pas être reconnu.

Fonctionnement :
- en lançant la séance (QR code ou fichier), ÉvalEPS ouvre une séance sur le serveur pour 12 h. Le secret de lecture reste sur l’appareil de l’enseignant : seule son empreinte est envoyée ;
- les tablettes envoient leurs saisies toutes les 5 s et après chaque saisie, avec un voyant (Envoyé / En attente / Hors ligne). Sans réseau, elles gardent tout et réessaient ;
- la page « Mode élève » affiche le panneau **En direct** : tablettes connectées, alerte « même nom sur plusieurs tablettes », bouton Exclure, intégration automatique des saisies ;
- « Fermer la séance et effacer du serveur » bloque les envois et efface tout côté serveur. Les séances expirées depuis 7 jours sont purgées ;
- le serveur ne reçoit **aucun nom** : seulement des identifiants (élève, critère, tablette) et des valeurs. Les tables sont fermées (RLS sans règle) ; tout passe par des fonctions qui vérifient le secret.

Un projet gratuit Supabase se met en pause après 7 jours sans activité : relancez-le depuis le tableau de bord Supabase. Le QR code et le fichier restent utilisables sans wifi.

## Sauvegarder / restaurer mes données

Les données sont enregistrées dans le navigateur, sur un seul appareil. Dans **Mon compte → 💾 Sauvegarder / restaurer mes données** :

- **Sauvegarder** : produit un fichier `sauvegarde-evaleps-AAAA-MM-JJ.json` avec toutes les données que vous pouvez consulter (classes, élèves, évaluations, observations, résultats, activités). Un **mot de passe** (8 caractères minimum, conseillé) chiffre le fichier (AES-GCM 256 bits, clé dérivée par PBKDF2). Sans le mot de passe, le fichier ne peut pas être rouvert. Un rappel s’affiche si la dernière sauvegarde a plus de 14 jours.
- **Restaurer** : sur le même appareil ou sur un autre, connectez-vous avec la **même adresse e-mail** puis choisissez le fichier. Les éléments de la sauvegarde remplacent ceux qui ont le même identifiant ; le reste est conservé. Les comptes sont reconnus par leur e-mail. Les règles d’accès s’appliquent : un élément que vous n’avez pas le droit d’écrire est ignoré, et un compte ajouté ne reçoit jamais le rôle administrateur.
- **Sauvegarde automatique** (Chrome ou Edge sur ordinateur) : choisissez une fois un dossier et un mot de passe. Le fichier `sauvegarde-auto-evaleps-xxxxxx.json` s’y met à jour tout seul quand les données changent et qu’ÉvalEPS est ouvert ; celui du jour d’utilisation précédent est gardé à côté (`-precedente`). Le navigateur peut redemander l’accès au dossier : un bandeau le signale. Elle ne remplace jamais une sauvegarde qui contient des classes par une sauvegarde vide sans demander. Pour la rouvrir : **Restaurer**. En fin d’année, effacez aussi ces fichiers.
- **Rappel** (iPhone, iPad et autres navigateurs, ou sans dossier choisi) : si les données ont changé depuis la dernière sauvegarde, un bandeau le rappelle au bout de 7 jours, jamais pendant une observation.
- **Annuler la restauration** : une copie des données d’avant est gardée jusqu’à la restauration suivante.

**Protection contre l’effacement automatique** (`lib/protectionDonnees.js`) : dès la connexion, ou en séance sur une tablette élève, ÉvalEPS demande au navigateur de ne pas effacer ses données quand l’appareil manque de place. Le navigateur peut refuser (il accepte plus souvent une application installée) ; l’état est indiqué dans **Mon compte → Sauvegarder / restaurer mes données**. Un effacement volontaire des données de navigation reste possible.

Le rôle Consultation n’a pas accès à la sauvegarde. Le fichier contient des données personnelles d’élèves : protégez-le par un mot de passe et rangez-le dans un espace validé par l’établissement.

## Mode établissement

Pour les vraies classes (`lib/accesDonnees.js`, `lib/codeVerrou.js`, `src/pages/Verrou.jsx`) :

- **Démarrage vide** : aucune donnée fictive, seulement les activités modèles Demi-fond, Natation, Handball et Course d’orientation. Les données sont stockées sous d’autres clés que la démonstration (`evaleps:etab:*`) : les deux ne se mélangent jamais. On passe de l’une à l’autre depuis Mon compte ou l’écran de verrouillage.
- **Code de verrouillage** (6 caractères minimum, codes trop simples refusés) : seule une empreinte PBKDF2-SHA256 salée est gardée. Après 5 erreurs, attente de 30 s, puis 1 min, 2 min… (5 min au plus).
- **Verrouillage** : après 10 minutes sans activité, à la fermeture de l’onglet (session en `sessionStorage`) ou avec le bouton 🔒 Verrouiller.
- **Comptes** : le premier compte est enseignant et **responsable de l’appareil**. Un autre compte ne peut être ajouté qu’avec son code ; il peut redonner un code (Mon compte → Comptes de cet appareil). Code perdu par tous : « Code oublié ? » efface les données de l’établissement de l’appareil, puis on restaure la dernière sauvegarde.
- **Changer d’appareil** : créer son compte avec la même adresse e-mail, puis restaurer la sauvegarde.
- Pas d’écran de comptes de démonstration ni de « réinitialisation » en mode établissement.

## Espace Outils

Menu **🧰 Outils** (`src/pages/outils/`, calculs dans `lib/outils.js`, testés) : chronomètre de course à plusieurs coureurs (tours, temps au tour, vitesse moyenne ; gardé en `sessionStorage`), chronos simultanés indépendants, de 1 à 12, nombre choisi à chaque ouverture, plein écran sans défilement jusqu’à 6 (départ, arrêt, temps intermédiaires ; reprise des chronos en cours), chrono compétition natation à 6 lignes sans noms (départ commun, un gros bouton « Ligne 1 » à « Ligne 6 » arrête le chrono de sa ligne, classement de toutes les séries, `classer`), chronomètre natation à 6 lignes d’eau (bassin 20 à 50 m, contrats 6 / 9 / 12 min arrêtés automatiquement, tableau des résultats de la séance, report des longueurs dans le critère du contrat de l’évaluation en cours, `planReportNatation`), minuteur de fractionné (bips Web Audio, décompte 3-2-1), calcul de vitesse et de temps de passage (VMA, %, plots), tirage d’équipes (mixité filles / garçons, inaptes exclus d’office), tableau de score. Rien n’est enregistré dans les évaluations ; l’écran reste allumé pendant le chronomètre, le fractionné et le score.

## Fin d’année : suppression des données

La fiche DPO prévoit la suppression des données d’une année scolaire au plus tard le **15 août** qui suit sa fin (`lib/finAnnee.js`).

- À partir du **1er juin**, un bandeau en haut de l’application rappelle l’échéance (bouton **Plus tard** : masqué jusqu’au lendemain). Après le 15 août, il passe au rouge et ne peut plus être masqué.
- **Données et confidentialité → Fin d’année** : 1. sauvegarder (fichier protégé par mot de passe), 2. choisir l’année, taper l’année pour confirmer, **Supprimer définitivement**. Sans sauvegarde de moins de 24 h sur l’appareil, une case à cocher demande de confirmer la suppression sans nouvelle sauvegarde.
- Un enseignant supprime ses propres classes (les classes qu’un collègue partage avec lui restent) ; l’administrateur supprime toutes les classes de l’année ; le rôle Consultation ne supprime rien. La suppression est inscrite au journal.

## Rubrique Aide

Menu **❓ Aide** (barre latérale, ou **Mon compte → ❓ Aide** sur téléphone) : les tutoriels de l’enseignant en chapitres dépliables — déroulé d’une séance, avant le cours, observer soi-même, mode élève sur tablette, récupérer les saisies, fin de séance, codes et sécurité, problèmes fréquents.

Les captures d’écran sont dans `public/aide/` (format WebP, données fictives de démonstration uniquement). Elles sont mises en cache par la PWA : l’aide reste lisible hors connexion. Pour les refaire après un changement d’écran, remplacez le fichier du même nom.

## Évaluation Demi-fond – course de durée (cycle 4)

L’évaluation de demi-fond de démonstration (4e B) suit la fiche « course de durée », sur 20 points :

- **Performance en course (10 pts, AFC CA1-A1)** : vitesse moyenne en km/h, avec un critère par durée (1 min 30, 3, 4 min 30, 6, 9 ou 12 min). On ne remplit que la durée courue par l’élève : la compétence est « au choix », les durées vides ne comptent pas comme manquantes (si deux durées sont remplies, la meilleure compte). Barème filles / garçons : 0 à la vitesse plancher, puis 0,5 point tous les 0,4 km/h (10/10 à plancher + 8 km/h). Une vitesse entre deux lignes du tableau prend la note de la ligne inférieure. Les barèmes sexués sont activés sur les évaluations.
- **Engagement (3 pts, CA1-A2)** : niveaux à 0,5 / 1 / 2 / 3.
- **Projet cohérent (5 pts, CA1-A1 + A2)** : on saisit la **vitesse projetée** ; l’application calcule l’écart avec la vitesse réalisée (la durée remplie) et l’affiche sous le champ. Moins de 0,5 km/h : 5 pts ; de 0,5 à 1 : 3,5 ; plus de 1 jusqu’à 2 : 2 ; plus de 2 : 0,5. Tant que la vitesse réalisée n’est pas saisie, le projet n’est pas encore évalué (il ne vaut pas zéro). En mode élève, la tablette affiche aussi la vitesse réalisée, l’écart et les points du projet : pour ce seul critère, le fichier de séance contient le barème de l’écart (les autres barèmes ne sont jamais envoyés aux tablettes).
- **Mesure, aide et rôles (2 pts, CA1-A1 + A5)** : niveaux à 0,5 / 1 / 1,5 / 2.

La grille « ressenti de l’effort » de la fiche n’est pas notée : elle n’est pas reprise comme critère (le commentaire de saisie peut servir). Deux réglages génériques de l’éditeur de référentiel servent ici : « Un seul critère à remplir, au choix » sur une compétence, et « Noter l’écart avec un autre critère » dans le barème d’un critère numérique (les paliers s’appliquent alors à l’écart). La performance en natation (contrats 6, 9 ou 12 min) est aussi passée « au choix ».

Les navigateurs qui avaient un ancien référentiel (temps au 1000 m, ou projet noté par niveaux) reçoivent le nouveau une seule fois : les saisies de démonstration sont remplacées, les autres saisies sur les anciens critères restent stockées mais ne comptent plus, les notes verrouillées ne bougent pas.

## Barème détaillé de chaque évaluation

`src/composants/BaremeDetaille.jsx` écrit en clair le barème réellement appliqué (copie figée) : points de chaque compétence sur la note, mode de calcul (pondéré, au choix, ratio d’efficacité, quotient, cumul), paliers (filles et garçons côte à côte, repliés au-delà de 8), échelles, linéaire, écart, points par action, essais, compteurs, règles générales (arrondi, critère non observé, seuil de 50 %). Affiché sur la fiche de l’évaluation (section « 📏 Barème ») et pendant la saisie (« 📏 Voir le barème »).

**Barème propre à une évaluation** : en brouillon, « Modifier le barème » change les poids et les barèmes de cette seule évaluation, et « Reprendre le barème de l’activité » remet la version actuelle de l’activité. Après le démarrage, le barème est figé.

**Supprimer une activité** (son auteur ou l’administrateur) : ses compétences, critères et barèmes sont effacés ; les évaluations déjà créées gardent leur copie du barème, leurs observations et leurs notes.

## Évaluation Handball – fiche d’observation (cycle 4)

Reprise de la fiche d’observation de l’enseignant (`referentielHandball` dans `lib/donneesFictives.js`), avec **une seule catégorie de tir**. Chaque colonne devient un **compteur** : un gros bouton « +1 » de la couleur de la colonne, le total en grand et un petit « −1 » pour corriger (option « Compteur (gros bouton +1) » des critères Nombre ou Score dans l’éditeur d’activité, transmise aux tablettes).

| Compétence (points) | Compteurs | Barème proposé |
|---|---|---|
| Efficacité individuelle (6) | tir cadré, tir non cadré, but | **ratio** sur les tirs tentés (cadrés + non cadrés + buts) : tir cadré +1, **but +2** (compte double), tir non cadré −1 ; efficacité = points obtenus ÷ points possibles (2 par tir tenté), entre 0 et 100 % (compétence `ratio`, `efficaciteCompetence`, critères `bareme.mode = 'parAction'`). Ex. 3 cadrés, 2 buts, 1 non cadré : 6 tirs, 6 pts sur 12 → 50 %. Aucun tir tenté = 0 (dès que l’élève a une saisie). Tirs tentés et efficacité s’affichent pendant la saisie. |
| Efficacité collective (4) | match joué, match gagné | matchs gagnés ÷ matchs joués (compétence `quotient`, `quotientCompetence`) ; remplis par « 🏁 Fin du match » dans l’onglet Match (un match joué pour tous, gagné pour l’équipe gagnante, rien pour un nul) |
| Conservation de la balle (4) | balle perdue | 0-1 → 3, 2-3 → 2, 4-5 → 1, 6+ → 0 |
| Défense et gardien (6) | interception ; gardien tout le match (case) ; gardien – tir adverse cadré, gardien – but encaissé | joueur de champ : interceptions, 1 point par interception jusqu’à 3 ; gardien : 1 − buts encaissés ÷ tirs adverses cadrés (cadrés + buts ; les non cadrés ne comptent pas), compté automatiquement dans l’onglet Match pour le 🧤 gardien désigné ; joueur de champ passé gardien : moyenne des interceptions et de ce ratio |

**🧤 Gardien tout le match** (case « Gardien tout le match », cochée automatiquement par « 🏁 Fin du match » si le gardien de son équipe n’a pas changé pendant le match, décochée sinon ; `estGardienTitulaire`) : noté seulement sur l’efficacité collective (4) et la défense et gardien (6), soit 10 points ramenés automatiquement sur 20 (compétences `exclueGardien` : efficacité individuelle, conservation de la balle). Un joueur de champ passé gardien a le barème commun 6/4/4/6. Les observations s’actualisent à chaque match ; la note est provisoire (ratio en cours selon les matchs disputés) jusqu’à la clôture, qui calcule la note finale (bandeau « Notes provisoires / Notes finales » du bilan).

Un compteur non touché vaut 0 dès que l’élève a une saisie dans l’évaluation (`completerCompteurs`), sauf s’il est facultatif.

Hors Tir, la fiche ne donnait pas de barème : ceux-ci sont une proposition, modifiables dans l’éditeur d’activité (« Points par action » dans le barème d’un critère, « Ratio d’efficacité » ou « Additionner » sur la compétence, « Facultatif » sur un compteur). L’évaluation de démonstration est en brouillon sur la 3e B ; en mode établissement, l’activité est ajoutée comme modèle au compte du responsable de l’appareil. La première version (Tir n°1 / Tir n°2) est remplacée automatiquement (migrations `handball:v2` à `v9`).

**Onglet ⚔️ Match (2 équipes)** (`src/pages/observations/Match.jsx`, ouvert par défaut quand l’évaluation a des compteurs) : composition des équipes A et B (depuis un groupe ou en touchant les élèves), puis les deux équipes côte à côte avec le score (somme des buts). On touche un joueur, puis l’action : +1 sur son compteur, avec annulation. La composition est gardée pour la séance (sessionStorage). Même écran sur les tablettes du mode élève (bouton « ⚔️ Observer un match », `evaleps:eleve:match:v1`) : les saisies partent avec celles de la tablette, au nom de l’observateur ; une tablette par match.

## Évaluation Natation – Nager long (5e)

Référentiel modèle **Natation – Nager long** (CA1, cycle 4) et évaluation en brouillon sur la 4e B de démonstration, à dupliquer vers une classe de 5e. Sur 20 points :

- **Performance (8 pts)** : nombre de longueurs, avec un critère par contrat (6, 9 ou 12 minutes). On ne remplit que le critère du contrat choisi par l’élève ; les deux autres restent vides et ne comptent pas. Chaque contrat est « noté sur 8 » : le contrat de 6 minutes plafonne à 5 points, celui de 9 minutes à 6.
- **Efficacité de la nage (8 pts)** : utilisation du mur, respiration, équilibre, gestion de l’effort (2 pts chacun, niveaux à 0,5 / 1 / 1,5 / 2).
- **Respect des règles et sécurité (2 pts)** et **Assumer des rôles (2 pts)**, mêmes niveaux.

Les navigateurs qui avaient déjà les données de démonstration reçoivent ce référentiel une seule fois, au prochain chargement.

## Course d’orientation (cycle 4)

Activité modèle **Course d’orientation** (CA2, `referentielOrientation`), ajoutée une seule fois aux données déjà enregistrées. Course au score individuelle, barème sur 20, modifiable : technique et lecture de carte (6), stratégie et gestion des ressources (6), efficience (5), sécurité et citoyenneté (3). La première version du barème est remplacée une seule fois (`mettreAJourOrientation`) ; si l’enseignant l’avait modifiée, elle est gardée et la nouvelle est ajoutée à côté. Les évaluations déjà créées gardent leur barème.

- **Grilles** : quatre niveaux N1 à N4 avec descripteur, et des demi-points dans chaque niveau. Le niveau affiché dans le bilan est celui choisi par l’enseignant.
- **Efficience** (`lib/efficience.js`) : ratio = balises validées ÷ temps en minutes ; points = min(5, ratio ÷ référence × 5), au demi ou au quart de point. Référence : meilleur ratio de la classe, par sexe, par groupe, ou ratio fixé. Aucune balise : 0 ; balises ou temps manquants : non observé.
- **Retard** sur le temps limite : ratio × (1 − retard ÷ temps limite), ou note d’efficience plafonnée.
- **Record** : chaque saisie recalcule toute la classe, sauf les notes verrouillées. Un record obtenu avec moins de la moitié des balises médianes est signalé ; un minimum de balises peut être exigé.
- **Réglages de l’épreuve** (`Evaluation.epreuve`) : modifiables jusqu’à la clôture, sur la fiche de l’évaluation ou dans Observer.
- **Bilan** : balises, temps, ratio, points par compétence, niveau global (celui de la note : 25, 50 et 75 % de la note maximale), répartition N1 à N4 dans Statistiques ; Excel, CSV (point-virgule, virgule décimale) et PDF de synthèse en paysage.
- Les points des balises et la pénalité de l’outil servent au classement, pas à la note.
- **Balises, équipes et fiches** (`src/composants/CourseEvaluation.jsx`, calculs dans `lib/courseEvaluation.js`) : dans l’évaluation, 16 balises au plus, équipes en solo ou en duo, affiches avec motif et une fiche A5 par équipe, deux par feuille A4. Trente-deux fiches d’office, chacune avec son QR code. Le prénom et l’initiale du nom (« Zoé B. », « Zoé BE. » en cas d’homonymes) sont écrits sur le papier, ou laissés vides pour photocopier le même jeu pour plusieurs classes ; jamais dans le QR code. Balises et équipes sont gardées dans l’évaluation (`epreuve.parcours`, `epreuve.equipes`), donc dans la sauvegarde ; une évaluation dupliquée garde les affiches, pas les équipes.
- **Onglet Course** (Observer) : départ, retours, lecture des fiches par la caméra ou contrôle à la main. Chaque retour contrôlé écrit aussitôt les balises et le temps, pour les deux élèves d’un duo. Rien n’est écrit tant que les balises ne sont pas contrôlées, et une valeur corrigée ensuite à la main n’est pas écrasée. Le chrono est gardé sur l’appareil (`lireOutil`, clé `orientation:<évaluation>`), hors sauvegarde.
- L’outil du menu Outils reste pour les courses par équipe, en étoile ou sans évaluation, avec son report.

Outil `src/pages/outils/CourseOrientation.jsx` (calculs dans `lib/orientation.js`, testés), ouvert depuis l’évaluation, l’activité ou le menu Outils :

- **Préparer** : plusieurs parcours enregistrés (60 balises au plus : numéro, code, points) ; formats course au score, parcours complet, étoile ; délai de retour ; équipes au hasard sans élève seul (sauf course individuelle), ou équipes numérotées sans noms. Les balises sont figées à la création de la course.
- **Course** : départ groupé ou échelonné, temps par équipe, alerte de retard, retour, contrôle des balises, annulation. En étoile, l’outil propose à chaque équipe une balise pas encore trouvée, la moins occupée.
- **Résultats** : classement aux points puis au temps (à la seconde, ex aequo possibles). Pénalité par minute de retard commencée, en course au score seulement. Report dans une évaluation en cours : chaque critère chiffré reçoit la mesure choisie (proposée d’après son libellé), pour chaque élève de l’équipe.

L’état est gardé dans le `localStorage` (`lireOutil` / `garderOutil`, clés `evaleps:outils:v1` et `evaleps:etab:outils:v1`), par compte, sans aucun nom d’élève. Il n’est pas dans le fichier de sauvegarde. L’alerte sonore demande que l’outil soit ouvert à l’écran ; après un verrouillage, les temps restent exacts.

**Fiches lues par la caméra** (`lib/cartonOrientation.js`, `CartonsOrientation.jsx`, `LecteurCarton.jsx`), facultatives, 16 balises au plus :

- Principe : à la balise, l’équipe recopie sur sa fiche le motif de l’affiche (3 × 3 carrés) en y faisant des croix, puis poinçonne la case. Les croix remontent le résultat ; le poinçon prouve le passage. Un carré noirci est lu aussi.
- Motifs (`SIGNES`, champ `balises[].signe`) : quatre carrés marqués, au moins quatre cases de différence entre deux motifs. Une croix oubliée, en trop ou déplacée ne donne donc jamais une autre balise : la case passe « à vérifier ». Créés à la première impression, puis gardés avec le parcours et la course.
- Fiche A5 (deux par A4) : quatre carrés noirs, un QR code `EVCO4:empreinte des numéros:équipe:nombre` sans aucun nom, et seize places réparties sur le tour dans le sens des aiguilles d’une montre, à 29 ou 30 mm l’une de l’autre : case de 20 mm au bord, motif vers l’intérieur. Avec moins de balises, elles restent réparties. La ligne « Élève(s) » ne sert que sur le papier.
- Lecture : le QR code situe la fiche et enregistre le retour (`retourParCarton`, `aLire` tant que les croix ne sont pas lues) ; les carrés redressent l’image ; chaque motif est recalé sur ses carrés imprimés (papier courbé), puis la part de chaque carré couverte par le trait est mesurée, avec un seuil adapté au crayon de la fiche. Deux lectures identiques valident, sinon majorité sur quatre images. Les doutes vont dans `aVerifier` et comptent comme non trouvés jusqu’à la décision de l’enseignant. Une fiche entièrement vide demande une confirmation.
- Contrôle des poinçons par la caméra (facultatif) : les trous de chaque pince sont appris sur un carton modèle (équipe 0, `balises[].motif`), puis comparés quelles que soient l’orientation et la face. Un motif juste sans le bon poinçon passe « à vérifier » (`sansPoincon`). Demande un papier épais et un fond noir et mat.
- Fiabilité mesurée seulement sur des photos simulées : à essayer avec de vraies fiches avant une évaluation.

Une activité peut porter le champ `outil` (identifiant d’un outil de `Outils.jsx`) : le bouton de cet outil apparaît alors sur l’activité et sur ses évaluations.

## Droits d’auteur

© 2026 Thibaut EMONNET – Tous droits réservés. Voir le fichier [LICENCE](LICENCE) : l’utilisation de l’application publiée est autorisée pour un usage pédagogique ; toute reproduction, modification ou diffusion du code et des documents demande l’autorisation écrite de l’auteur. Le fait que le code soit consultable ne vaut pas licence.
