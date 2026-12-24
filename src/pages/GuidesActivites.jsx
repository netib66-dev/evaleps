import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icone from '../composants/Icone.jsx';
import Capture from '../composants/CaptureAide.jsx';

// Un guide par activité, affiché dans l'Aide. Les documents à partager (un par activité) reprennent ce même texte :
// après une modification ici, les mettre à jour aussi.

const Tableau = ({ entete, lignes }) => (
  <div className="defile-x"><table className="tableau">
    <thead><tr>{entete.map((t) => <th key={t}>{t}</th>)}</tr></thead>
    <tbody>{lignes.map((l, i) => <tr key={i}>{l.map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody>
  </table></div>
);

const Demarrer = () => <><strong><Icone nom="lecture" /> Démarrer (en cours)</strong> : le mode, la note maximale et l’arrondi ne changent plus ensuite</>;

function DemiFond() {
  return (
    <>
      <p>L’élève choisit une durée de course (1 min 30, 3 min, 4 min 30, 6 min, 9 min ou 12 min), annonce la vitesse qu’il pense tenir, puis court. Vous relevez sa vitesse moyenne.</p>
      <h3>Avant le cours</h3>
      <ol>
        <li><Link to="/evaluations">Évaluations</Link> → <strong><Icone nom="ajouter" /> Nouvelle évaluation</strong> → activité <strong>Demi-fond – course de durée</strong>.</li>
        <li>Cochez <strong>Appliquer les barèmes différenciés filles / garçons</strong>. La case est décochée au départ : sans elle, tous les élèves sont notés sur un barème commun, entre celui des filles et celui des garçons. Le sexe doit être renseigné dans la fiche de l’élève.</li>
        <li><Demarrer />.</li>
        <li>Mesurez votre tour, et demandez à chaque élève sa durée et sa vitesse projetée. L’outil <Link to="/outils/calculs"><Icone nom="calculs" /> Vitesse et temps de passage</Link> donne les temps à chaque plot à partir de la VMA.</li>
      </ol>
      <h3>Mesurer la vitesse</h3>
      <ul>
        <li><Link to="/outils/chrono"><Icone nom="chrono" /> Chronomètre de course</Link> : choisissez la classe, indiquez la longueur du tour, puis <strong><Icone nom="lecture" /> Départ</strong>. Touchez le coureur à chaque tour : sa vitesse moyenne s’affiche, calculée à son dernier passage.</li>
        <li>Si l’élève s’arrête entre deux passages, prenez plutôt sa distance exacte et sa durée dans <Link to="/outils/calculs">Vitesse et temps de passage</Link> : 1 200 m en 6 min donnent 12 km/h.</li>
        <li>La vitesse ne passe pas seule dans l’évaluation : tapez-la dans la fiche de l’élève.</li>
      </ul>
      <Capture nom="guide-df-chrono" alt="Chronomètre de course : tours, temps et vitesse moyenne de chaque coureur" />
      <h3>Observer</h3>
      <ol>
        <li><Link to="/observations">Observer</Link> → l’évaluation → <strong>Par élève</strong>.</li>
        <li><strong>Performance en course</strong> : remplissez seulement la durée courue. Si plusieurs durées sont remplies, la meilleure compte.</li>
        <li><strong>Projet cohérent</strong> : tapez la vitesse projetée. L’écart avec la vitesse réalisée et les points s’affichent.</li>
        <li>Choisissez un niveau pour l’<strong>engagement</strong> et pour le <strong>rôle d’observateur</strong>.</li>
      </ol>
      <Capture nom="guide-df-projet" alt="Vitesse projetée : l’écart avec la vitesse réalisée et les points se calculent seuls" />
      <h3>Le barème (sur 20)</h3>
      <Tableau entete={['Compétence', 'Points', 'Comment']} lignes={[
        ['Performance en course', '10', 'Vitesse moyenne selon la durée ; un demi-point tous les 0,4 km/h'],
        ['Projet cohérent', '5', 'Écart avec la vitesse projetée : moins de 0,5 km/h → 5 ; de 0,5 à 1 → 3,5 ; jusqu’à 2 → 2 ; plus de 2 → 0,5'],
        ['Engagement dans les séances', '3', 'Quatre niveaux : 0,5 ; 1 ; 2 ; 3'],
        ['Mesure, aide et rôles', '2', 'Quatre niveaux : 0,5 ; 1 ; 1,5 ; 2'],
      ]} />
      <p>Vitesse à tenir, en km/h, pour 5 puis 10 points sur 10 :</p>
      <Tableau entete={['Durée', 'Filles', 'Garçons']} lignes={[
        ['1 min 30', '11 → 15', '13 → 17'], ['3 min', '10 → 14', '12 → 16'], ['4 min 30', '9 → 13', '11 → 15'],
        ['6 min', '8,5 → 12,5', '10 → 14'], ['9 min', '8 → 12', '9 → 13'], ['12 min', '7 → 11', '8 → 12'],
      ]} />
      <h3>Problèmes fréquents</h3>
      <ul>
        <li><strong>Une fille et un garçon ont les mêmes points à la même vitesse</strong> : les barèmes filles / garçons n’étaient pas cochés, ou le sexe n’est pas renseigné.</li>
        <li><strong>Le projet n’a pas de points</strong> : il manque la vitesse réalisée.</li>
      </ul>
    </>
  );
}

function Natation() {
  return (
    <>
      <p>Chaque élève choisit un contrat de 6, 9 ou 12 minutes et nage le plus de longueurs possible. Le chronomètre natation compte les longueurs et les reporte dans l’évaluation.</p>
      <h3>Avant le cours</h3>
      <ol>
        <li><Link to="/evaluations">Évaluations</Link> → <strong><Icone nom="ajouter" /> Nouvelle évaluation</strong> → activité <strong>Natation – Nager long</strong>.</li>
        <li>Le barème compte des <strong>longueurs</strong>, pas des mètres. Vérifiez qu’il convient à votre bassin ; sinon <strong><Icone nom="modifier" /> Modifier le barème</strong>, tant que l’évaluation est en brouillon.</li>
        <li><Demarrer />. Le report n’est possible que dans une évaluation en cours.</li>
        <li>Ouvrez ÉvalEPS une fois avec internet : le chronomètre fonctionne ensuite sans réseau au bord du bassin.</li>
      </ol>
      <h3>Au bord du bassin</h3>
      <ol>
        <li><Link to="/outils/natation"><Icone nom="natation" /> Chronomètre natation (6 lignes)</Link> : choisissez le bassin (20, 25, 33 ou 50 m) et la classe.</li>
        <li>Choisissez un nageur et un contrat par ligne. Prenez les nageurs <strong>dans la liste de la classe</strong> : un nom tapé à la main ne peut pas être reporté.</li>
        <li><strong><Icone nom="lecture" /> Départ</strong>, puis touchez <strong>+ Longueur</strong> à chaque mur. <Icone nom="annuler" /> annule la dernière.</li>
        <li>Un bip prévient à une minute de la fin, puis un long bip arrête la ligne. En temps libre, touchez <strong><Icone nom="fin" /> Arrivée</strong>.</li>
        <li><strong><Icone nom="stop" /> Arrêter</strong>, puis <strong>Nouvelle course</strong> : les résultats sont gardés et les lignes se vident pour la vague suivante.</li>
      </ol>
      <Capture nom="guide-nat-chrono" alt="Chronomètre natation : longueurs, distance et temps restant de chaque ligne" />
      <h3>Reporter les longueurs</h3>
      <p>Sous les résultats, <strong>Reporter dans une évaluation</strong> : choisissez l’évaluation, vérifiez l’aperçu, puis touchez <strong>Reporter</strong>. Chaque nombre de longueurs va dans le contrat de l’élève ; s’il a nagé deux fois le même contrat, sa meilleure course est retenue. Faites-le <strong>avant de fermer l’application</strong> : ces résultats ne sont gardés que le temps de la séance.</p>
      <Capture nom="guide-nat-report" alt="Report des longueurs dans l’évaluation Natation, avec un aperçu à cocher" />
      <h3>Observer la nage</h3>
      <p><Link to="/observations">Observer</Link> → l’évaluation → <strong>Par élève</strong> : choisissez un niveau pour l’utilisation du mur, la respiration, l’équilibre, la gestion de l’effort, les règles et le rôle d’observateur.</p>
      <h3>Le barème (sur 20)</h3>
      <Tableau entete={['Compétence', 'Points', 'Comment']} lignes={[
        ['Performance', '8', 'Nombre de longueurs, selon le contrat'],
        ['Efficacité de la nage', '8', 'Mur, respiration, équilibre, effort : 2 points chacun, en quatre niveaux'],
        ['Règles et sécurité', '2', 'Quatre niveaux : 0,5 à 2'],
        ['Rôle d’observateur', '2', 'Quatre niveaux : 0,5 à 2'],
      ]} />
      <p>Le contrat choisi limite la performance. Dites-le aux élèves avant qu’ils choisissent :</p>
      <Tableau entete={['Contrat', 'Maximum', 'Pour l’atteindre']} lignes={[
        ['6 min', '5 / 8', '12 longueurs et plus'], ['9 min', '6 / 8', '18 longueurs et plus'], ['12 min', '8 / 8', '24 longueurs et plus'],
      ]} />
      <h3>Aussi pour la natation</h3>
      <p><Link to="/outils/competition"><Icone nom="competition" /> Compétition natation (6 nageurs)</Link>, sans noms à saisir : <strong><Icone nom="depart" /> Départ</strong> lance les 6 chronos (« Faux départ » l’annule tant que personne n’est arrivé). À l’arrivée, touchez le gros bouton de la ligne : place et temps s’affichent. <strong><Icone nom="valider" /> Valider la série</strong> range les temps dans le classement, à copier d’un bouton. Ces temps ne vont pas dans l’évaluation.</p>
      <h3>Problèmes fréquents</h3>
      <ul>
        <li><strong>L’évaluation n’est pas proposée au report</strong> : elle est en brouillon, ou elle concerne une autre classe.</li>
        <li><strong>Un nageur n’est pas reporté</strong> : il a nagé en temps libre, ou son nom a été tapé à la main.</li>
      </ul>
    </>
  );
}

function Handball() {
  return (
    <>
      <p>Pendant le match, vous comptez les actions de chaque joueur sur un seul écran, pour les deux équipes à la fois. ÉvalEPS calcule les ratios.</p>
      <h3>Avant le cours</h3>
      <ol>
        <li><Link to="/evaluations">Évaluations</Link> → <strong><Icone nom="ajouter" /> Nouvelle évaluation</strong> → activité <strong>Handball – tirs, balles perdues et défense</strong>.</li>
        <li><Demarrer />.</li>
        <li>Pour gagner du temps, préparez vos équipes dans <Link to="/classes">Classes</Link> → <strong>Groupes</strong> : vous les reprendrez d’un geste.</li>
      </ol>
      <h3>Composer les équipes</h3>
      <ol>
        <li><Link to="/observations">Observer</Link> → l’évaluation : l’onglet <strong><Icone nom="match" /> Match (2 équipes)</strong> s’ouvre.</li>
        <li>Reprenez un groupe, ou touchez un élève : 1 fois → équipe A, 2 fois → équipe B, 3 fois → aucune.</li>
        <li>Choisissez le <Icone nom="gardien" /> <strong>gardien</strong> de chaque équipe, puis <strong><Icone nom="lecture" /> Commencer le match</strong>.</li>
      </ol>
      <Capture nom="guide-hb-equipes" alt="Composition des deux équipes et choix des gardiens" />
      <h3>Pendant le match</h3>
      <ol>
        <li>Touchez le joueur, puis l’action : tir cadré, tir non cadré, but, balle perdue ou interception. C’est enregistré aussitôt.</li>
        <li>Une erreur ? <strong><Icone nom="annuler" /> Annuler la dernière action</strong> défait aussi ce qui a été compté au gardien.</li>
        <li>Le gardien se compte tout seul : chaque tir cadré ou but adverse lui ajoute un tir adverse, chaque but un but encaissé.</li>
        <li>S’il change, choisissez le nouveau gardien en haut de la colonne de l’équipe.</li>
      </ol>
      <Capture nom="guide-hb-match" alt="Match en cours : score, gardiens et actions de chaque joueur" />
      <Capture nom="guide-hb-action" alt="Les actions à compter, après avoir touché un joueur" />
      <h3>Fin du match</h3>
      <p><strong><Icone nom="fin" /> Fin du match</strong> : touchez l’équipe gagnante, ou <strong>Match nul</strong>. Chaque joueur compte un match joué, ceux de l’équipe gagnante un match gagné. Les équipes restent prêtes pour le match suivant.</p>
      <h3>Le barème (sur 20)</h3>
      <Tableau entete={['Compétence', 'Points', 'Comment']} lignes={[
        ['Efficacité individuelle', '6', 'Tir cadré +1, but +2, tir non cadré −1, rapportés aux tirs tentés. Aucun tir tenté : 0'],
        ['Efficacité collective', '4', 'Matchs gagnés ÷ matchs joués'],
        ['Conservation de la balle', '4', 'Balles perdues : 0 ou 1 → le maximum ; 2 ou 3 → deux tiers ; 4 ou 5 → un tiers ; 6 et plus → 0'],
        ['Défense et gardien', '6', 'Interceptions : 3 et plus → le maximum ; 2 → deux tiers ; 1 → un tiers'],
      ]} />
      <ul>
        <li><strong>Gardien tout le match</strong> (reconnu s’il n’y a pas eu de changement) : noté sur l’efficacité collective et sur ses arrêts (1 − buts encaissés ÷ tirs adverses cadrés), soit 10 points ramenés sur 20. S’il joue plusieurs matchs, c’est le dernier qui décide.</li>
        <li><strong>Joueur de champ passé gardien</strong> : barème commun ; sa défense est la moyenne de ses interceptions et de ses arrêts.</li>
      </ul>
      <h3>À savoir</h3>
      <ul>
        <li><strong>Les compteurs s’additionnent d’un match à l’autre</strong>, balles perdues comprises. Faites jouer le même nombre de matchs à chacun pour comparer.</li>
        <li>La note reste <strong>provisoire</strong> pendant les matchs ; elle devient finale quand vous touchez <strong><Icone nom="stop" /> Clôturer</strong>.</li>
        <li>Les élèves peuvent compter eux-mêmes en <strong>mode élève</strong> (<strong>Observer un match</strong>) : une seule tablette par match, sinon un joueur serait compté deux fois.</li>
      </ul>
    </>
  );
}

function Orientation() {
  return (
    <>
      <p>Course au score : dans un temps limité, chaque élève ou duo trouve le plus de balises possible. Il coche et poinçonne une fiche en papier ; l’appareil la lit à l’arrivée et remplit l’évaluation.</p>
      <h3>1. Préparer l’épreuve</h3>
      <ol>
        <li><Link to="/evaluations">Évaluations</Link> → <strong><Icone nom="ajouter" /> Nouvelle évaluation</strong> → activité <strong>Course d’orientation</strong>.</li>
        <li><strong>Réglages de l’épreuve</strong> : temps limite, ratio de référence (classe, filles et garçons, groupes ou valeur fixée), retard et arrondi.</li>
        <li><strong><Icone nom="qr" /> Balises, équipes et fiches</strong> : nombre de balises (16 au plus), numéros, puis équipes en <strong>solo ou en duo</strong>.</li>
      </ol>
      <h3>2. Imprimer</h3>
      <ul>
        <li><strong><Icone nom="pdf" /> Affiches (PDF)</strong> : une par balise, avec son motif. Accrochez la pince à côté.</li>
        <li><strong><Icone nom="pdf" /> Fiches (PDF)</strong> : une par équipe, avec son QR code ; deux par feuille A4. Imprimez et photocopiez à 100 %, sans réduire.</li>
        <li><strong>Avec les prénoms</strong>, le jeu vaut pour cette classe. <strong>Sans les prénoms</strong>, vous photocopiez le même jeu de 32 fiches pour toutes vos classes.</li>
        <li>Prévoyez un support rigide et un crayon bien noir ou un stylo par équipe.</li>
        <li>Pour une autre classe, <strong>reprenez les balises déjà imprimées</strong> : les affiches restent bonnes. <strong>Changer les motifs</strong> en crée d’autres, avec de nouvelles affiches.</li>
      </ul>
      <Capture nom="guide-co-imprimer" alt="Impression des affiches des balises et des fiches des équipes" />
      <h3>3. Expliquer aux élèves</h3>
      <p>À chaque balise, à côté de son numéro : <strong>une croix dans les mêmes carrés que sur l’affiche</strong>, puis <strong>un coup de pince dans la case</strong>. Le motif remonte le résultat, le poinçon prouve le passage.</p>
      <Capture nom="guide-co-fiche" alt="À gauche, l’affiche d’une balise ; à droite, la fiche de l’équipe" />
      <h3>4. Pendant la course</h3>
      <ol>
        <li><strong><Icone nom="lecture" /> Démarrer (en cours)</strong>, puis <Link to="/observations">Observer</Link> → onglet <strong>Course</strong>.</li>
        <li>Décochez les absents, <strong>Préparer le départ</strong>, puis <strong><Icone nom="depart" /> Départ groupé</strong> ou équipe par équipe.</li>
        <li>À l’arrivée, <strong><Icone nom="camera" /> Lire les fiches</strong> : l’heure de retour, le temps et les balises se remplissent, pour les deux élèves d’un duo. Une fiche retirée trop vite est signalée « pas encore lue ».</li>
        <li>Contrôlez les poinçons d’un coup d’œil.</li>
        <li>Une balise <strong>« à vérifier »</strong> (croix oubliée, trait trop clair) compte comme non trouvée tant que vous ne l’avez pas touchée.</li>
      </ol>
      <Capture nom="guide-co-course" alt="Onglet Course : équipes rentrées avec leurs balises et leur ratio, équipes encore dehors" />
      <p><strong>Sans caméra</strong> : touchez <strong><Icone nom="fin" /> Retour</strong>, puis les balises de l’équipe (1 fois juste, 2 fois fausse, 3 fois non trouvée). Une équipe en retard passe en rouge, avec un bip si l’écran est resté ouvert.</p>
      <h3>5. Observer et noter (sur 20)</h3>
      <Tableau entete={['Compétence', 'Points', 'Comment']} lignes={[
        ['Technique et lecture de carte', '6', 'Niveau N1 à N4, à ajuster au demi-point'],
        ['Stratégie et gestion des ressources', '6', 'Niveau N1 à N4, à ajuster au demi-point'],
        ['Efficience', '5', 'Balises par minute, comparées au ratio de référence : calculée seule'],
        ['Sécurité et citoyenneté', '3', 'Niveau N1 à N4, à ajuster au demi-point'],
      ]} />
      <p>Quand un élève bat le meilleur ratio, l’efficience des autres est recalculée, sauf si leurs notes sont verrouillées. Annoncez les notes une fois tout le monde rentré.</p>
      <h3>Avant une vraie évaluation</h3>
      <p>Faites un essai avec trois ou quatre fiches, vos pinces et votre éclairage : la lecture par la caméra a été vérifiée sur des photos simulées, pas encore sur un vrai terrain. Les images ne sont ni gardées ni envoyées.</p>
      <h3>Pour aller plus loin</h3>
      <ul>
        <li><strong>Contrôle des poinçons par la caméra</strong> : faites-lui apprendre vos pinces avec le carton modèle. Il faut un papier épais (160 g ou plus) et un fond noir et mat.</li>
        <li><strong>Course par équipe, en étoile ou sans évaluation</strong> : ouvrez l’outil <Link to="/outils/orientation"><Icone nom="orientation" /> Course d’orientation</Link>. <strong>Préparer</strong> les balises, le format, le délai de retour et les équipes tirées au hasard ; <strong>Course</strong> pour les départs et les retours ; <strong>Résultats</strong> pour le classement, puis <strong>Reporter dans une évaluation</strong> donne à chaque élève le résultat de son équipe, après aperçu.</li>
        <li>Les parcours et la course de cet outil restent sur l’appareil : ils ne sont pas dans le fichier de sauvegarde.</li>
      </ul>
    </>
  );
}

export const GUIDES = [
  { id: 'demi-fond', nom: 'Demi-fond', icone: 'chrono', Contenu: DemiFond },
  { id: 'natation', nom: 'Natation', icone: 'natation', Contenu: Natation },
  { id: 'handball', nom: 'Handball', icone: 'match', Contenu: Handball },
  { id: 'orientation', nom: 'Course d’orientation', icone: 'orientation', Contenu: Orientation },
];

/** Partie « Guides par activité » de l'Aide : un bouton par activité, un seul guide affiché. */
export default function GuidesActivites() {
  const [choix, setChoix] = useState(null);
  const guide = GUIDES.find((g) => g.id === choix);
  return (
    <>
      <p>Choisissez votre activité : préparation, observation, barème et problèmes fréquents.</p>
      <div className="aide-sommaire" role="group" aria-label="Activité">
        {GUIDES.map((g) => (
          <button key={g.id} type="button" className={`btn${choix === g.id ? ' principal-btn' : ''}`} aria-pressed={choix === g.id} onClick={() => setChoix(choix === g.id ? null : g.id)} data-guide={g.id}><Icone nom={g.icone} /> {g.nom}</button>
        ))}
      </div>
      {guide && <section aria-label={`Guide ${guide.nom}`} data-guide-ouvert={guide.id}><guide.Contenu /></section>}
    </>
  );
}
