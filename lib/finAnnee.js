// Fin d'année scolaire : quand rappeler la suppression des données, et pour quelles années.
// La fiche DPO prévoit une suppression au plus tard le 15 août qui suit la fin de l'année scolaire.

/** Dernière année civile d'une année scolaire « 2025-2026 » → 2026 (null si le format est inconnu). */
export function anneeDeFin(anneeScolaire) {
  const m = /^(\d{4})\s*[-/]\s*(\d{4})$/.exec(String(anneeScolaire || '').trim());
  return m ? Number(m[2]) : null;
}

/** Date limite de suppression : 15 août qui suit la fin de l'année scolaire. */
export function echeanceSuppression(anneeScolaire) {
  const fin = anneeDeFin(anneeScolaire);
  return fin ? new Date(fin, 7, 15) : null;
}

/** Début du rappel : 1er juin de la dernière année civile (le temps de reporter les notes). */
export function debutRappel(anneeScolaire) {
  const fin = anneeDeFin(anneeScolaire);
  return fin ? new Date(fin, 5, 1) : null;
}

const JOUR = 864e5;
const minuit = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Années à supprimer à la date donnée : celles dont le rappel a commencé.
 * → [{ anneeScolaire, echeance, joursRestants, depassee }], la plus ancienne d'abord.
 */
export function anneesASupprimer(anneesScolaires, aujourdHui = new Date()) {
  const jour = minuit(aujourdHui);
  return [...new Set(anneesScolaires)]
    .filter((a) => debutRappel(a) && debutRappel(a) <= jour)
    .sort()
    .map((a) => {
      const echeance = echeanceSuppression(a);
      const joursRestants = Math.round((echeance - jour) / JOUR);
      return { anneeScolaire: a, echeance, joursRestants, depassee: joursRestants < 0 };
    });
}

/** « 15 août 2026 » */
export function dateLongue(d) {
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Une sauvegarde est récente si elle date de moins de 24 h (préalable conseillé à la suppression). */
export function sauvegardeRecente(isoDerniere, maintenant = new Date()) {
  const t = Date.parse(isoDerniere || '');
  return Number.isFinite(t) && maintenant - t >= 0 && maintenant - t < JOUR;
}
