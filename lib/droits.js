// Règles d'accès. Fonctions pures : elles reçoivent l'utilisateur, l'enregistrement et une
// fonction trouver(entite, id) pour remonter jusqu'à la classe ou à l'activité.
// Ces règles sont appliquées dans accesDonnees.js, pour chaque lecture et chaque écriture.

export const ROLES = ['admin', 'enseignant', 'consultation'];
export const LIBELLES_ROLES = { admin: 'Administrateur', enseignant: 'Enseignant', consultation: 'Consultation' };

/** 'proprietaire' | 'modification' | 'lecture' | null */
export function accesClasse(utilisateur, classe) {
  if (!utilisateur || !classe) return null;
  if (utilisateur.role === 'admin') return 'proprietaire';
  if (utilisateur.role === 'enseignant') {
    if (classe.enseignantId === utilisateur.id) return 'proprietaire';
    if ((classe.partageModificationIds || []).includes(utilisateur.id)) return 'modification';
    if ((classe.partageLectureIds || []).includes(utilisateur.id)) return 'lecture';
    return null;
  }
  if (utilisateur.role === 'consultation') {
    const partagee = (classe.partageLectureIds || []).includes(utilisateur.id) || (classe.partageModificationIds || []).includes(utilisateur.id);
    return partagee ? 'lecture' : null;
  }
  return null;
}

// Entités rattachées à une classe, et chemin pour retrouver la classe.
const VIA_CLASSE = {
  Eleve: (e) => e.classeId,
  Groupe: (e) => e.classeId,
  Seance: (e) => e.classeId,
  Evaluation: (e) => e.classeId,
  Presence: (e, trouver) => trouver('Seance', e.seanceId)?.classeId,
  Observation: (e, trouver) => trouver('Evaluation', e.evaluationId)?.classeId,
  Resultat: (e, trouver) => trouver('Evaluation', e.evaluationId)?.classeId,
};

// Ce que le rôle consultation peut lire, parmi les entités rattachées à une classe.
const LECTURE_CONSULTATION = ['Classe', 'Eleve', 'Groupe', 'Evaluation', 'Resultat'];

export function classeDe(entite, enregistrement, trouver) {
  if (entite === 'Classe') return enregistrement;
  const chemin = VIA_CLASSE[entite];
  if (!chemin) return undefined;
  const id = chemin(enregistrement, trouver);
  return id ? trouver('Classe', id) : null;
}

function activiteDe(entite, e, trouver) {
  if (entite === 'Activite') return e;
  if (entite === 'Competence') return trouver('Activite', e.activiteId);
  if (entite === 'Critere') {
    const comp = trouver('Competence', e.competenceId);
    return comp ? trouver('Activite', comp.activiteId) : null;
  }
  return undefined;
}

/**
 * action : 'lire' | 'creer' | 'modifier' | 'supprimer'
 * avant : l'enregistrement tel qu'il est stocké (modifier/supprimer), apres : tel qu'il sera écrit.
 */
export function autorise(utilisateur, action, entite, enregistrement, trouver, avant = null) {
  if (!utilisateur) return false;
  const role = utilisateur.role;
  const lecture = action === 'lire';
  if (role === 'admin') return true;

  switch (entite) {
    case 'Utilisateur':
      if (lecture) return true; // annuaire : nom, e-mail, rôle (nécessaire au partage)
      if (action === 'modifier') return enregistrement.id === utilisateur.id && (!avant || avant.role === enregistrement.role);
      return false;
    case 'Etablissement':
      return lecture;
    case 'Journal':
      return action === 'creer' && enregistrement.utilisateurId === utilisateur.id;
    case 'Activite':
    case 'Competence':
    case 'Critere': {
      if (role !== 'enseignant') return false;
      const activite = activiteDe(entite, enregistrement, trouver);
      if (!activite) return false;
      if (activite.enseignantId === utilisateur.id) {
        // Une activité ne change pas de propriétaire.
        return !(entite === 'Activite' && avant && avant.enseignantId !== enregistrement.enseignantId);
      }
      return lecture && !!activite.estModele;
    }
    default: {
      const classe = classeDe(entite, enregistrement, trouver);
      if (classe === undefined) return false; // entité inconnue
      if (entite === 'Classe') {
        if (action === 'creer') return role === 'enseignant' && enregistrement.enseignantId === utilisateur.id;
        const acces = accesClasse(utilisateur, avant || classe);
        if (lecture) return !!acces;
        if (action === 'supprimer') return acces === 'proprietaire';
        if (action === 'modifier') {
          if (acces === 'proprietaire') return enregistrement.enseignantId === avant.enseignantId; // réattribution : admin seulement
          if (acces === 'modification') {
            const memeListe = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());
            return enregistrement.enseignantId === avant.enseignantId
              && memeListe(enregistrement.partageModificationIds, avant.partageModificationIds)
              && memeListe(enregistrement.partageLectureIds, avant.partageLectureIds);
          }
        }
        return false;
      }
      // Pour une modification, la classe d'origine et la classe d'arrivée doivent être accessibles.
      const classeAvant = avant ? classeDe(entite, avant, trouver) : classe;
      const acces = accesClasse(utilisateur, classe);
      const accesAvant = accesClasse(utilisateur, classeAvant);
      if (lecture) {
        if (role === 'consultation') return !!acces && LECTURE_CONSULTATION.includes(entite);
        return !!acces;
      }
      if (role !== 'enseignant') return false;
      const ecrit = (a) => a === 'proprietaire' || a === 'modification';
      return ecrit(acces) && ecrit(accesAvant);
    }
  }
}

/** Peut-on exporter les données nominatives d'une classe ? */
export function peutExporter(utilisateur, classe) {
  if (!utilisateur || utilisateur.role === 'consultation') return false;
  return !!accesClasse(utilisateur, classe);
}

export function peutEcrireClasse(utilisateur, classe) {
  const a = accesClasse(utilisateur, classe);
  return utilisateur?.role !== 'consultation' && (a === 'proprietaire' || a === 'modification');
}
