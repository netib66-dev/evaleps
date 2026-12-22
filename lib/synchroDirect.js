// Synchronisation wifi des séances en mode élève, via Supabase (fonctions définies dans docs/supabase.sql).
// Le serveur ne reçoit aucun nom : seulement les identifiants techniques des élèves et critères, et les valeurs saisies.
// L'adresse du projet et la clé « anon public » sont saisies par l'enseignant dans « Mon compte » (jamais dans le code).

const CLE_CONFIG = 'evaleps:supabase:v1';
const CLE_SEANCES = 'evaleps:seancesDirectes:v1';

const memoire = new Map();
const stockage = typeof localStorage !== 'undefined'
  ? localStorage
  : { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v), removeItem: (k) => memoire.delete(k) };
const lireJson = (cle, defaut) => { try { return JSON.parse(stockage.getItem(cle)) ?? defaut; } catch { return defaut; } };

// ---------------------------------------------------------------- Configuration
export function normaliserUrl(url) {
  const u = String(url || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(u) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(u)) {
    throw new Error('Adresse du projet invalide : elle ressemble à https://xxxx.supabase.co');
  }
  return u;
}

export function lireConfig() {
  const c = lireJson(CLE_CONFIG, null);
  return c?.url && c?.cle ? c : null;
}

export function enregistrerConfig({ url, cle }) {
  const c = { url: normaliserUrl(url), cle: String(cle || '').trim() };
  if (c.cle.length < 20) throw new Error('Clé « anon public » invalide.');
  stockage.setItem(CLE_CONFIG, JSON.stringify(c));
  return c;
}

export function oublierConfig() { stockage.removeItem(CLE_CONFIG); }

// ---------------------------------------------------------------- Appels au serveur
export async function rpc(config, fonction, parametres = {}, { delai = 10000 } = {}) {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), delai);
  let reponse;
  try {
    reponse = await fetch(`${config.url}/rest/v1/rpc/${fonction}`, {
      method: 'POST',
      headers: { apikey: config.cle, Authorization: `Bearer ${config.cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(parametres),
      signal: controleur.signal,
    });
  } catch (e) {
    throw new Error(e?.name === 'AbortError' ? 'Le serveur ne répond pas.' : 'Pas de connexion au serveur.');
  } finally { clearTimeout(minuteur); }
  const texte = await reponse.text();
  let corps = null;
  try { corps = texte ? JSON.parse(texte) : null; } catch { corps = texte; }
  if (!reponse.ok) {
    const message = corps?.message || corps?.error || `Erreur ${reponse.status}`;
    if (reponse.status === 404 || /evaleps_/.test(message) && /not find|does not exist/i.test(message)) throw new Error('Le script ÉvalEPS n’a pas été installé dans Supabase (SQL Editor).');
    if (reponse.status === 401) throw new Error('Clé « anon public » refusée par le serveur.');
    throw new Error(message);
  }
  return corps;
}

export async function tester(config) {
  const r = await rpc(config, 'evaleps_ping');
  if (!String(r).startsWith('evaleps-ok')) throw new Error('Réponse inattendue du serveur.');
  return true;
}

// ---------------------------------------------------------------- Côté enseignant
const aleatoire = (octets) => [...globalThis.crypto.getRandomValues(new Uint8Array(octets))].map((o) => o.toString(16).padStart(2, '0')).join('');
const uuid = () => (globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : `${aleatoire(4)}-${aleatoire(2)}-4${aleatoire(2).slice(1)}-a${aleatoire(2).slice(1)}-${aleatoire(6)}`);

export function seanceDirecte(evaluationId) {
  return lireJson(CLE_SEANCES, {})[evaluationId] || null;
}
function memoriserSeance(evaluationId, s) {
  const toutes = lireJson(CLE_SEANCES, {});
  if (s) toutes[evaluationId] = s; else delete toutes[evaluationId];
  stockage.setItem(CLE_SEANCES, JSON.stringify(toutes));
}

/** Ouvre (ou reprend) la séance en direct d'une évaluation. Le secret ne quitte jamais cet appareil. */
export async function ouvrirSeance(config, evaluationId) {
  const existante = seanceDirecte(evaluationId);
  if (existante && existante.url === config.url && Date.parse(existante.expireLe) > Date.now()) return existante;
  const s = { id: uuid(), secret: aleatoire(24), url: config.url, cle: config.cle, creeLe: new Date().toISOString(), expireLe: new Date(Date.now() + 12 * 3600e3).toISOString(), depuis: null };
  await rpc(config, 'evaleps_creer_seance', { p_seance: s.id, p_secret: s.secret, p_duree_heures: 12 });
  memoriserSeance(evaluationId, s);
  return s;
}

/** Informations à placer dans le QR code / fichier de séance (sans le secret). */
export const infosTablette = (s) => ({ url: s.url, cle: s.cle, seance: s.id });

export async function lireSeance(s, depuis = null) {
  return rpc(s, 'evaleps_lire', { p_seance: s.id, p_secret: s.secret, p_depuis: depuis });
}
export async function exclureTabletteServeur(s, tabletteId, exclure = true) {
  return rpc(s, 'evaleps_exclure', { p_seance: s.id, p_secret: s.secret, p_tablette: tabletteId, p_exclure: exclure });
}
export async function fermerSeance(evaluationId) {
  const s = seanceDirecte(evaluationId);
  if (!s) return;
  try { await rpc(s, 'evaleps_fermer', { p_seance: s.id, p_secret: s.secret, p_effacer: true }); } finally { memoriserSeance(evaluationId, null); }
}
export function noterDepuis(evaluationId, depuis) {
  const s = seanceDirecte(evaluationId);
  if (s) memoriserSeance(evaluationId, { ...s, depuis });
}

/** Convertit les saisies reçues du serveur en « fichiers de saisies » (un par tablette) pour planifierImport. */
export function versFichiers(evaluationId, lecture) {
  const parTablette = new Map();
  for (const t of lecture.tablettes || []) parTablette.set(t.id, { format: 'evaleps-saisies', version: 1, evaluationId, tablette: { id: t.id, nom: t.nom || '' }, saisies: [] });
  for (const x of lecture.saisies || []) {
    if (!parTablette.has(x.tablette)) parTablette.set(x.tablette, { format: 'evaleps-saisies', version: 1, evaluationId, tablette: { id: x.tablette, nom: '' }, saisies: [] });
    parTablette.get(x.tablette).saisies.push({
      idClient: `${x.tablette}:${x.e}:${x.k}:${x.n}`, evaluationId, eleveId: x.e, critereId: x.k, essai: Number(x.n) || 1,
      valeur: x.v, saisieLe: new Date(x.t).toISOString(), observateurEleveId: x.o, tabletteId: x.tablette,
    });
  }
  return [...parTablette.values()].filter((f) => f.saisies.length);
}

/** Élèves observateurs choisis sur plusieurs tablettes, seuls ou en binôme (alerte « même nom »). */
export function observateursEnDouble(tablettes) {
  const m = new Map();
  for (const t of tablettes || []) {
    for (const id of String(t.observateur || '').split('+').filter(Boolean)) {
      if (!m.has(id)) m.set(id, []);
      m.get(id).push(t.id);
    }
  }
  return [...m].filter(([, ids]) => ids.length > 1).map(([observateur, tablettes]) => ({ observateur, tablettes }));
}

// ---------------------------------------------------------------- Côté tablette
/** Saisies à envoyer : celles dont la version locale n'a pas encore été confirmée par le serveur. */
export function saisiesAEnvoyer(saisies, envoyees = {}) {
  return saisies.filter((s) => envoyees[`${s.eleveId}|${s.critereId}|${s.essai}`] !== s.saisieLe);
}

/** Envoie les saisies en attente (par paquets de 200) et signale la présence de la tablette. */
export async function envoyerDepuisTablette(direct, { tablette, observateurId, saisies, envoyees = {} }) {
  const aEnvoyer = saisiesAEnvoyer(saisies, envoyees);
  const confirmees = { ...envoyees };
  let reponse = null;
  let i = 0;
  do {
    const lot = aEnvoyer.slice(i, i + 200);
    reponse = await rpc(direct, 'evaleps_envoyer', {
      p_seance: direct.seance, p_tablette: tablette.id, p_nom: tablette.nom || '', p_observateur: observateurId || null,
      p_saisies: lot.map((s) => ({ e: s.eleveId, k: s.critereId, n: s.essai, v: s.valeur, t: s.saisieLe, o: s.observateurEleveId })),
    });
    if (reponse?.fermee) break;
    for (const s of lot) confirmees[`${s.eleveId}|${s.critereId}|${s.essai}`] = s.saisieLe;
    i += 200;
  } while (i < aEnvoyer.length);
  return { envoyees: confirmees, fermee: !!reponse?.fermee, exclue: !!reponse?.exclue, restant: saisiesAEnvoyer(saisies, confirmees).length };
}
