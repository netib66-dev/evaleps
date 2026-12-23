// Protection des données de l'appareil : demande au navigateur de ne pas effacer de lui-même le stockage d'ÉvalEPS
// quand l'espace manque (API StorageManager). N'empêche ni un effacement volontaire, ni la perte de l'appareil :
// la sauvegarde reste nécessaire.

export const PROTEGEES = 'protegees';
export const NON_PROTEGEES = 'non_protegees';
export const INCONNU = 'inconnu'; // le navigateur ne sait pas répondre

const gestionnaire = () => (typeof navigator !== 'undefined' ? navigator.storage : undefined);

/** État actuel, sans rien demander. Ne lève jamais d'erreur. */
export async function etatProtection(stockage = gestionnaire()) {
  if (typeof stockage?.persisted !== 'function') return INCONNU;
  try { return (await stockage.persisted()) ? PROTEGEES : NON_PROTEGEES; } catch { return INCONNU; }
}

/**
 * Demande la protection si elle n'est pas déjà accordée, et renvoie l'état obtenu. Ne lève jamais d'erreur.
 * Chrome et Safari décident seuls ; Firefox pose la question à l'utilisateur.
 */
export async function demanderProtection(stockage = gestionnaire()) {
  const etat = await etatProtection(stockage);
  if (etat === PROTEGEES || typeof stockage?.persist !== 'function') return etat;
  try { return (await stockage.persist()) ? PROTEGEES : NON_PROTEGEES; } catch { return etat; }
}
