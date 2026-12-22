import {
  House, Users, ClipboardList, Timer, ChartColumn, Wrench, ShieldCheck, School, ScrollText, CircleHelp, Lock, UserRound,
  FlaskConical, Upload, Plus, CalendarDays, LockKeyhole, Zap, AlarmClock, Waves, Medal, Repeat, Calculator, Shuffle, Trophy,
  GraduationCap, ClipboardPlus, UserPlus, BookOpen,
} from 'lucide-react';

/** Jeu d’icônes de l’application (Lucide, licence ISC, intégré : aucun appel extérieur). */
const ICONES = {
  accueil: House, classes: Users, evaluations: ClipboardList, observer: Timer, bilans: ChartColumn, outils: Wrench,
  utilisateurs: ShieldCheck, etablissement: School, journal: ScrollText, aide: CircleHelp, confidentialite: Lock, compte: UserRound,
  verrou: LockKeyhole, demo: FlaskConical, importer: Upload, ajouter: Plus, seances: CalendarDays, raccourcis: Zap,
  chrono: Timer, chronos: AlarmClock, natation: Waves, competition: Medal, fractionne: Repeat, calculs: Calculator,
  equipes: Shuffle, score: Trophy, modeEleve: GraduationCap, nouvelleEvaluation: ClipboardPlus, nouvelleClasse: UserPlus, tutoriel: BookOpen,
};

export default function Icone({ nom, taille = 20, epaisseur = 2, className, style }) {
  const Composant = ICONES[nom];
  if (!Composant) return null;
  return <Composant size={taille} strokeWidth={epaisseur} aria-hidden="true" focusable="false" className={className ? `icone ${className}` : 'icone'} style={style} />;
}

/** Icône dans un carré arrondi teinté (tuiles, titres). */
export function Pastille({ nom, couleur = 'bleu', taille = 22 }) {
  return <span className={`pastille-icone ${couleur}`} aria-hidden="true"><Icone nom={nom} taille={taille} /></span>;
}

/** Titre de page avec son icône. */
export function TitrePage({ icone, couleur, children, style }) {
  return <h1 className="titre-page" style={style}>{icone && <Pastille nom={icone} couleur={couleur} taille={20} />}<span>{children}</span></h1>;
}
