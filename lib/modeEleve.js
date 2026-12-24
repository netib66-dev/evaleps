// Mode élève sans serveur : une tablette reçoit un « fichier de séance », les élèves y saisissent
// leurs observations, puis la tablette produit un « fichier de saisies » que l'enseignant importe.
// Les fonctions pures (préparation, vérification, plan d'import) sont testées dans lib/tests/modeEleve.test.js.

import { TYPES_NUMERIQUES } from './bareme.js';

export const FORMAT_SEANCE = 'evaleps-seance';
export const FORMAT_SAISIES = 'evaleps-saisies';
export const VERSION = 1;
const CLE_STOCKAGE = 'evaleps:eleve:v1';

const memoire = new Map();
const stockage = typeof localStorage !== 'undefined'
  ? localStorage
  : { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v), removeItem: (k) => memoire.delete(k) };

const nouvelId = (prefixe) => `${prefixe}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// ---------------------------------------------------------------- Code enseignant (4 chiffres)
/** Empreinte SHA-256 du code, salée : le code lui-même n'est jamais écrit dans le fichier de séance. */
export async function empreinteCode(code, sel) {
  const octets = new TextEncoder().encode(`${sel}:${String(code).trim()}`);
  const hache = await globalThis.crypto.subtle.digest('SHA-256', octets);
  return [...new Uint8Array(hache)].map((o) => o.toString(16).padStart(2, '0')).join('');
}

export const codeValide = (code) => /^\d{4}$/.test(String(code || '').trim());

export async function verifierCode(paquet, code) {
  if (!paquet?.verrou || !codeValide(code)) return false;
  return (await empreinteCode(code, paquet.verrou.sel)) === paquet.verrou.empreinte;
}

// ---------------------------------------------------------------- Fichier de séance
/** Ne garde des critères que ce qu'il faut pour saisir : ni poids, ni points des niveaux ; barème plié des critères chiffrés (points affichés à l'élève). */
// ---------------------------------------------------------------- Barèmes chiffrés sur la tablette
// Choix de l'enseignant : la tablette affiche les points des critères chiffrés (ex. vitesse sur 10,
// écart au projet). Les paliers sont « pliés » en suites régulières pour garder un QR code lisible :
// [de, a, points, pas de, pas a, pas points, nombre]. Les niveaux d'échelle restent sans points.
const r4 = (x) => Math.round(x * 10000) / 10000;

export function plierPaliers(paliers) {
  const l = (paliers || []).map((p) => [Number(p.de), Number(p.a), Number(p.points) || 0]).filter(([de, a]) => Number.isFinite(de) && Number.isFinite(a));
  const suites = [];
  let i = 0;
  while (i < l.length) {
    if (i + 1 >= l.length) { suites.push([...l[i], 0, 0, 0, 1]); break; }
    const pas = [0, 1, 2].map((j) => r4(l[i + 1][j] - l[i][j]));
    let n = 2;
    while (i + n < l.length && [0, 1, 2].every((j) => r4(l[i + n][j] - l[i + n - 1][j]) === pas[j])) n += 1;
    suites.push([...l[i], ...pas, n]);
    i += n;
  }
  return suites;
}

export function deplierPaliers(suites) {
  return (suites || []).flatMap(([de, a, points, dDe, dA, dPts, n]) => Array.from({ length: n }, (_, k) => ({ de: r4(de + k * dDe), a: r4(a + k * dA), points: r4(points + k * dPts) })));
}

const CHAMPS_BAREME = ['mode', 'points', 'distinctsFM', 'pointsSur', 'ecartAvec', 'min', 'max', 'pointsMax', 'minF', 'maxF', 'minM', 'maxM', 'saisie'];
const PALIERS = { paliers: 'pz', paliersF: 'pzF', paliersM: 'pzM' };

function baremePourTablette(b) {
  const sortie = Object.fromEntries(Object.entries(b).filter(([cle, v]) => CHAMPS_BAREME.includes(cle) && v !== undefined && v !== null && v !== ''));
  if (b.mode !== 'lineaire') for (const [cle, court] of Object.entries(PALIERS)) if (b[cle]?.length) sortie[court] = plierPaliers(b[cle]);
  return JSON.parse(JSON.stringify(sortie));
}

/** Sur la tablette : remet les barèmes pliés sous leur forme habituelle (pour le moteur de calcul). */
export function deplierBaremes(copie) {
  return {
    ...copie,
    competences: (copie?.competences || []).map((c) => ({
      ...c,
      criteres: (c.criteres || []).map((k) => {
        if (!k.bareme || !Object.values(PALIERS).some((court) => k.bareme[court])) return k;
        const { pz, pzF, pzM, ...reste } = k.bareme;
        return { ...k, bareme: { ...reste, ...(pz ? { paliers: deplierPaliers(pz) } : {}), ...(pzF ? { paliersF: deplierPaliers(pzF) } : {}), ...(pzM ? { paliersM: deplierPaliers(pzM) } : {}) } };
      }),
    })),
  };
}

export function criteresPourSaisie(copie) {
  return {
    competences: (copie?.competences || []).map((c) => ({
      id: c.id,
      nom: c.nom,
      ...(c.auChoix ? { auChoix: true } : {}),
      ...(Number(c.cumulMax) > 0 ? { cumulMax: Number(c.cumulMax) } : {}),
      ...(c.ratio ? { ratio: true } : {}),
      ...(c.quotient?.num && c.quotient?.den ? { quotient: { num: c.quotient.num, den: c.quotient.den } } : {}),
      ...(c.gardien?.encaisses && c.gardien?.tentes ? { gardien: { encaisses: c.gardien.encaisses, tentes: c.gardien.tentes } } : {}),
      ...(c.exclueGardien ? { exclueGardien: true } : {}),
      criteres: (c.criteres || []).map((k) => ({
        id: k.id, libelle: k.libelle, typeSaisie: k.typeSaisie,
        ...(Number(k.nbEssais) > 1 ? { nbEssais: Number(k.nbEssais) } : {}),
        ...(k.unite ? { unite: k.unite } : {}),
        ...(k.compteur ? { compteur: true, couleur: k.couleur || '', ...(k.facultatif ? { facultatif: true } : {}) } : {}),
        ...(k.role ? { role: k.role } : {}),
        ...(k.bareme?.niveaux ? { bareme: { niveaux: k.bareme.niveaux.map((n) => (n.maitrise ? { libelle: `N${n.maitrise}`, maitrise: n.maitrise } : { libelle: n.libelle })) } } : {}),
        // Critères chiffrés (vitesse, écart au projet…) : barème plié, pour afficher les points sur la tablette.
        ...(TYPES_NUMERIQUES.includes(k.typeSaisie) && k.bareme ? { bareme: baremePourTablette(k.bareme) } : {}),
      })),
    })),
  };
}

/**
 * Minimisation des données : sur les tablettes, le nom de famille est réduit à son initiale (« Zoé B. »).
 * Si deux élèves ont le même prénom et la même initiale, on ajoute des lettres jusqu'à les distinguer.
 */
export function nomsAbreges(eleves) {
  const abrege = (nom, n) => (nom.length <= n ? nom : `${nom.slice(0, n)}.`);
  const longueurs = eleves.map(() => 1);
  for (let tour = 0; tour < 40; tour += 1) {
    const vus = new Map();
    eleves.forEach((e, i) => {
      const k = `${e.prenom}|${abrege(e.nom || '', longueurs[i])}`.toLocaleLowerCase('fr');
      if (!vus.has(k)) vus.set(k, []);
      vus.get(k).push(i);
    });
    let change = false;
    for (const ids of vus.values()) {
      if (ids.length < 2) continue;
      for (const i of ids) if (longueurs[i] < (eleves[i].nom || '').length) { longueurs[i] += 1; change = true; }
    }
    if (!change) break;
  }
  return eleves.map((e, i) => ({ ...e, nom: abrege(e.nom || '', longueurs[i]) }));
}

/**
 * Prépare le fichier de séance : uniquement ce qu'il faut pour saisir.
 * Ni notes ni poids ; barème des critères chiffrés (pour afficher les points) ; prénom, initiale du nom,
 * et sexe (F / M) seulement si l'évaluation a des barèmes filles / garçons.
 */
export async function creerPaquet({ evaluation, classe, eleves, code, direct = null }) {
  if (!codeValide(code)) throw new Error('Le code enseignant doit comporter 4 chiffres.');
  const sel = nouvelId('sel');
  return {
    format: FORMAT_SEANCE,
    version: VERSION,
    id: nouvelId('seance'),
    creeLe: new Date().toISOString(),
    evaluation: { id: evaluation.id, nom: evaluation.nom, ...(evaluation.baremesSexues ? { baremesSexues: true } : {}), copieCriteres: criteresPourSaisie(evaluation.copieCriteres) },
    classe: { id: classe.id, nom: classe.nom },
    eleves: nomsAbreges(eleves
      .filter((e) => e.actif !== false)
      // Sexe (F / M) seulement si l'évaluation a des barèmes filles / garçons : pour calculer la note affichée.
      .map((e) => ({ id: e.id, nom: e.nom, prenom: e.prenom, ...(evaluation.baremesSexues && ['F', 'M'].includes(e.sexe) ? { sexe: e.sexe } : {}) }))
      .sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'))),
    verrou: { sel, empreinte: await empreinteCode(code, sel) },
    ...(direct ? { direct } : {}),
  };
}

/** Vérifie qu'un fichier lu est bien un fichier de séance exploitable. */
export function lirePaquet(texte) {
  let p;
  try { p = typeof texte === 'string' ? JSON.parse(texte) : texte; } catch { throw new Error('Fichier illisible.'); }
  if (p?.format !== FORMAT_SEANCE) throw new Error('Ce fichier n’est pas un fichier de séance ÉvalEPS.');
  if (p.version > VERSION) throw new Error('Fichier créé par une version plus récente : mettez l’application à jour.');
  if (!p.evaluation?.id || !Array.isArray(p.eleves) || !p.verrou?.empreinte) throw new Error('Fichier de séance incomplet.');
  return p;
}

// ---------------------------------------------------------------- État de la tablette
const etatVide = () => ({ actif: false, surCetAppareil: false, paquet: null, tablette: null, observateurId: null, saisies: [], exporteLe: null, envoyees: {}, enAttente: null });

export function lireEtat() {
  try { return { ...etatVide(), ...(JSON.parse(stockage.getItem(CLE_STOCKAGE)) || {}) }; } catch { return etatVide(); }
}

const abonnes = new Set();
export function abonner(f) { abonnes.add(f); return () => abonnes.delete(f); }
function ecrire(etat) {
  stockage.setItem(CLE_STOCKAGE, JSON.stringify(etat));
  for (const f of abonnes) { try { f(etat); } catch { /* sans effet sur les autres */ } }
  return etat;
}

/** Active le mode élève avec un fichier de séance. */
export function demarrer(paquet, { surCetAppareil = false } = {}) {
  const avant = lireEtat();
  const memeSeance = avant.paquet?.id === paquet.id;
  return ecrire({
    ...etatVide(),
    actif: true,
    surCetAppareil,
    paquet,
    tablette: avant.tablette || { id: nouvelId('tab'), nom: '' },
    saisies: memeSeance ? avant.saisies : [],
    observateurId: memeSeance ? avant.observateurId : null,
    envoyees: memeSeance ? (avant.envoyees || {}) : {},
  });
}

/**
 * Saisies pas encore récupérées par l'enseignant : ni exportées (QR code des saisies ou fichier)
 * depuis leur dernière modification, ni confirmées par le serveur (wifi).
 */
export function saisiesNonRecuperees(e = lireEtat()) {
  return (e.saisies || []).filter((s) => !(e.exporteLe && s.saisieLe <= e.exporteLe) && e.envoyees?.[`${s.eleveId}|${s.critereId}|${s.essai}`] !== s.saisieLe).length;
}

/**
 * Une nouvelle séance arrive sur la tablette (QR code). Si la séance en cours a encore des saisies
 * non récupérées, la nouvelle séance est mise en attente : elle ne pourra démarrer qu'une fois la séance
 * en cours terminée avec le code de son enseignant. Sinon elle démarre tout de suite.
 */
export function proposerSeance(paquet) {
  const e = lireEtat();
  if (e.actif && e.paquet && e.paquet.id !== paquet.id) {
    const restantes = saisiesNonRecuperees(e);
    if (restantes > 0) { ecrire({ ...e, enAttente: paquet }); return { statut: 'en_attente', restantes }; }
  }
  demarrer(paquet);
  return { statut: 'demarree', restantes: 0 };
}

/** Oublie la séance en attente (la séance en cours continue). */
export function abandonnerSeanceEnAttente() { const e = lireEtat(); return ecrire({ ...e, enAttente: null }); }

/** Mémorise les saisies confirmées par le serveur (synchronisation wifi). */
export function noterEnvoyees(envoyees) { const e = lireEtat(); return e.actif ? ecrire({ ...e, envoyees }) : e; }

// ---------------------------------------------------------------- Binômes d'observateurs
// Une tablette peut servir à deux élèves : l'observateur est alors un binôme, noté « id1+id2 ».
export const SEPARATEUR_BINOME = '+';

/** Identifiants des élèves d'un observateur (un élève seul ou un binôme). */
export function idsObservateur(observateur) {
  return String(observateur || '').split(SEPARATEUR_BINOME).filter(Boolean);
}

/** Nom affiché d'un observateur : « Zoé B. et Lucas C. » pour un binôme. */
export function nomObservateur(observateur, eleves, format = (e) => `${e.prenom} ${e.nom}`) {
  const noms = idsObservateur(observateur).map((id) => eleves.find((e) => e.id === id)).filter(Boolean).map(format);
  return noms.length ? noms.join(' et ') : '';
}

/**
 * Observateur à inscrire sur une saisie : si le binôme observe l'un de ses deux membres,
 * c'est l'autre membre qui observe ; sinon, le binôme.
 */
export function observateurDeSaisie(observateur, eleveId) {
  const ids = idsObservateur(observateur);
  if (ids.length === 2 && ids.includes(eleveId)) return ids.find((id) => id !== eleveId);
  return ids.join(SEPARATEUR_BINOME);
}

/** Choisit l'observateur : un identifiant, ou un tableau d'un ou deux identifiants (binôme). */
export function choisirObservateur(eleveIds) {
  const ids = (Array.isArray(eleveIds) ? eleveIds : [eleveIds]).filter(Boolean).slice(0, 2);
  return ecrire({ ...lireEtat(), observateurId: ids.length ? ids.join(SEPARATEUR_BINOME) : null });
}
export function nommerTablette(nom) { const e = lireEtat(); return ecrire({ ...e, tablette: { ...e.tablette, nom: String(nom).slice(0, 30) } }); }

/** Enregistre une saisie (remplace la précédente pour le même élève, critère et essai). */
export function saisir({ eleveId, critereId, essai = 1, valeur }) {
  const e = lireEtat();
  if (!e.actif || !e.observateurId) throw new Error('Choisissez d’abord votre nom.');
  const cle = (s) => `${s.eleveId}|${s.critereId}|${s.essai}`;
  const nouvelle = {
    idClient: nouvelId('obs'), evaluationId: e.paquet.evaluation.id, eleveId, critereId, essai: Number(essai) || 1,
    valeur: valeur === undefined ? null : valeur, saisieLe: new Date().toISOString(), observateurEleveId: observateurDeSaisie(e.observateurId, eleveId), tabletteId: e.tablette.id,
  };
  const saisies = e.saisies.filter((s) => cle(s) !== cle(nouvelle));
  return ecrire({ ...e, saisies: [...saisies, nouvelle] });
}

/** Fichier de saisies à transmettre à l'enseignant. */
export function exporterSaisies() {
  const e = lireEtat();
  if (!e.paquet) throw new Error('Aucune séance sur cette tablette.');
  const fichier = {
    format: FORMAT_SAISIES, version: VERSION, seanceId: e.paquet.id, evaluationId: e.paquet.evaluation.id,
    classe: e.paquet.classe.nom, tablette: e.tablette, exporteLe: new Date().toISOString(), saisies: e.saisies,
  };
  ecrire({ ...e, exporteLe: fichier.exporteLe });
  return fichier;
}

/** Quitte le mode élève et efface la séance de la tablette (noms des élèves compris). */
/** Termine la séance (efface ses saisies). Si une autre séance attendait, elle démarre (sauf suivante: false). */
export function terminer({ suivante = true } = {}) {
  const e = lireEtat();
  ecrire({ ...etatVide(), tablette: e.tablette });
  if (suivante && e.enAttente) return demarrer(e.enAttente);
  return lireEtat();
}

// ---------------------------------------------------------------- Import chez l'enseignant
export function lireFichierSaisies(texte) {
  let f;
  try { f = typeof texte === 'string' ? JSON.parse(texte) : texte; } catch { throw new Error('Fichier illisible.'); }
  if (f?.format !== FORMAT_SAISIES || !Array.isArray(f.saisies)) throw new Error('Ce fichier n’est pas un fichier de saisies ÉvalEPS.');
  return f;
}

/**
 * Prépare l'import de fichiers de saisies dans une évaluation.
 * Règles : une saisie remplace l'observation existante seulement si elle est plus récente ;
 * un même élève observateur (seul ou dans un binôme) sur deux tablettes différentes est signalé.
 * @returns {{ aEcrire, ignorees, inconnues, autreEvaluation, observateurs, alertes }}
 */
export function planifierImport(fichiers, { evaluation, eleves, observations = [] }) {
  const idsEleves = new Set(eleves.map((e) => e.id));
  const idsCriteres = new Set((evaluation.copieCriteres?.competences || []).flatMap((c) => c.criteres.map((k) => k.id)));
  const cle = (o) => `${o.eleveId}|${o.critereId}|${Number(o.essai) || 1}`;
  const existantes = new Map(observations.map((o) => [cle(o), o]));
  const retenues = new Map();
  const res = { aEcrire: [], ignorees: 0, inconnues: 0, autreEvaluation: 0, observateurs: [], alertes: [] };
  const tablettesParObservateur = new Map();
  const parTablette = new Map();

  for (const f of fichiers) {
    if (f.evaluationId !== evaluation.id) { res.autreEvaluation += f.saisies.length; continue; }
    for (const s of f.saisies) {
      if (!idsEleves.has(s.eleveId) || !idsCriteres.has(s.critereId)) { res.inconnues += 1; continue; }
      const tab = s.tabletteId || f.tablette?.id || 'inconnue';
      for (const id of idsObservateur(s.observateurEleveId)) {
        if (!tablettesParObservateur.has(id)) tablettesParObservateur.set(id, new Set());
        tablettesParObservateur.get(id).add(tab);
      }
      const k = `${tab}|${s.observateurEleveId}`;
      if (!parTablette.has(k)) parTablette.set(k, { tabletteId: tab, tabletteNom: f.tablette?.nom || '', observateurEleveId: s.observateurEleveId, nombre: 0 });
      parTablette.get(k).nombre += 1;
      const precedente = retenues.get(cle(s)) || existantes.get(cle(s));
      if (precedente && String(precedente.saisieLe || '') >= String(s.saisieLe || '')) { res.ignorees += 1; continue; }
      retenues.set(cle(s), s);
    }
  }
  res.aEcrire = [...retenues.values()];
  res.observateurs = [...parTablette.values()];
  for (const [obs, tabs] of tablettesParObservateur) {
    if (tabs.size > 1) res.alertes.push({ type: 'meme_nom_plusieurs_tablettes', observateurEleveId: obs, tablettes: [...tabs] });
  }
  return res;
}

/** Les observations marquées douteuses (tablette exclue) ne comptent pas dans les notes. */
export const observationsValides = (observations) => observations.filter((o) => !o.douteuse);

// ---------------------------------------------------------------- QR code
// Le fichier de séance est compressé puis placé dans l'adresse de l'application, après le « # » :
// cette partie de l'adresse n'est jamais envoyée au serveur (GitHub Pages).
export const PREFIXE_ADRESSE = '#/seance/';
export const TAILLE_MAX_QR = 2300; // au-delà, le QR code devient difficile à lire sur un écran

const versBase64Url = (octets) => {
  let b = '';
  for (let i = 0; i < octets.length; i += 0x8000) b += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const depuisBase64Url = (texte) => {
  const b = atob(texte.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
async function transformer(octets, flux) {
  const sortie = new Blob([octets]).stream().pipeThrough(flux);
  return new Uint8Array(await new Response(sortie).arrayBuffer());
}

export async function encoderPaquet(paquet) {
  const octets = new TextEncoder().encode(JSON.stringify(paquet));
  return versBase64Url(await transformer(octets, new CompressionStream('deflate-raw')));
}

export async function decoderPaquet(texte) {
  let octets;
  try { octets = await transformer(depuisBase64Url(String(texte).trim()), new DecompressionStream('deflate-raw')); } catch { throw new Error('QR code de séance illisible.'); }
  return lirePaquet(new TextDecoder().decode(octets));
}

/** Adresse complète à mettre dans le QR code. */
export async function adresseSeance(paquet, base) {
  return `${base}${PREFIXE_ADRESSE}${await encoderPaquet(paquet)}`;
}

// ---------------------------------------------------------------- Retour des saisies par QR code
// La tablette affiche un ou plusieurs QR codes ; l'enseignant les scanne dans ÉvalEPS.
// Format d'une partie : EVQ1|<lot>|<numéro>|<total>|<données compressées en base64url>
export const PREFIXE_QR_SAISIES = 'EVQ1';
export const TAILLE_PARTIE_QR = 900;

/** Forme compacte : identifiants communs en tête, une ligne par saisie, horodatage en secondes relatives. */
export function compacterSaisies(f) {
  const base = Math.min(...f.saisies.map((s) => Date.parse(s.saisieLe) || 0), Date.parse(f.exporteLe) || Date.now());
  return {
    v: VERSION, s: f.seanceId, e: f.evaluationId, c: f.classe, t: f.tablette, x: f.exporteLe, b: base,
    l: f.saisies.map((s) => [s.eleveId, s.critereId, Number(s.essai) || 1, s.valeur, Math.round(((Date.parse(s.saisieLe) || base) - base) / 1000), s.observateurEleveId]),
  };
}

export function decompacterSaisies(o) {
  if (!o || !Array.isArray(o.l) || !o.e) throw new Error('QR code de saisies incomplet.');
  const tablette = o.t || { id: 'inconnue', nom: '' };
  return {
    format: FORMAT_SAISIES, version: o.v, seanceId: o.s, evaluationId: o.e, classe: o.c, tablette, exporteLe: o.x,
    saisies: o.l.map(([eleveId, critereId, essai, valeur, ecart, observateurEleveId]) => ({
      idClient: `${tablette.id}:${eleveId}:${critereId}:${essai}`, evaluationId: o.e, eleveId, critereId, essai, valeur,
      saisieLe: new Date(o.b + ecart * 1000).toISOString(), observateurEleveId, tabletteId: tablette.id,
    })),
  };
}

/** Découpe le fichier de saisies en textes de QR code (un seul s'il est petit). */
export async function encoderSaisiesQr(fichier, taille = TAILLE_PARTIE_QR) {
  const octets = new TextEncoder().encode(JSON.stringify(compacterSaisies(fichier)));
  const donnees = versBase64Url(await transformer(octets, new CompressionStream('deflate-raw')));
  const lot = Math.random().toString(36).slice(2, 8);
  const morceaux = [];
  for (let i = 0; i < donnees.length; i += taille) morceaux.push(donnees.slice(i, i + taille));
  if (!morceaux.length) morceaux.push('');
  return morceaux.map((m, i) => [PREFIXE_QR_SAISIES, lot, i + 1, morceaux.length, m].join('|'));
}

/** Rassemble les parties scannées (dans n'importe quel ordre, doublons ignorés). */
export function creerAssembleur() {
  const lots = new Map();
  return {
    /** @returns {Promise<{lot, recues, total, nouvelle, fichier?}>} fichier présent quand le lot est complet */
    async ajouter(texte) {
      const morceaux = String(texte || '').split('|');
      if (morceaux[0] !== PREFIXE_QR_SAISIES || morceaux.length !== 5) throw new Error('Ce QR code ne contient pas de saisies ÉvalEPS.');
      const [, lot, num, tot, donnees] = morceaux;
      const n = Number(num); const total = Number(tot);
      if (!(n >= 1 && n <= total)) throw new Error('QR code de saisies abîmé.');
      if (!lots.has(lot)) lots.set(lot, { total, parties: new Map(), fichier: null });
      const l = lots.get(lot);
      const nouvelle = !l.parties.has(n);
      l.parties.set(n, donnees);
      if (l.parties.size === l.total && !l.fichier) {
        const tout = [...l.parties.entries()].sort((a, b) => a[0] - b[0]).map(([, d]) => d).join('');
        let octets;
        try { octets = await transformer(depuisBase64Url(tout), new DecompressionStream('deflate-raw')); } catch { throw new Error('QR codes de saisies illisibles.'); }
        l.fichier = decompacterSaisies(JSON.parse(new TextDecoder().decode(octets)));
      }
      return { lot, recues: l.parties.size, total: l.total, nouvelle, fichier: l.fichier };
    },
    etat() { return [...lots.entries()].map(([lot, l]) => ({ lot, recues: l.parties.size, total: l.total, fichier: l.fichier })); },
  };
}
