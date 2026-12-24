import { Link, useParams } from 'react-router-dom';
import Chronometre from './Chronometre.jsx';
import Intervalles from './Intervalles.jsx';
import ChronoNatation from './ChronoNatation.jsx';
import SixChronos from './SixChronos.jsx';
import CompetitionNatation from './CompetitionNatation.jsx';
import Calculs from './Calculs.jsx';
import Equipes from './Equipes.jsx';
import Score from './Score.jsx';
import CourseOrientation from './CourseOrientation.jsx';
import { TitrePage, Pastille } from '../../composants/Icone.jsx';

export const OUTILS = [
  { id: 'chrono', image: 'chrono', ico: 'chrono', couleur: 'vert', nom: 'Chronomètre de course', texte: 'Un départ commun, un bouton par coureur : tours, temps au tour, vitesse moyenne.', Composant: Chronometre },
  { id: 'six-chronos', image: 'chronos', ico: 'chronos', couleur: 'vert', nom: 'Chronos simultanés', texte: 'De 1 à 12 chronomètres indépendants, nombre choisi à chaque ouverture : chacun son départ, son arrêt et ses temps intermédiaires.', Composant: SixChronos },
  { id: 'natation', image: 'natation', ico: 'natation', couleur: 'cyan', nom: 'Chronomètre natation (6 lignes)', texte: 'Six lignes d’eau, bassin 25 ou 50 m, contrats 6, 9 ou 12 min : longueurs, temps, vitesse.', Composant: ChronoNatation },
  { id: 'competition', image: 'competition', ico: 'competition', couleur: 'cyan', nom: 'Compétition natation (6 nageurs)', texte: 'Départ commun, un gros bouton par ligne (1 à 6) pour arrêter son chrono, classement des séries.', Composant: CompetitionNatation },
  { id: 'intervalles', image: 'fractionne', ico: 'fractionne', couleur: 'orange', nom: 'Minuteur de fractionné', texte: 'Travail / récupération, répétitions, bips et décompte 3-2-1.', Composant: Intervalles },
  { id: 'calculs', image: 'calculs', ico: 'calculs', couleur: 'bleu', nom: 'Vitesse et temps de passage', texte: 'Distance et temps → vitesse ; VMA et % → temps à chaque plot.', Composant: Calculs },
  { id: 'equipes', image: 'equipes', ico: 'equipes', couleur: 'violet', nom: 'Tirage d’équipes', texte: 'Équipes au hasard dans une classe, avec mixité filles / garçons.', Composant: Equipes },
  { id: 'orientation', image: 'orientation', ico: 'orientation', couleur: 'vert', nom: 'Course d’orientation', texte: 'Balises et codes, équipes, départs et retours avec alerte de retard, contrôle, classement et report dans l’évaluation.', Composant: CourseOrientation },
  { id: 'score', image: 'score', ico: 'score', couleur: 'orange', nom: 'Tableau de score', texte: 'Deux équipes, +1 / +2 / +3, en grand pour le gymnase.', Composant: Score },
];

export default function Outils() {
  const { outil } = useParams();
  const choisi = OUTILS.find((o) => o.id === outil);
  if (choisi) {
    const { Composant } = choisi;
    return (
      <div>
        <Link className="btn discret" to="/outils">‹ Outils</Link>
        <TitrePage icone={choisi.ico} couleur={choisi.couleur}>{choisi.nom}</TitrePage>
        <Composant />
      </div>
    );
  }
  return (
    <div>
      <TitrePage icone="outils" couleur="cyan">Outils</TitrePage>
      <p className="muet">Pour le cours, sur le terrain. Tout fonctionne sans réseau ; aucun résultat n’est envoyé nulle part.</p>
      <div className="grille">
        {OUTILS.map((o) => (
          <Link key={o.id} className="carte cliquable tuile-outil avec-image" to={`/outils/${o.id}`} data-outil={o.id}>
            <img className="tuile-image" src={`${import.meta.env.BASE_URL}outils/${o.image}.webp`} alt="" loading="lazy" decoding="async" width="800" height="450" />
            <Pastille nom={o.ico} couleur={o.couleur} taille={24} />
            <strong>{o.nom}</strong>
            <div className="muet petit">{o.texte}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
