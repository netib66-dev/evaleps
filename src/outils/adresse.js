import { estNatif } from './natif.js';

/** Site publié : seule adresse utilisable par un autre appareil quand on est dans l'application iOS (la sienne est interne). */
export const SITE_PUBLIC = 'https://netib66-dev.github.io/evaleps/';

/** Adresse publique de l'application, sans la page ouverte ni aucun paramètre. */
export const adresseApplication = () => (estNatif() ? SITE_PUBLIC : `${window.location.origin}${window.location.pathname}`);
/** Début de l'adresse d'un QR code de séance. */
export const adressePourSeance = () => (estNatif() ? SITE_PUBLIC : window.location.href.split('#')[0]);
