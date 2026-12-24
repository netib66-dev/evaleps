import {
  House, Users, ClipboardList, Timer, ChartColumn, Wrench, ShieldCheck, School, ScrollText, CircleHelp, Lock, UserRound,
  FlaskConical, Upload, Plus, CalendarDays, LockKeyhole, Zap, AlarmClock, Waves, Medal, Repeat, Calculator, Shuffle, Trophy,
  GraduationCap, ClipboardPlus, UserPlus, BookOpen, Play, Square, Pause, Undo2, RotateCw, RotateCcw, Check, X, Share2, QrCode,
  Camera, Smartphone, LockOpen, KeyRound, Save, FolderOpen, Trash2, FileText, FileSpreadsheet, Ruler, Swords, Flag, Hand, Bell,
  Dices, Copy, Pencil, Wifi, TriangleAlert, Hourglass, Sun, CalendarClock, Download, Image, Hash, ArrowUp, ArrowDown, Compass,
  CircleCheck,
} from 'lucide-react';

/** Jeu d’icônes de l’application (Lucide, licence ISC, intégré : aucun appel extérieur). */
const ICONES = {
  accueil: House, classes: Users, evaluations: ClipboardList, observer: Timer, bilans: ChartColumn, outils: Wrench,
  utilisateurs: ShieldCheck, etablissement: School, journal: ScrollText, aide: CircleHelp, confidentialite: Lock, compte: UserRound,
  verrou: LockKeyhole, demo: FlaskConical, importer: Upload, ajouter: Plus, seances: CalendarDays, raccourcis: Zap,
  chrono: Timer, chronos: AlarmClock, natation: Waves, competition: Medal, fractionne: Repeat, calculs: Calculator,
  equipes: Shuffle, score: Trophy, modeEleve: GraduationCap, nouvelleEvaluation: ClipboardPlus, nouvelleClasse: UserPlus, tutoriel: BookOpen,
  lecture: Play, stop: Square, pause: Pause, annuler: Undo2, reprendre: RotateCw, zero: RotateCcw, valider: Check, fermer: X,
  envoyer: Share2, qr: QrCode, camera: Camera, appareil: Smartphone, deverrou: LockOpen, cle: KeyRound, sauver: Save,
  ouvrir: FolderOpen, supprimer: Trash2, pdf: FileText, tableur: FileSpreadsheet, bareme: Ruler, match: Swords, fin: Flag,
  gardien: Hand, depart: Bell, des: Dices, copier: Copy, modifier: Pencil, wifi: Wifi, alerte: TriangleAlert, attente: Hourglass,
  ecran: Sun, calendrier: CalendarClock, installer: Download, photo: Image, nombre: Hash, haut: ArrowUp, bas: ArrowDown,
  deroule: Compass, orientation: Compass, fait: CircleCheck,
};

/** Émoji de libellé → icône (boutons, titres, messages). */
export const EMOJI_ICONE = {
  '▶': 'lecture', '■': 'stop', '⏸': 'pause', '↩': 'annuler', '↻': 'reprendre', '↺': 'zero', '✓': 'valider', '✗': 'fermer', '✕': 'fermer',
  '➕': 'ajouter', '📥': 'importer', '📤': 'envoyer', '🔳': 'qr', '📷': 'camera', '📱': 'appareil', '🎓': 'modeEleve', '🔒': 'verrou',
  '🔓': 'deverrou', '🔑': 'cle', '👥': 'classes', '🏫': 'etablissement', '🧪': 'demo', '❓': 'aide', '🛡': 'utilisateurs', '🧾': 'journal',
  '💾': 'sauver', '📂': 'ouvrir', '🗑': 'supprimer', '📄': 'pdf', '📊': 'bilans', '⏱': 'chrono', '📏': 'bareme', '⚔': 'match',
  '🏁': 'fin', '🏆': 'score', '🧤': 'gardien', '🔔': 'depart', '🎲': 'des', '📋': 'copier', '✏': 'modifier', '📶': 'wifi', '⚠': 'alerte',
  '⏳': 'attente', '🔆': 'ecran', '🗓': 'calendrier', '📲': 'installer', '🖼': 'photo', '🔢': 'nombre', '🧭': 'deroule', '📅': 'seances',
  '✅': 'fait', '🛠': 'outils', '🧰': 'outils', '⏲': 'chronos', '🏊': 'natation', '🏅': 'competition', '🔁': 'fractionne', '🧮': 'calculs',
};

export default function Icone({ nom, taille = '1.15em', epaisseur = 2, className, style }) {
  const Composant = ICONES[nom];
  if (!Composant) return null;
  return <Composant size={taille} strokeWidth={epaisseur} aria-hidden="true" focusable="false" className={className ? `icone ${className}` : 'icone'} style={style} />;
}

/** Remplace l’émoji de tête d’un libellé (« ▶ Départ ») par son icône. */
export function avecIcone(texte) {
  if (typeof texte !== 'string') return texte;
  const m = texte.match(/^(\S{1,2}?)\uFE0F?\s+([\s\S]*)$/u);
  const nom = m && EMOJI_ICONE[m[1]];
  return nom ? <><Icone nom={nom} /> {m[2]}</> : texte;
}

/** Icône dans un carré arrondi teinté (tuiles, titres). */
export function Pastille({ nom, couleur = 'bleu', taille = 22 }) {
  return <span className={`pastille-icone ${couleur}`} aria-hidden="true"><Icone nom={nom} taille={taille} /></span>;
}

/** Titre de page avec son icône. */
export function TitrePage({ icone, couleur, children, style }) {
  return <h1 className="titre-page" style={style}>{icone && <Pastille nom={icone} couleur={couleur} taille={20} />}<span>{children}</span></h1>;
}
