// Copie de sécurité du stockage web dans un fichier de l'application iOS, relue si iOS a vidé le stockage web.
// Sans Capacitor ni interface : les accès aux fichiers sont fournis par src/natif/demarrer.jsx. Le site n'utilise pas ce module.
//
// - Le stockage web reste la source : rien ne change dans accesDonnees.js, modeEleve.js, etc.
// - Deux fichiers en alternance : une écriture coupée net laisse l'autre intact. L'ancien est supprimé après chaque
//   écriture réussie, pour qu'un élève effacé ne reste pas dans un vieux fichier.
// - Chaque copie a un numéro, inscrit aussi dans le stockage web avant l'écriture. Fichier plus récent que le stockage web
//   (vidé, ou dernières écritures perdues par iOS) : on relit le fichier.

export const CLE_NUMERO = 'evaleps:copie:v1';
const PREFIXE = 'evaleps';
const FICHIERS = ['copie-a.json', 'copie-b.json'];
const FORMAT = 'evaleps-copie';

/** Le stockage web est vide et la copie existe mais ne peut pas être lue : ne rien écrire avant d'avoir demandé à l'utilisateur. */
export class CopieIllisible extends Error {
  constructor() { super('Vos données n’ont pas pu être relues.'); this.name = 'CopieIllisible'; }
}

const clesDe = (stockage) => Array.from({ length: stockage.length }, (_, i) => stockage.key(i)).filter((k) => k !== null && aCopier(k));

/** Clé dont l'écriture demande une nouvelle copie (pas le numéro de copie lui-même). */
export const aCopier = (cle) => String(cle).startsWith(PREFIXE) && cle !== CLE_NUMERO;

/** Copie valide, ou null si le fichier est incomplet ou d'un autre format. Fonction pure. */
export function lireCopie(texte) {
  try {
    const c = JSON.parse(texte);
    return c?.format === FORMAT && Number.isInteger(c.numero) && c.numero > 0 && c.valeurs && typeof c.valeurs === 'object' && Array.isArray(c.operations) ? c : null;
  } catch { return null; }
}

/**
 * fichiers : { lire(nom) → texte ou null si absent, ecrire(nom, texte), supprimer(nom) }, tous asynchrones.
 * stockage : localStorage. operations() et reinjecter(liste) : saisies en attente d'envoi (lib/fileSynchro.js).
 */
export function creerCopie({ fichiers, stockage, operations, reinjecter, delai = 400, reprise = 10000 }) {
  let numero = 0;
  let prochain = 0; // fichier à écrire : jamais celui de la dernière bonne copie
  let ouverte = false;
  let minuterie = null;
  let ecriture = null; // promesse de l'écriture en cours
  let aRefaire = false;
  let derniere = null; // contenu de la dernière copie réussie
  let etat = { erreur: false, retrouvees: false };
  const abonnes = new Set();
  const publier = (champs) => { etat = { ...etat, ...champs }; for (const f of abonnes) f(etat); };

  /** À appeler avant toute lecture des données. Renvoie true si elles viennent de la copie. `sansCopie` : repartir sans elle. */
  async function ouvrir({ sansCopie = false } = {}) {
    const connu = Number(stockage.getItem(CLE_NUMERO)) || 0;
    let meilleure = null;
    let illisible = false;
    if (!sansCopie) {
      for (const [i, nom] of FICHIERS.entries()) {
        let texte;
        try { texte = await fichiers.lire(nom); } catch { illisible = true; continue; }
        if (texte === null) continue;
        const c = lireCopie(texte);
        if (!c) illisible = true;
        else if (!meilleure || c.numero > meilleure.c.numero) meilleure = { c, i };
      }
      if (!meilleure && illisible && !connu) throw new CopieIllisible();
    }
    const retrouvees = !!meilleure && meilleure.c.numero > connu;
    if (retrouvees) {
      for (const k of clesDe(stockage)) if (!(k in meilleure.c.valeurs)) stockage.removeItem(k);
      for (const [k, v] of Object.entries(meilleure.c.valeurs)) stockage.setItem(k, v);
      await reinjecter(meilleure.c.operations);
      stockage.setItem(CLE_NUMERO, String(meilleure.c.numero));
    }
    numero = Math.max(connu, meilleure?.c.numero || 0);
    prochain = meilleure ? 1 - meilleure.i : 0;
    ouverte = true;
    publier({ retrouvees });
    return retrouvees;
  }

  async function ecrire() {
    // Les saisies en attente d'abord : une saisie envoyée entre les deux lectures est alors comptée deux fois, jamais perdue.
    const attente = await operations();
    const valeurs = Object.fromEntries(clesDe(stockage).map((k) => [k, stockage.getItem(k)]));
    if (!Object.keys(valeurs).length && !attente.length && !numero) return; // rien à garder au tout premier lancement
    const contenu = JSON.stringify([valeurs, attente]);
    if (contenu === derniere) return;
    numero += 1;
    stockage.setItem(CLE_NUMERO, String(numero));
    await fichiers.ecrire(FICHIERS[prochain], JSON.stringify({ format: FORMAT, numero, le: new Date().toISOString(), valeurs, operations: attente }));
    prochain = 1 - prochain;
    await fichiers.supprimer(FICHIERS[prochain]);
    derniere = contenu;
  }

  /** Écrit la copie maintenant ; une seule écriture à la fois, et une de plus si les données ont changé entre-temps. */
  function maintenant() {
    clearTimeout(minuterie); minuterie = null;
    if (!ouverte) return Promise.resolve();
    if (ecriture) { aRefaire = true; return ecriture; }
    ecriture = (async () => {
      try {
        do { aRefaire = false; await ecrire(); } while (aRefaire);
        if (etat.erreur) publier({ erreur: false });
      } catch {
        if (!etat.erreur) publier({ erreur: true });
        minuterie = minuterie || setTimeout(maintenant, reprise);
      } finally { ecriture = null; }
    })();
    return ecriture;
  }

  return {
    ouvrir,
    maintenant,
    /** Les données viennent de changer : copie dans un instant (les changements rapprochés sont regroupés). */
    signaler() { if (ecriture) aRefaire = true; else if (ouverte && (!minuterie || etat.erreur)) { clearTimeout(minuterie); minuterie = setTimeout(maintenant, delai); } },
    abonner(f) { abonnes.add(f); f(etat); return () => abonnes.delete(f); },
  };
}
