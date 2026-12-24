// Formatage d'affichage (aucun calcul métier).
import { formaterTemps } from '../../lib/temps.js';

export const LIBELLES_STATUT = { brouillon: 'Brouillon', en_cours: 'En cours', cloturee: 'Clôturée' };
export const COULEUR_STATUT = { brouillon: '', en_cours: 'vert', cloturee: 'orange' };
export const LIBELLES_APTITUDE = { apte: 'Apte', partielle: 'Aptitude partielle', inapte: 'Inapte' };
export const LIBELLES_PRESENCE = { present: 'Présent', absent: 'Absent', dispense: 'Dispensé', retard: 'Retard' };
export const LIBELLES_TYPE = { case: 'Case à cocher', echelle: 'Échelle de niveaux', score: 'Score', temps: 'Temps', distance: 'Distance', nombre: 'Nombre', texte: 'Observation qualitative' };
export const NIVEAUX_SCOLAIRES = ['6e', '5e', '4e', '3e', '2nde', '1re', 'Tle', 'autre'];
export const CHAMPS_APPRENTISSAGE = {
  CA1: 'CA1 – Produire une performance optimale',
  CA2: 'CA2 – Adapter ses déplacements à des environnements variés',
  CA3: 'CA3 – S’exprimer devant les autres',
  CA4: 'CA4 – Conduire et maîtriser un affrontement',
  CA5: 'CA5 – Réaliser une activité physique pour développer ses ressources',
};

export function dateCourte(iso) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function dateHeure(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
export const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function nomEleve(e) { return e ? `${e.nom} ${e.prenom}` : '—'; }
export function note(n, noteMax = 20) {
  if (n === null || n === undefined) return 'Non évaluable';
  return `${String(n).replace('.', ',')}/${noteMax}`;
}
/** Temps en minutes et secondes, sans centièmes : 1530 → « 25:30 ». */
export const minSec = (s) => { const t = Math.round(Number(s) || 0); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
export function valeurObservation(critere, valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return '—';
  switch (critere.typeSaisie) {
    case 'case': return valeur === true || valeur === 'true' ? 'Oui' : 'Non';
    case 'echelle': return critere.bareme?.niveaux?.[Number(valeur)]?.libelle ?? String(valeur);
    case 'temps': return critere.bareme?.saisie === 'minutes' ? minSec(valeur) : formaterTemps(valeur);
    case 'texte': return String(valeur);
    default: return `${String(valeur).replace('.', ',')}${critere.unite ? ` ${critere.unite}` : ''}`;
  }
}
export function classeNiveau(niveau) {
  return { 'Non atteint': 'niv-0', Partiellement: 'niv-1', Atteint: 'niv-2', 'Dépassé': 'niv-3' }[niveau] || '';
}
