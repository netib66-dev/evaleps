import { useState } from 'react';
import { Link } from 'react-router-dom';
import MentionAuteur from '../composants/MentionAuteur.jsx';
import Icone, { TitrePage, avecIcone } from '../composants/Icone.jsx';

// Rubrique Aide : les tutoriels de l'enseignant, avec captures d'écran (données fictives de démonstration).
// Les images sont dans public/aide/ et mises en cache par la PWA : l'aide reste lisible hors connexion.

const BASE = `${import.meta.env.BASE_URL}aide/`;

function Capture({ nom, alt, tablette }) {
  return (
    <figure className={`aide-capture${tablette ? ' tablette' : ''}`}>
      <img src={`${BASE}${nom}.webp`} alt={alt} loading="lazy" />
      <figcaption>{alt}</figcaption>
    </figure>
  );
}

const CHAPITRES = [
  { id: 'seance', titre: '🧭 Le déroulé d’une séance' },
  { id: 'avant', titre: '📅 Avant le cours' },
  { id: 'observer', titre: '⏱️ Observer soi-même' },
  { id: 'eleves', titre: '🎓 Le mode élève sur tablette' },
  { id: 'recuperer', titre: '📲 Récupérer les saisies des tablettes' },
  { id: 'fin', titre: '✅ En fin de séance' },
  { id: 'outils', titre: '🧰 Les outils du cours' },
  { id: 'securite', titre: '🔒 Codes, sécurité et données' },
  { id: 'problemes', titre: '🛠️ Problèmes fréquents' },
];

function Chapitre({ id, ouverts, basculer, children }) {
  const c = CHAPITRES.find((x) => x.id === id);
  return (
    <details id={`aide-${id}`} className="carte aide-chapitre" open={ouverts.includes(id)} onToggle={(e) => basculer(id, e.currentTarget.open)}>
      <summary>{avecIcone(c.titre)}</summary>
      <div className="aide-corps">{children}</div>
    </details>
  );
}

export default function Aide() {
  const [ouverts, setOuverts] = useState(['seance']);
  const basculer = (id, ouvert) => setOuverts((o) => (ouvert ? [...new Set([...o, id])] : o.filter((x) => x !== id)));
  const aller = (id) => {
    basculer(id, true);
    setTimeout(() => document.getElementById(`aide-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };
  const p = { ouverts, basculer };

  return (
    <div className="aide" style={{ maxWidth: 860 }}>
      <TitrePage icone="aide" couleur="bleu">Aide</TitrePage>
      <p className="muet">Les trois tutoriels pas à pas (démarrer une observation, le mode élève sur tablette, récupérer les saisies des tablettes), réunis ici. Les captures montrent des données fictives.</p>

      <nav className="aide-sommaire" aria-label="Sommaire de l’aide">
        {CHAPITRES.map((c) => <button key={c.id} type="button" className="btn petit" onClick={() => aller(c.id)}>{avecIcone(c.titre)}</button>)}
      </nav>

      <Chapitre id="seance" {...p}>
        <p>Une séance se déroule toujours en 5 temps. Que vous observiez seul ou avec des élèves, une règle : <strong>on n’efface les tablettes qu’après avoir intégré leurs saisies</strong>.</p>
        <ol>
          <li><strong>Avant le cours</strong> : l’évaluation est « En cours », les élèves sont importés.</li>
          <li><strong>Ouvrir l’observation</strong> : <Link to="/observations">Observer</Link> → choisir l’évaluation.</li>
          <li><strong>Qui observe ?</strong>
            <ul>
              <li>vous-même : par élève, par critère ou par groupe ;</li>
              <li>les élèves, sur tablette : mode élève, code à 4 chiffres, QR code.</li>
            </ul>
          </li>
          <li><strong>Intégrer les saisies des tablettes</strong> : par QR code, fichier ou wifi, puis vérifier les doublons.</li>
          <li><strong>Fin de séance</strong> : effacer les tablettes, sauvegarder, clôturer quand tout est observé.</li>
        </ol>
      </Chapitre>

      <Chapitre id="avant" {...p}>
        <p>Une évaluation n’apparaît dans Observer (et en mode élève) que si elle est <strong>en cours</strong>. Vérifiez la veille :</p>
        <ol>
          <li><strong>La classe et ses élèves existent.</strong> Sinon : <Link to="/classes">Classes</Link> → <Icone nom="importer" /> Importer des élèves (fichier CSV de Pronote ou SIECLE). À l’aperçu, la case <strong>Ne garder que l’initiale du nom</strong> (cochée par défaut) enregistre « Léa M. » au lieu du nom complet (lettres ajoutées si deux élèves se ressemblent : « Ma. », « Mo. »).</li>
          <li><strong>Les élèves inaptes sont signalés</strong> dans leur fiche (« Inapte » ou « Partiellement apte ») : ils apparaissent grisés pendant l’observation. Changez son aptitude si l’élève participe finalement.</li>
          <li><strong>L’évaluation est créée</strong> pour cette classe, à partir d’une activité qui contient vos critères. Raccourcis : sur la fiche de la classe, <strong><Icone nom="ajouter" /> Nouvelle évaluation</strong> ouvre le formulaire avec la classe déjà choisie ; dans le formulaire, <strong><Icone nom="ajouter" /> Nouvelle classe</strong> crée la classe sans quitter la page (ajoutez ou importez ses élèves ensuite).</li>
          <li><strong>L’évaluation est démarrée</strong> : <Link to="/evaluations">Évaluations</Link> → ouvrez-la → <strong><Icone nom="lecture" /> Démarrer (en cours)</strong>.</li>
        </ol>
        <Capture nom="ajout-eval-classe" alt="Fiche d’une classe : bouton « Nouvelle évaluation » à côté de « Importer »" />
        <Capture nom="ajout-classe-form" alt="Formulaire « Nouvelle évaluation » : création d’une classe sans quitter la page" />
        <p><strong>Le barème de l’évaluation</strong> (en brouillon, sur la fiche de l’évaluation, partie Barème) :</p>
        <ul>
          <li><strong>Reprendre le barème de l’activité</strong> : l’évaluation reprend le barème actuel de l’activité, si vous l’avez modifié depuis la création de l’évaluation.</li>
          <li><strong><Icone nom="modifier" /> Modifier le barème</strong> : adaptez-le pour cette seule évaluation (poids des compétences et des critères, paliers, essais, barèmes filles / garçons). L’activité et ses autres évaluations ne changent pas ; un badge « Barème adapté pour cette évaluation » le signale.</li>
          <li>Une fois l’évaluation démarrée, le barème est figé. Pour ajouter ou retirer un critère, modifiez l’activité puis reprenez son barème.</li>
        </ul>
        <Capture nom="bareme-boutons" alt="Partie Barème d’une évaluation en brouillon : boutons « Modifier le barème » et « Reprendre le barème de l’activité »" />
        <Capture nom="bareme-modifier" alt="Modifier le barème : poids de la compétence, poids et essais du critère, paliers" />
        <Capture nom="obs-demarrer" alt="Fiche d’une évaluation en brouillon, avec le bouton « Démarrer (en cours) »" />
        <div className="message info petit">Ouvrez l’application une fois avec internet sur votre appareil (et sur chaque tablette), idéalement ajoutée à l’écran d’accueil. Ensuite, elle fonctionne sans réseau au gymnase. Avec vos vraies classes (mode établissement), elle s’ouvre avec votre code de verrouillage et se verrouille seule après 10 minutes sans activité : retapez simplement votre code. Ce code n’est pas le code à 4 chiffres du mode élève, et ne se tape jamais sur une tablette d’élève.</div>
      </Chapitre>

      <Chapitre id="observer" {...p}>
        <ol>
          <li>Touchez <strong><Icone nom="chrono" /> Observer</strong>, puis choisissez l’évaluation.</li>
          <li>Vérifiez le voyant en haut à droite : « ● Enregistré » en vert. Le compteur indique combien d’élèves sont déjà observés (par exemple 15/24).</li>
          <li>Choisissez votre façon d’observer avec les onglets.</li>
        </ol>
        <Capture nom="obs-choisir" alt="Onglet Observer : la liste des évaluations en cours" />
        <div className="defile-x"><table className="tableau">
          <thead><tr><th>Onglet</th><th>À utiliser quand</th><th>Exemple</th></tr></thead>
          <tbody>
            <tr><td>Par élève</td><td>Vous observez un élève sur tous ses critères</td><td>Un passage individuel, un enchaînement en gymnastique</td></tr>
            <tr><td>Par critère</td><td>Vous mesurez un critère pour toute la classe</td><td>Une course chronométrée avec départ groupé</td></tr>
            <tr><td>Par groupe</td><td>Les élèves passent par groupes de travail</td><td>Une vague de 6 coureurs, une poule de badminton</td></tr>
            <tr><td><Icone nom="match" /> Match (2 équipes)</td><td>La fiche compte des actions de match (compteurs)</td><td>Handball : tirs, buts, balles perdues, interceptions, arrêts</td></tr>
          </tbody>
        </table></div>
        <p><strong><Icone nom="match" /> Match (2 équipes)</strong> : composez les équipes (reprenez un groupe, ou touchez un élève : 1 fois → A, 2 fois → B), puis <strong><Icone nom="lecture" /> Commencer le match</strong>. Les deux équipes s’affichent côte à côte avec le score. Touchez un joueur, puis la grande touche de couleur de l’action (+1 Tir cadré, +1 But…) : c’est enregistré, avec <strong>Annuler</strong> pendant quelques secondes. Les deux équipes sont donc observées en même temps, sur un seul appareil. Désignez <Icone nom="gardien" /> le gardien de chaque équipe : chaque tir cadré ou but de l’équipe adverse lui compte un tir adverse cadré (les tirs non cadrés ne comptent pas), chaque but un but encaissé (ratio 1 − buts encaissés ÷ tirs adverses cadrés). S’il n’y a pas eu de changement de gardien, <strong><Icone nom="fin" /> Fin du match</strong> le reconnaît « gardien tout le match » : il est noté seulement sur l’efficacité collective et la défense et gardien (10 points ramenés sur 20). Un joueur de champ passé gardien garde le barème commun 6/4/4/6. Les compteurs s’actualisent à chaque match et la note reste <strong>provisoire</strong> (ratio en cours sur les matchs disputés) ; la <strong>note finale</strong> est calculée à la clôture de l’évaluation (<Icone nom="stop" /> Clôturer). <strong><Icone nom="annuler" /> Annuler la dernière action</strong> défait aussi ce qui a été compté au gardien. À la fin, <strong><Icone nom="fin" /> Fin du match</strong> : touchez l’équipe gagnante (ou « Match nul ») ; chaque joueur compte un match joué, ceux de l’équipe gagnante un match gagné (efficacité collective). Le même écran existe sur les tablettes du <strong>mode élève</strong> : bouton <strong><Icone nom="match" /> Observer un match (2 équipes)</strong> au-dessus de la liste des camarades (les observateurs ne sont pas dans les équipes). Prévoyez une seule tablette par match pour qu’un même joueur ne soit pas compté deux fois.</p>
        <p><strong><Icone nom="bareme" /> Voir le barème</strong>, en haut de l’écran d’observation, rappelle le barème complet de l’évaluation (aussi sur la fiche de l’évaluation, section « <Icone nom="bareme" /> Barème ») : points de chaque compétence, paliers, niveaux, mode de calcul.</p>
        <p>La case <strong>Notes provisoires</strong> affiche ou masque la note calculée à côté de chaque nom : décochez-la si les élèves voient votre écran.</p>
        <Capture nom="obs-par-eleve" alt="Écran d’observation : voyant « Enregistré », compteur, onglets et liste des élèves" />

        <h3>Par élève</h3>
        <ol>
          <li>Touchez le nom de l’élève (« 3/4 critères » indique ce qui est déjà saisi ; une compétence « au choix », comme les six durées de course en demi-fond, compte pour un seul critère).</li>
          <li>Remplissez ses critères. Chaque saisie est enregistrée aussitôt : pas de bouton « Enregistrer ».</li>
          <li>Passez au suivant avec <strong>Suivant ›</strong>, ou revenez avec <strong>‹ Liste des élèves</strong>.</li>
        </ol>
        <Capture nom="obs-fiche-eleve" alt="Fiche d’un élève : vitesse moyenne selon la durée courue" />

        <h3>Par critère</h3>
        <ol>
          <li>Choisissez le critère (par exemple « Vitesse moyenne – 6 min »).</li>
          <li>Pour un critère de temps (course chronométrée) : touchez <strong>Départ</strong> au coup de sifflet, puis le nom de chaque élève à son arrivée. Son temps s’inscrit tout seul.</li>
          <li>Vous pouvez aussi taper les valeurs dans la colonne de droite.</li>
        </ol>
        <Capture nom="obs-par-critere" alt="Vue par critère : vitesse moyenne de chaque élève" />

        <h3>Les types de saisie</h3>
        <div className="defile-x"><table className="tableau">
          <thead><tr><th>Critère</th><th>Comment saisir</th></tr></thead>
          <tbody>
            <tr><td>Temps</td><td>Chronomètre (Démarrer, Tour, Arrêt) ou clavier au format 4:21,69</td></tr>
            <tr><td>Nombre, score, distance</td><td>Boutons − et +, ou clavier</td></tr>
            <tr><td>Plusieurs essais</td><td>Une ligne par essai ; « Retenu » indique la valeur qui compte (meilleur, dernier ou moyenne, selon le barème)</td></tr>
            <tr><td>Un critère au choix</td><td>Remplissez seulement celui que l’élève a réalisé (ex. la vitesse sur la durée courue) : les autres restent vides sans pénaliser</td></tr>
            <tr><td>Écart à un projet</td><td>Tapez la valeur projetée (ex. vitesse projetée) : l’écart avec la valeur réalisée et ses points s’affichent sous la case</td></tr>
            <tr><td>Échelle de niveaux</td><td>Non atteint, Partiellement, Atteint ou Dépassé</td></tr>
            <tr><td>Case à cocher</td><td>« Non saisi » → « <Icone nom="valider" /> Oui » ou « <Icone nom="fermer" /> Non »</td></tr>
            <tr><td>Texte libre</td><td>Clavier ou commentaires rapides (<Icone nom="modifier" /> Modifier la liste). N’entre pas dans la note</td></tr>
          </tbody>
        </table></div>
        <ul>
          <li><strong>Corriger</strong> : retapez la valeur ; pour l’effacer, videz le champ.</li>
          <li><strong>Voyant vert</strong> : tout est enregistré. <strong>Orange</strong> : en attente du réseau, continuez. <strong>Rouge</strong> : touchez-le, puis « Renvoyer maintenant ».</li>
          <li>Un critère non observé ne compte pas zéro : il est ignoré dans la note.</li>
          <li>Avec <strong>Notes provisoires</strong> cochée, les points d’un critère chiffré s’affichent dans sa case (ex. « 8 / 10 pts » pour une vitesse).</li>
        </ul>
      </Chapitre>

      <Chapitre id="eleves" {...p}>
        <p>Des élèves observateurs saisissent les résultats de leurs camarades sur une tablette. <strong>Aucun compte élève</strong> : chacun touche son nom. Une tablette peut servir à <strong>deux élèves</strong> (un binôme). Les élèves ne voient ni la note finale, ni les bilans, ni les autres classes ; seuls les points des critères chiffrés (ex. vitesse sur 10, écart au projet) s’affichent dans la case de saisie. Les noms s’affichent en prénom + initiale.</p>
        <ul>
          <li><strong>Sans internet</strong> : tout fonctionne hors ligne ; le wifi est une option.</li>
          <li><strong>Traçabilité</strong> : chaque saisie est enregistrée au nom de l’élève observateur et de la tablette. Vous pouvez écarter une tablette douteuse.</li>
          <li><strong>Pré-requis</strong> : une évaluation <strong>en cours</strong> et un code enseignant à 4 chiffres, que vous choisissez.</li>
        </ul>

        <h3>1. Préparer la séance (vous)</h3>
        <ol>
          <li>Sur l’écran d’observation de l’évaluation (en cours), touchez <strong><Icone nom="modeEleve" /> Mode élève (tablettes)</strong>.</li>
          <li>Saisissez votre <strong>code enseignant (4 chiffres)</strong>. Il n’est jamais montré aux élèves : retenez-le.</li>
          <li>Choisissez comment distribuer la séance :
            <ul>
              <li><strong><Icone nom="qr" /> QR code pour les tablettes</strong> : chaque tablette le scanne avec son appareil photo (le plus rapide) ;</li>
              <li><strong><Icone nom="envoyer" /> Fichier de séance</strong> : si le QR ne passe pas ; sur la tablette, écran d’accueil de l’application → <strong><Icone nom="modeEleve" /> Je suis élève</strong> → choisir le fichier ;</li>
              <li><strong><Icone nom="appareil" /> Sur cet appareil</strong> : une seule tablette qui passe de main en main.</li>
            </ul>
          </li>
        </ol>
        <Capture nom="el-preparer" alt="Page Mode élève : code à 4 chiffres et trois façons de lancer la séance" />
        <div className="message info petit">Les tablettes n’ont ni compte ni mot de passe : à chaque séance, il suffit de scanner le nouveau QR code, qui ouvre directement le mode élève. Ajoutez ÉvalEPS à l’écran d’accueil de chaque tablette et ouvrez-la une fois avec internet : ensuite elle démarre même sans réseau.</div>
        <div className="message info petit">Pendant la séance, la tablette <strong>ne se verrouille jamais</strong> : le mode élève n’a ni code ni délai, et l’application garde l’écran allumé (vérifiez « <Icone nom="ecran" /> Écran maintenu allumé » dans l’espace enseignant de la tablette). Si le navigateur ne le permet pas, réglez la mise en veille de la tablette sur « Jamais » le temps du cours. Si la page se recharge, l’élève retrouve son nom et le camarade qu’il observait. Pour empêcher les élèves de quitter l’application : Accès guidé (iPad : Réglages → Accessibilité) ou épinglage de l’écran (Android).</div>

        <h3>2. Sur la tablette (élèves)</h3>
        <ol>
          <li><strong>« Qui êtes-vous ? »</strong> : l’élève observateur touche <strong>son propre nom</strong>. À deux sur la tablette, son binôme touche aussi le sien. Puis <strong>Commencer</strong> (ou <strong>Commencer à deux</strong>).</li>
          <li><strong>« Qui observes-tu ? »</strong> : il touche le camarade à observer ; le compteur (ex. 1/4) indique les critères déjà remplis.</li>
          <li>Il saisit (chrono, + / −, niveaux). Chaque touche est enregistrée (« <Icone nom="valider" /> Enregistré »). Les points des critères chiffrés s’affichent dans la case ; la note finale n’est jamais montrée. <strong>Suivant ›</strong> passe au camarade suivant, <strong>‹ Liste des camarades</strong> revient à la liste.</li>
          <li>En binôme, les deux noms apparaissent en tête de la liste (« binôme ») : chacun peut observer l’autre, par exemple l’un court pendant que l’autre saisit. Une saisie sur l’un des deux est enregistrée au nom de l’autre ; une saisie sur un autre camarade, au nom des deux. Les deux évaluations restent indépendantes : chaque élève du binôme a ses propres valeurs et sa propre note.</li>
          <li>Changement d’observateur : <strong>Ce n’est pas moi</strong> (ou <strong>Ce n’est pas nous</strong>), puis les nouveaux élèves touchent leur nom.</li>
        </ol>
        <div className="aide-galerie">
          <Capture tablette nom="el-qui-es-tu" alt="« Qui êtes-vous ? » : deux élèves choisissent leur nom pour observer en binôme" />
          <Capture tablette nom="el-liste" alt="« Qui observes-tu ? » : le binôme en tête de liste, puis les camarades" />
        </div>
        <Capture tablette nom="el-criteres" alt="Saisie des critères pour un camarade" />
        <p className="petit muet">À dire aux élèves : « Touche ton vrai nom, n’observe que les camarades qu’on t’a attribués, ne touche pas au bouton Enseignant. »</p>

        <h3>3. Reprendre la main</h3>
        <ol>
          <li>Touchez <strong><Icone nom="verrou" /> Enseignant</strong> en haut à droite, tapez votre code, <strong>Valider</strong>. Après 5 erreurs, la tablette se bloque 30 secondes.</li>
          <li>L’<strong>Espace enseignant</strong> affiche le nombre de saisies par observateur ou par binôme. Donnez un <strong>nom à la tablette</strong> (« Tablette 7 ») : il apparaîtra à l’import.</li>
          <li><strong>Reprendre le mode élève</strong> rend la tablette aux élèves sans rien effacer.</li>
        </ol>
        <div className="aide-galerie">
          <Capture tablette nom="el-code" alt="Accès enseignant : code à 4 chiffres" />
          <Capture tablette nom="el-espace" alt="Espace enseignant sur la tablette" />
        </div>

        <h3>4. Tablettes partagées entre enseignants</h3>
        <p>Si un collègue scanne sa séance sur une tablette qui contient encore vos saisies non récupérées, <strong>elles ne sont pas écrasées</strong> : sa séance est mise en attente (bandeau orange) et seul votre code ouvre l’espace enseignant. Récupérez vos saisies, puis touchez <strong>Terminer, effacer et passer à la nouvelle séance</strong> : la séance du collègue démarre aussitôt.</p>
        <p className="petit muet"><strong>Ignorer la nouvelle séance</strong> annule la séance en attente. Une tablette sans saisie en cours passe directement à la nouvelle séance.</p>
        <Capture nom="el-attente" alt="Bandeau « Nouvelle séance en attente » sur une tablette partagée" />
      </Chapitre>

      <Chapitre id="recuperer" {...p}>
        <p>À la fin d’une séance en mode élève, les saisies sont <strong>sur chaque tablette</strong>. Rapatriez-les avant d’effacer les tablettes. Tout se fait depuis la page <strong>Mode élève</strong> de l’évaluation, section « Récupérer les saisies des tablettes ».</p>
        <ul>
          <li>Sur chaque tablette : <strong><Icone nom="verrou" /> Enseignant</strong> → votre code → <strong>Valider</strong>. Remplissez <strong>Nom de cette tablette</strong> (« Tablette 7 ») : il apparaîtra dans le récapitulatif.</li>
          <li>Vous pouvez récupérer pendant la séance (à la mi-temps), puis de nouveau à la fin : les saisies déjà importées ne sont pas dupliquées.</li>
        </ul>
        <div className="defile-x"><table className="tableau">
          <thead><tr><th>Méthode</th><th>Sur la tablette (<Icone nom="verrou" /> Enseignant → code)</th><th>Sur votre appareil</th></tr></thead>
          <tbody>
            <tr><td><strong>QR code</strong> (sans réseau, recommandé)</td><td><Icone nom="qr" /> Montrer le QR code des saisies</td><td><Icone nom="camera" /> Scanner les QR codes des tablettes → Terminer le scan</td></tr>
            <tr><td><strong>Fichier</strong></td><td><Icone nom="envoyer" /> Envoyer les saisies par fichier</td><td><Icone nom="importer" /> Choisir les fichiers de saisies</td></tr>
            <tr><td><strong>Wifi</strong> (si configuré dans <Link to="/compte">Mon compte</Link>)</td><td>Rien : envoi automatique</td><td>Panneau <Icone nom="wifi" /> En direct (wifi), page laissée ouverte</td></tr>
            <tr><td><strong>Sur cet appareil</strong></td><td>Terminer et intégrer les saisies</td><td>Rien à faire</td></tr>
          </tbody>
        </table></div>

        <h3>Par QR code</h3>
        <ol>
          <li>Sur la tablette : <strong><Icone nom="qr" /> Montrer le QR code des saisies</strong>. S’il y a beaucoup de saisies, le QR est découpé en parties (« QR code 1 sur 3 ») : utilisez <strong>Suivant ›</strong>.</li>
          <li>Sur votre appareil : <strong><Icone nom="camera" /> Scanner les QR codes des tablettes</strong>, autorisez la caméra, visez chaque QR code (toutes les parties, toutes les tablettes, dans n’importe quel ordre).</li>
          <li>Chaque tablette passe à <strong>Complet</strong>. Touchez <strong>Terminer le scan</strong>.</li>
        </ol>
        <div className="aide-galerie">
          <Capture tablette nom="rec-qr-tablette" alt="QR code des saisies affiché par la tablette" />
          <Capture nom="rec-scan" alt="Scan en cours sur l’appareil de l’enseignant" />
        </div>
        <p className="petit muet">Astuce : luminosité de la tablette au maximum, à 20–30 cm de la caméra, sans reflet.</p>

        <h3>Par fichier</h3>
        <ol>
          <li>Sur la tablette : <strong><Icone nom="envoyer" /> Envoyer les saisies par fichier</strong> (AirDrop, Bluetooth, ENT… ou dossier Téléchargements).</li>
          <li>Sur votre appareil : <strong><Icone nom="importer" /> Choisir les fichiers de saisies</strong> (plusieurs d’un coup).</li>
        </ol>
        <p className="petit muet">Le fichier ne contient aucun nom d’élève ni aucune note. Supprimez-le de la messagerie ou de la clé USB une fois importé.</p>

        <h3>Par wifi</h3>
        <p>Si la synchronisation est configurée (<Link to="/compte">Mon compte</Link> → Synchronisation wifi, avec un projet Supabase gratuit) et que la séance a été lancée par QR code, la séance s’ouvre aussi sur le serveur et il n’y a rien à faire. Le voyant de chaque tablette indique 🟢 Envoyé, 🟡 Envoi… ou 🔴 Hors connexion (les saisies repartent au retour du wifi). Sur votre page, le panneau <strong><Icone nom="wifi" /> En direct (wifi)</strong> intègre les saisies au fur et à mesure. <strong>Gardez cette page ouverte</strong> pendant la séance. En fin de cours : <strong>Fermer la séance et effacer du serveur</strong> ; les tablettes affichent « Séance fermée ». Une tablette restée hors connexion se récupère par QR code ou fichier.</p>
        <Capture nom="rec-wifi" alt="Panneau En direct (wifi) : saisies intégrées, alerte doublon, bouton Exclure" />

        <h3>Vérifier puis importer</h3>
        <ul>
          <li>Après un scan ou le choix des fichiers, rien n’est encore enregistré. Le récapitulatif indique le nombre de saisies à importer et une ligne par observateur, avec sa tablette.</li>
          <li>Certaines saisies peuvent être ignorées : <em>plus anciennes que vos données</em> (la valeur la plus récente gagne), <em>pour un élève ou un critère inconnu</em> (retiré depuis), <em>d’une autre évaluation</em> (fichier mélangé par erreur).</li>
          <li>Une alerte <Icone nom="alerte" /> signale un élève choisi sur deux tablettes : la seconde est déjà cochée <strong>Exclure</strong>.</li>
          <li>Touchez <strong>Importer</strong> : les résultats sont recalculés. <strong>Annuler</strong> abandonne sans rien enregistrer. Réimporter une tablette ne crée pas de doublon.</li>
          <li>Une tablette cochée Exclure est importée quand même, mais ses saisies sont marquées douteuses et ne comptent pas dans les notes.</li>
        </ul>
        <Capture nom="rec-import" alt="Récapitulatif avant import : observateur, tablette, nombre de saisies, case Exclure" />
        <p>Ensuite, la liste <strong>Saisies des élèves déjà intégrées</strong> permet d’<strong>Exclure la tablette</strong> (saisies visibles mais hors calcul) ou de la <strong>Réintégrer</strong>. Dans l’observation, ces valeurs portent la mention « <Icone nom="modeEleve" /> Saisi par … » et se corrigent comme d’habitude. Le badge <strong>Nom sur plusieurs tablettes</strong> signale un élève choisi sur deux tablettes, seul ou dans un binôme. Chaque import, exclusion ou réintégration est inscrit au journal de l’évaluation.</p>
        <Capture nom="rec-integrees" alt="Saisies des élèves déjà intégrées, avec le bouton Exclure la tablette" />
      </Chapitre>

      <Chapitre id="fin" {...p}>
        <ul className="aide-coches">
          <li>Les élèves non observés (« 0/4 critères ») sont notés pour la prochaine séance.</li>
          <li>Les saisies de <strong>toutes</strong> les tablettes sont importées et vérifiées.</li>
          <li>Chaque tablette est effacée : <Icone nom="verrou" /> Enseignant → code → <strong>Terminer et effacer la séance de cette tablette</strong>. Si des saisies n’ont pas été récupérées, une confirmation est demandée : répondez Annuler et récupérez-les d’abord. En mode « Sur cet appareil » : <strong>Terminer et intégrer les saisies</strong>.</li>
          <li>Avec le wifi : <strong>Fermer la séance et effacer du serveur</strong>.</li>
          <li>Sauvegarde faite : <Link to="/compte">Mon compte</Link> → <Icone nom="sauver" /> Sauvegarder / restaurer mes données. Avec la sauvegarde automatique, vérifiez qu’elle est « À jour ».</li>
          <li>Quand tout le monde est observé : ouvrez l’évaluation → <strong><Icone nom="stop" /> Clôturer</strong>. Le bilan est prêt dans <Link to="/bilans"><Icone nom="bilans" /> Bilans</Link>.</li>
        </ul>
        <p><strong>Règle d’or : importer, vérifier, puis effacer.</strong> Une tablette effacée ne garde aucune trace de la séance.</p>
        <p className="muet">L’évaluation peut rester « En cours » sur plusieurs séances : vous reprenez là où vous vous étiez arrêté.</p>
        <h3>La sauvegarde automatique</h3>
        <p>Sur ordinateur, avec Chrome ou Edge : <Link to="/compte#sauvegarde">Mon compte → Sauvegarde automatique</Link>.</p>
        <ol>
          <li>Tapez deux fois un <strong>mot de passe</strong> et notez-le : sans lui, la sauvegarde ne pourra pas être rouverte.</li>
          <li><strong><Icone nom="ouvrir" /> Choisir le dossier et activer</strong> : prenez un emplacement validé par votre établissement (clé USB, dossier de l’établissement), pas un espace en ligne personnel.</li>
          <li>C’est tout : le fichier se met à jour quand vos données changent et qu’ÉvalEPS est ouvert, même sans réseau. Celui du jour d’utilisation précédent est gardé à côté.</li>
        </ol>
        <Capture nom="sauvegarde-auto" alt="Sauvegarde automatique : mot de passe à taper deux fois, puis bouton « Choisir le dossier et activer »" />
        <p className="muet">Sur iPhone, iPad et les autres navigateurs, un bandeau vous rappelle de sauvegarder 7 jours après la dernière sauvegarde, si vos données ont changé. Pour rouvrir une sauvegarde : Mon compte → Restaurer.</p>
        <p className="muet"><strong>Supprimer une évaluation</strong> (erreur, essai, évaluation abandonnée) : ouvrez-la → <strong><Icone nom="supprimer" /> Supprimer l’évaluation</strong>, en bas de la fiche. Ses observations et ses notes sont effacées avec elle : exportez d’abord le bilan si vous voulez en garder une trace.</p>
        <p className="muet"><strong>Supprimer une activité</strong> (le modèle avec ses critères et ses barèmes) : <Link to="/evaluations?onglet=activites">Évaluations → Activités (référentiel)</Link> → ouvrez l’activité → <strong><Icone nom="supprimer" /> Supprimer l’activité</strong>, en bas de la page. Les évaluations déjà créées avec elle gardent leur barème, leurs observations et leurs notes ; seul « Reprendre le barème de l’activité » n’est plus possible. Seuls l’auteur de l’activité et l’administrateur peuvent la supprimer.</p>
        <Capture nom="activite-supprimer" alt="Fenêtre de confirmation avant de supprimer une activité : les évaluations créées avec elle gardent leur barème et leurs notes" />
      </Chapitre>

      <Chapitre id="outils" {...p}>
        <p>Menu <Link to="/outils"><Icone nom="outils" /> Outils</Link> : des outils de terrain, sans réseau. Rien n’est enregistré dans les évaluations ni envoyé.</p>
        <ul>
          <li><strong><Icone nom="chrono" /> Chronomètre de course</strong> : choisissez la classe (décochez les absents) ou des dossards, indiquez la longueur du tour, puis <strong><Icone nom="lecture" /> Départ</strong>. Touchez un coureur à chaque passage : tours, temps au tour et vitesse moyenne s’affichent ; <Icone nom="annuler" /> annule son dernier passage. Le chronomètre continue si la page se recharge.</li>
          <li><strong><Icone nom="chronos" /> Chronos simultanés</strong> : à chaque ouverture, choisissez le nombre de chronomètres (1 à 12 ; « Reprendre les chronos en cours » si des temps tournent encore, « <Icone nom="nombre" /> Changer le nombre » ensuite). Jusqu’à 6 chronos, ils remplissent l’écran sans défilement, avec de gros boutons. Chacun avec son nom, son <strong><Icone nom="lecture" /> Départ / <Icone nom="stop" /> Stop</strong> et ses temps intermédiaires (<strong><Icone nom="chrono" /> Tour</strong>) ; boutons « Tout démarrer » et « Tout arrêter ». Pratique pour des ateliers ou des départs décalés.</li>
          <li><strong><Icone nom="natation" /> Chronomètre natation (6 lignes)</strong> : choisissez le bassin (25 m, 50 m…), la classe, un nageur et un contrat par ligne (6, 9, 12 min ou temps libre), puis <strong><Icone nom="lecture" /> Départ</strong>. Touchez <strong>+ Longueur</strong> à chaque mur : longueurs, distance et temps de la dernière longueur s’affichent. Avec un contrat, la ligne s’arrête seule à la fin (bip à 1 min de la fin, puis long bip) ; sinon touchez <strong><Icone nom="fin" /> Arrivée</strong>. <strong>Nouvelle course</strong> garde les résultats dans un tableau. <strong>Reporter dans une évaluation</strong> : choisissez l’évaluation Natation en cours ; les longueurs vont dans le critère du contrat de chaque élève (meilleure course retenue), après un aperçu à cocher. Les nageurs doivent avoir été choisis dans la liste de la classe.</li>
          <li><strong><Icone nom="competition" /> Compétition natation (6 nageurs)</strong> : sans noms à saisir. <strong><Icone nom="depart" /> Départ</strong> lance les 6 chronos (« Faux départ » l’annule tant que personne n’est arrivé) ; à l’arrivée, touchez le gros bouton <strong>Ligne 1</strong> à <strong>Ligne 6</strong> : le chrono de la ligne s’arrête, place et temps s’affichent (<Icone nom="annuler" /> annule une erreur). <strong><Icone nom="valider" /> Valider la série</strong> range les temps dans le classement de toutes les séries, à copier d’un bouton.</li>
          <li><strong><Icone nom="fractionne" /> Minuteur de fractionné</strong> : travail, récupération, répétitions (raccourcis 30/30, 15/15…). Un bip marque chaque changement, avec un décompte 3-2-1. Montez le son de l’appareil.</li>
          <li><strong><Icone nom="calculs" /> Vitesse et temps de passage</strong> : distance et temps → vitesse et allure ; VMA et % → vitesse visée et temps de passage à chaque plot, pour une distance ou une durée.</li>
          <li><strong><Icone nom="des" /> Tirage d’équipes</strong> : équipes au hasard dans la classe, effectifs égaux à un près, avec mixité filles / garçons. Les élèves inaptes sont décochés d’office.</li>
          <li><strong><Icone nom="bareme" /> Noter une course au score</strong> (activité Course d’orientation) : technique 6, stratégie 6, efficience 5, sécurité 3. Sur la fiche de l’évaluation, ouvrez <strong>Réglages de l’épreuve</strong> : temps limite, ratio de référence (classe, filles et garçons, groupes ou valeur fixée), retard et arrondi. Dans <strong>Observer</strong>, touchez un niveau N1 à N4, puis ajustez au demi-point. Les balises et le temps se saisissent, ou viennent de la course. Quand un élève bat le record de ratio, les notes des autres sont recalculées, sauf si elles sont verrouillées.</li>
          <li><strong><Icone nom="qr" /> Course au score : équipes et fiches</strong> : sur la fiche de l’évaluation, ouvrez <strong>Balises, équipes et fiches</strong>. Choisissez le nombre de balises (16 au plus) et les équipes, en <strong>solo ou en duo</strong>, puis imprimez les <strong>affiches</strong> et les <strong>fiches</strong> : 32 fiches différentes, deux par feuille A4, chacune avec le QR code de son équipe. Avec les prénoms, elles valent pour cette classe ; sans les prénoms, vous photocopiez le même jeu pour toutes vos classes (à 100 %, sans réduire). L’élève fait des croix dans les mêmes carrés que sur l’affiche, puis poinçonne la case. Démarrez l’évaluation et, dans <strong>Observer</strong>, onglet <strong>Course</strong> : <strong>Préparer le départ</strong>, <strong>Départ groupé</strong> ou équipe par équipe, puis <strong>Lire les fiches</strong> à l’arrivée. Le temps, les balises, le ratio et la note d’efficience se remplissent seuls, sans réseau, pour les deux élèves d’un duo. Une balise « à vérifier » compte comme non trouvée tant que vous ne l’avez pas touchée. Pour une autre classe, reprenez les mêmes balises : les affiches restent bonnes.</li>
          <li><strong><Icone nom="orientation" /> Course d’orientation (outil)</strong> : pour une course par équipe, en étoile ou sans évaluation, ouvrez l’outil depuis le menu Outils. <strong>Préparer</strong> : les balises (numéro, code à rapporter, points), le format (course au score, parcours complet ou étoile), le délai de retour, puis les équipes tirées au hasard, à ajuster élève par élève. <strong>Course</strong> : départ groupé ou équipe par équipe ; touchez <strong><Icone nom="fin" /> Retour</strong> à l’arrivée, puis les balises (1 fois juste, 2 fois fausse). Une équipe qui dépasse le délai passe en rouge, avec un bip si l’écran est resté ouvert sur l’outil. <Icone nom="annuler" /> annule un départ ou un retour. <strong>Résultats</strong> : classement, puis <strong>Reporter dans une évaluation</strong> donne à chaque élève le résultat de son équipe, après aperçu. La course reste sur l’appareil si l’application se ferme ou se verrouille ; les parcours aussi, mais ils ne sont pas dans le fichier de sauvegarde.</li>
          <li><strong><Icone nom="qr" /> Fiches lues par la caméra</strong> (course d’orientation, 16 balises au plus) : dans <strong>Préparer</strong>, imprimez les <strong>affiches</strong> des balises, chacune avec son motif de neuf carrés, et une <strong>fiche</strong> par équipe (deux par feuille A4). À chaque balise, l’équipe fait une croix dans les mêmes carrés sur sa fiche, à côté du bon numéro, puis poinçonne la case au bord : <strong>le motif remonte le résultat, le poinçon prouve le passage</strong>. Pendant la <strong>Course</strong>, touchez <strong>Lire les fiches des équipes</strong> et posez l’appareil à l’arrivée. Le QR code enregistre l’heure de retour, puis chaque motif est comparé à celui de la balise : juste, faux, non trouvée, ou « à vérifier » en orange (croix oubliée, trait trop clair). Vous gardez le dernier mot : touchez la balise pour corriger. Une fiche retirée trop vite est signalée « pas encore lue ». Vous contrôlez les poinçons d’un coup d’œil ; la caméra peut aussi le faire si vous lui apprenez vos pinces (papier épais et fond noir). Les motifs restent les mêmes d’une classe à l’autre : <strong>Changer les motifs</strong> en crée d’autres, avec de nouvelles affiches. Les images ne sont ni gardées ni envoyées.</li>
          <li><strong><Icone nom="score" /> Tableau de score</strong> : deux équipes, +1 / +2 / +3 / −1, en grand.</li>
        </ul>
        <p className="muet">Pendant le chronomètre, le fractionné et le score, l’écran reste allumé.</p>
      </Chapitre>

      <Chapitre id="securite" {...p}>
        <ul>
          <li><strong>Mode établissement</strong> (vos vraies classes) : l’application démarre vide et s’ouvre avec <strong>votre code de verrouillage</strong> (6 caractères minimum). Elle se verrouille seule après 10 minutes sans activité et à chaque fermeture ; bouton <strong><Icone nom="verrou" /> Verrouiller</strong> pour la fermer tout de suite. Changer le code : <Link to="/compte">Mon compte</Link> → Changer mon code. Le premier compte créé est responsable de l’appareil : il autorise l’ajout d’un collègue et peut lui redonner un code. La démonstration (données fictives) reste à part, sans jamais se mélanger.</li>
          <li><strong>Code du mode élève</strong> : votre code enseignant à 4 chiffres, choisi à chaque lancement du mode élève. Sans lui, impossible d’ouvrir l’espace enseignant de la tablette ni d’en récupérer les saisies.</li>
          <li><strong>Ce qui circule</strong> : le QR code et le fichier de séance contiennent la liste (prénom + initiale, et sexe F / M si l’évaluation a des barèmes filles / garçons), les critères et le barème des critères chiffrés ; les QR codes et fichiers de saisies ne contiennent aucun nom ni aucune note. Le serveur wifi ne reçoit que des identifiants et des valeurs.</li>
          <li><strong>Où sont les données</strong> : sur votre appareil. Activez la sauvegarde automatique ou faites des sauvegardes régulières (voir « En fin de séance »), et ne videz pas les données du navigateur.</li>
          <li><strong>Fin d’année</strong> : à partir du 1er juin, un bandeau rappelle de supprimer les données de l’année <strong>avant le 15 août</strong>. Dans <Link to="/confidentialite#fin-annee">Données et confidentialité → Fin d’année</Link> : 1. sauvegardez (avec mot de passe), 2. choisissez l’année, tapez-la pour confirmer, puis <strong>Supprimer définitivement</strong>. La sauvegarde automatique ne remplace pas l’étape 1 : elle suit la suppression ; effacez aussi son fichier « precedente ». Un enseignant supprime ses classes ; l’administrateur, toutes les classes de l’année. Après le 15 août, le bandeau passe au rouge.</li>
          <li><strong>Pas de dictée vocale</strong> dans l’application, pour qu’aucune voix ne parte vers un service extérieur.</li>
        </ul>
        <p>Voir aussi <Link to="/confidentialite"><Icone nom="verrou" /> Données et confidentialité</Link>.</p>
      </Chapitre>

      <Chapitre id="problemes" {...p}>
        <div className="defile-x"><table className="tableau">
          <thead><tr><th>Problème</th><th>Solution</th></tr></thead>
          <tbody>
            <tr><td>L’évaluation n’apparaît pas dans Observer, ou le mode élève est grisé</td><td>Elle est en brouillon ou clôturée : <Icone nom="lecture" /> Démarrer (en cours)</td></tr>
            <tr><td>L’application ne s’ouvre pas au gymnase</td><td>Ouvrez-la une fois avec internet sur cet appareil avant le cours</td></tr>
            <tr><td>« Application verrouillée » sur mon appareil</td><td>Tapez votre code de verrouillage ; code oublié : le responsable de l’appareil vous en redonne un (Mon compte → Comptes de cet appareil)</td></tr>
            <tr><td>Voyant orange, ou 🔴 Hors connexion sur une tablette</td><td>Pas de réseau : continuez, rien n’est perdu</td></tr>
            <tr><td>« La sauvegarde automatique attend votre autorisation » ou « n’a pas pu écrire »</td><td>Touchez Autoriser ; ou branchez la clé USB, puis Réessayer</td></tr>
            <tr><td>Un élève est grisé</td><td>Il est noté inapte dans sa fiche</td></tr>
            <tr><td>Une note provisoire affiche « — »</td><td>Moins de la moitié du barème est observée</td></tr>
            <tr><td>La tablette ne lit pas le QR code de séance</td><td>Luminosité au maximum, ou fichier de séance</td></tr>
            <tr><td>La caméra ne s’ouvre pas pour scanner</td><td>Autorisez l’appareil photo dans le navigateur, ou passez par les fichiers</td></tr>
            <tr><td>Une tablette reste « Incomplet » au scan</td><td>Une partie du QR n’a pas été lue : revenez dessus avec ‹ Précédent sur la tablette</td></tr>
            <tr><td>Un élève a touché le mauvais nom, ou est sur deux tablettes</td><td>« Ce n’est pas moi » sur la tablette ; à l’import, laissez cochée « Exclure » pour la mauvaise</td></tr>
            <tr><td>« Nouvelle séance en attente » sur une tablette</td><td>Récupérez d’abord les saisies de la séance précédente, puis Terminer, effacer et passer</td></tr>
            <tr><td>« Terminer le scan » est grisé</td><td>Aucune tablette n’est encore complète</td></tr>
            <tr><td>Des saisies sont « plus anciennes que vos données »</td><td>Normal après une réimportation ou une correction : votre valeur la plus récente est conservée</td></tr>
            <tr><td>« … d’une autre évaluation »</td><td>Importez-le depuis la page Mode élève de la bonne évaluation</td></tr>
            <tr><td>Le fichier de saisies n’apparaît pas</td><td>Cherchez dans le dossier Téléchargements de la tablette, ou passez par le QR code</td></tr>
            <tr><td>Je me suis trompé d’élève</td><td>Ouvrez la bonne fiche et retapez la valeur ; videz le champ de la mauvaise fiche</td></tr>
            <tr><td>« Trop d’essais » sur le code</td><td>Attendez 30 secondes</td></tr>
            <tr><td>Code enseignant oublié</td><td>Les saisies de cette tablette ne peuvent plus être récupérées : notez toujours le code</td></tr>
          </tbody>
        </table></div>
      </Chapitre>
      <MentionAuteur />
    </div>
  );
}
