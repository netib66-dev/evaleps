// Fichier de sauvegarde ÉvalEPS : toutes les données visibles par l'enseignant, à garder sur une clé USB
// ou à rouvrir sur un autre appareil. Chiffrement facultatif par mot de passe (AES-GCM, clé PBKDF2).
// Fonctions pures (hors WebCrypto) : aucune lecture du stockage ici.

export const FORMAT_SAUVEGARDE = 'evaleps-sauvegarde';
export const VERSION_SAUVEGARDE = 1;
const ITERATIONS = 250000;
const LONGUEUR_MIN_MOT_DE_PASSE = 8;

const subtle = () => {
  if (!globalThis.crypto?.subtle) throw new Error('Cet appareil ne permet pas le chiffrement (ouvrez ÉvalEPS en https).');
  return globalThis.crypto.subtle;
};
const enB64 = (octets) => {
  let s = '';
  const u8 = new Uint8Array(octets);
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const deB64 = (texte) => Uint8Array.from(atob(texte), (c) => c.charCodeAt(0));
const hex = (octets) => [...new Uint8Array(octets)].map((o) => o.toString(16).padStart(2, '0')).join('');

export async function empreinte(texte) {
  return hex(await subtle().digest('SHA-256', new TextEncoder().encode(texte)));
}

function exigerLongueur(motDePasse) {
  if (String(motDePasse || '').length < LONGUEUR_MIN_MOT_DE_PASSE) throw new Error(`Mot de passe trop court (${LONGUEUR_MIN_MOT_DE_PASSE} caractères minimum).`);
}

async function cleDepuis(motDePasse, sel) {
  const base = await subtle().importKey('raw', new TextEncoder().encode(motDePasse), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', salt: sel, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Clé réutilisable pour la sauvegarde automatique (elle ne permet pas de retrouver le mot de passe). */
export async function preparerCle(motDePasse) {
  exigerLongueur(motDePasse);
  const sel = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return { cle: await cleDepuis(motDePasse, sel), sel };
}

/** Nombre d'éléments par entité, pour l'aperçu avant restauration. */
export function resume(donnees) {
  const n = (e) => (Array.isArray(donnees?.[e]) ? donnees[e].length : 0);
  return { classes: n('Classe'), eleves: n('Eleve'), evaluations: n('Evaluation'), observations: n('Observation'), activites: n('Activite') };
}

/**
 * Construit le fichier de sauvegarde.
 * donnees : { Entite: [enregistrements] } ; auteur : { id, email, nom } de l'utilisateur qui sauvegarde.
 * Chiffré avec le mot de passe, ou avec `cle` (résultat de preparerCle).
 */
export async function creerSauvegarde(donnees, { auteur, motDePasse = '', cle = null } = {}) {
  if (motDePasse) exigerLongueur(motDePasse);
  const contenu = { auteur: { id: auteur?.id || '', email: auteur?.email || '', nom: auteur?.nom || '' }, donnees };
  const texte = JSON.stringify(contenu);
  const entete = { format: FORMAT_SAUVEGARDE, version: VERSION_SAUVEGARDE, creeLe: new Date().toISOString(), resume: resume(donnees) };
  if (!motDePasse && !cle) return { ...entete, chiffre: false, empreinte: await empreinte(texte), contenu };
  const { cle: secret, sel } = cle || await preparerCle(motDePasse);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const chiffre = await subtle().encrypt({ name: 'AES-GCM', iv }, secret, new TextEncoder().encode(texte));
  return { ...entete, chiffre: true, kdf: { nom: 'PBKDF2-SHA256', iterations: ITERATIONS, sel: enB64(sel) }, iv: enB64(iv), donnees: enB64(chiffre) };
}

/** Lit l'en-tête d'un fichier (sans mot de passe) : format, date, chiffré ou non, résumé. */
export function lireEntete(texte) {
  let f;
  try { f = typeof texte === 'string' ? JSON.parse(texte) : texte; } catch { throw new Error('Fichier illisible.'); }
  if (f?.format !== FORMAT_SAUVEGARDE) throw new Error('Ce fichier n’est pas une sauvegarde ÉvalEPS.');
  if (f.version > VERSION_SAUVEGARDE) throw new Error('Sauvegarde créée par une version plus récente : mettez l’application à jour.');
  if (f.chiffre ? !(f.donnees && f.iv && f.kdf?.sel) : !f.contenu) throw new Error('Sauvegarde incomplète.');
  return f;
}

/** Ouvre la sauvegarde (déchiffre si besoin) et vérifie son intégrité. Renvoie { auteur, donnees }. */
export async function ouvrirSauvegarde(texte, { motDePasse = '' } = {}) {
  const f = lireEntete(texte);
  let contenu;
  if (f.chiffre) {
    if (!motDePasse) throw new Error('Cette sauvegarde est protégée : saisissez son mot de passe.');
    let clair;
    try {
      clair = await subtle().decrypt({ name: 'AES-GCM', iv: deB64(f.iv) }, await cleDepuis(motDePasse, deB64(f.kdf.sel)), deB64(f.donnees));
    } catch { throw new Error('Mot de passe incorrect, ou fichier abîmé.'); }
    contenu = JSON.parse(new TextDecoder().decode(clair));
  } else {
    if (f.empreinte && f.empreinte !== await empreinte(JSON.stringify(f.contenu))) throw new Error('Fichier abîmé ou modifié : restauration impossible.');
    contenu = f.contenu;
  }
  if (!contenu?.donnees || typeof contenu.donnees !== 'object') throw new Error('Sauvegarde incomplète.');
  for (const [e, liste] of Object.entries(contenu.donnees)) {
    if (!Array.isArray(liste) || liste.some((x) => !x || typeof x.id !== 'string' || !x.id)) throw new Error(`Sauvegarde incomplète (${e}).`);
  }
  return contenu;
}

/** Remplace, partout dans un enregistrement, les identifiants anciens par les nouveaux (comptes déjà présents sur l'appareil). */
export function remplacerIds(valeur, table) {
  if (!table.size) return valeur;
  if (typeof valeur === 'string') return table.has(valeur) ? table.get(valeur) : valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => remplacerIds(v, table));
  if (valeur && typeof valeur === 'object') return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k, remplacerIds(v, table)]));
  return valeur;
}
