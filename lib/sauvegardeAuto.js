// Sauvegarde automatique dans un dossier choisi par l'enseignant (Chrome et Edge sur ordinateur), et rappel ailleurs.
// Sans interface : le navigateur est branché dans src/outils/sauvegardeAuto.js. Aucun serveur.
//
// - Même format et même chiffrement que la sauvegarde manuelle : elle se rouvre par « Restaurer », avec le mot de passe.
// - Le mot de passe n'est jamais gardé : seulement une clé de chiffrement que le navigateur refuse de montrer.
// - Chaque activation a son nom de fichier : elle ne remplace jamais une sauvegarde plus ancienne ou d'un autre ordinateur.
// - Si toutes les classes ont disparu, on demande avant de remplacer une sauvegarde qui en contenait.
import { creerSauvegarde, empreinte, preparerCle, resume } from './sauvegarde.js';

export const CLE_REPERES = 'evaleps:sauvegardes:v1';
export const JOURS_RAPPEL = 7;
const PREFIXE = 'sauvegarde-auto-evaleps';
const jourLocal = (d) => d.toLocaleDateString('fr-CA'); // AAAA-MM-JJ

/** Empreinte du contenu, sans le journal (il change sans que les données changent). */
export function empreinteDonnees(donnees) {
  const tri = Object.keys(donnees).filter((e) => e !== 'Journal').sort()
    .map((e) => [e, [...donnees[e]].sort((a, b) => (a.id < b.id ? -1 : 1))]);
  return empreinte(JSON.stringify(tri));
}

export const nomsFichiers = (id) => ({ courant: `${PREFIXE}-${id}.json`, precedent: `${PREFIXE}-${id}-precedente.json` });

/** Faut-il rappeler de sauvegarder ? Fonction pure. */
export function doitRappeler({ change, classes, repere, date }) {
  if (!change || !classes || repere.reporte === jourLocal(date)) return false;
  return date.getTime() - Date.parse(repere.le || repere.vu) >= JOURS_RAPPEL * 864e5;
}

async function ecrireFichier(dossier, nom, texte) {
  const f = await dossier.getFileHandle(nom, { create: true });
  const flux = await f.createWritable(); // écrit à part : l'ancien fichier n'est remplacé qu'à la fermeture
  try { await flux.write(texte); } catch (e) { await flux.abort?.().catch(() => {}); throw e; }
  await flux.close();
  if ((await f.getFile()).size !== new Blob([texte]).size) throw new Error('Fichier incomplet');
}

/**
 * contexte() → { cle, demo, auteur } de l'enseignant connecté, ou null.
 * exporter() → toutes ses données. magasin : { lire, ecrire, supprimer } asynchrone (réglages, dont le dossier).
 * stockage : localStorage (dates seulement). derniereManuelle() : date de la dernière sauvegarde manuelle déjà connue.
 */
export function creerSauvegardeAuto({ contexte, exporter, magasin, stockage, derniereManuelle = () => null, horloge = () => new Date(), delai = 15000, verrou = (f) => f() }) {
  const VIDE = { cle: null, active: false, statut: 'inactive', le: null, dossier: '', fichier: '', rappel: false, reporte: false };
  let etat = VIDE;
  let minuterie = null;
  let suite = Promise.resolve();
  const abonnes = new Set();
  const publier = (e) => { etat = e; for (const f of abonnes) f(); };

  const lireReperes = () => { try { return JSON.parse(stockage.getItem(CLE_REPERES)) || {}; } catch { return {}; } };
  const garderRepere = (cle, champs) => {
    const tous = lireReperes();
    tous[cle] = { ...tous[cle], ...champs };
    try { stockage.setItem(CLE_REPERES, JSON.stringify(tous)); } catch { /* stockage plein : le rappel reviendra */ }
    return tous[cle];
  };
  /** Une opération à la fois. */
  const enchainer = (f) => { const p = suite.then(f); suite = p.catch(() => {}); return p; };

  /** Données de l'enseignant connecté, ou null s'il n'y en a pas (ou s'il a changé pendant la lecture). */
  async function lireDonnees() {
    const ctx = contexte();
    if (!ctx) return null;
    const donnees = await exporter();
    if (contexte()?.cle !== ctx.cle) return null;
    return { ctx, donnees, trace: await empreinteDonnees(donnees) };
  }

  async function ecrire(conf, { ctx, donnees, trace }) {
    const date = horloge();
    const { courant, precedent } = nomsFichiers(conf.id);
    const { classes } = resume(donnees);
    // Une fois par jour, la sauvegarde du dernier jour d'utilisation est mise de côté ; de même avant une sauvegarde sans classe.
    if (conf.le && (jourLocal(new Date(conf.le)) !== jourLocal(date) || (!classes && conf.classes))) {
      let ancien = null;
      try { ancien = await (await (await conf.dossier.getFileHandle(courant)).getFile()).text(); } catch (e) { if (e?.name !== 'NotFoundError') throw e; }
      if (ancien) await ecrireFichier(conf.dossier, precedent, ancien);
    }
    await ecrireFichier(conf.dossier, courant, JSON.stringify(await creerSauvegarde(donnees, { auteur: ctx.auteur, cle: conf.cle })));
    const suivante = { ...conf, le: date.toISOString(), trace, classes };
    await magasin.ecrire(ctx.cle, suivante);
    garderRepere(ctx.cle, { le: suivante.le, trace, reporte: null });
    return suivante;
  }

  async function verifier({ forcer = false } = {}) {
    clearTimeout(minuterie); minuterie = null;
    const lu = await lireDonnees();
    if (!lu) { publier(VIDE); return; }
    const { ctx, donnees, trace } = lu;
    const date = horloge();
    let repere = lireReperes()[ctx.cle];
    if (!repere) {
      // Première fois : les données fictives de la démonstration n'ont pas besoin d'être sauvegardées.
      repere = garderRepere(ctx.cle, { vu: date.toISOString(), le: derniereManuelle(), trace: ctx.demo ? trace : null });
    }
    const { classes } = resume(donnees);
    const reporte = repere.reporte === jourLocal(date);
    let conf = await magasin.lire(ctx.cle);
    if (!conf) {
      publier({ ...VIDE, cle: ctx.cle, le: repere.le || null, rappel: doitRappeler({ change: trace !== repere.trace, classes, repere, date }) });
      return;
    }
    const base = { cle: ctx.cle, active: true, dossier: conf.dossier.name, fichier: nomsFichiers(conf.id).courant, rappel: false, reporte };
    if (conf.trace === trace && !forcer) { publier({ ...base, statut: 'a_jour', le: conf.le }); return; }
    if (!classes && conf.classes && !forcer) { publier({ ...base, statut: 'vide', le: conf.le }); return; }
    try {
      if (await conf.dossier.queryPermission({ mode: 'readwrite' }) !== 'granted') { publier({ ...base, statut: 'autorisation', le: conf.le }); return; }
      conf = await verrou(() => ecrire(conf, lu));
      publier({ ...base, statut: 'a_jour', le: conf.le, reporte: false });
    } catch (e) {
      publier({ ...base, statut: e?.name === 'NotAllowedError' ? 'autorisation' : 'erreur', le: conf.le });
    }
  }

  return {
    etat: () => etat,
    abonner(f) { abonnes.add(f); return () => abonnes.delete(f); },
    /** Compare les données à la dernière sauvegarde, et sauvegarde si c'est activé. */
    verifier: (options) => enchainer(() => verifier(options)),
    /** Les données viennent de changer : sauvegarde un peu plus tard, les changements rapprochés étant regroupés. */
    signaler() { if (!minuterie) minuterie = setTimeout(() => { enchainer(verifier); }, delai); },
    /** L'application passe à l'arrière-plan ou se ferme : ne pas attendre. */
    presser() { if (minuterie) enchainer(verifier); },
    arreterMinuterie() { clearTimeout(minuterie); minuterie = null; },

    /** Première sauvegarde dans le dossier choisi ; rien n'est activé si elle échoue. */
    activer: (dossier, motDePasse) => enchainer(async () => {
      const cle = await preparerCle(motDePasse);
      const lu = await lireDonnees();
      if (!lu) throw new Error('Connectez-vous pour activer la sauvegarde automatique.');
      const id = [...globalThis.crypto.getRandomValues(new Uint8Array(3))].map((o) => o.toString(16).padStart(2, '0')).join('');
      try { await verrou(() => ecrire({ id, dossier, cle, le: null }, lu)); } catch (e) {
        throw new Error(e?.name === 'NotAllowedError' ? 'Le navigateur n’a pas l’autorisation d’écrire dans ce dossier.' : 'Écriture impossible dans ce dossier. Choisissez-en un autre.');
      }
      await verifier();
    }),
    /** À appeler sur un toucher : le navigateur redemande l'accès au dossier. */
    async autoriser() {
      const conf = etat.cle && await magasin.lire(etat.cle);
      if (!conf) return;
      if (await conf.dossier.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('Autorisation refusée : la sauvegarde automatique reste en attente.');
      await enchainer(verifier);
    },
    /** Arrête la sauvegarde automatique ; les fichiers restent dans le dossier. */
    arreter: () => enchainer(async () => { if (etat.cle) await magasin.supprimer(etat.cle); await verifier(); }),
    /** Sauvegarde manuelle réussie : le rappel repart de zéro. */
    noterManuelle: (donnees) => enchainer(async () => {
      const ctx = contexte();
      if (!ctx) return;
      garderRepere(ctx.cle, { le: horloge().toISOString(), trace: await empreinteDonnees(donnees), reporte: null });
      await verifier();
    }),
    /** « Plus tard » : plus de bandeau avant demain. */
    reporter: () => enchainer(async () => { if (etat.cle) garderRepere(etat.cle, { reporte: jourLocal(horloge()) }); await verifier(); }),
  };
}
