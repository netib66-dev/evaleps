// Import CSV d'élèves (exports Pronote, SIECLE…). Fonctions pures.

/** Décode des octets : UTF-8 si valide, sinon Windows-1252. */
export function decoderOctets(octets) {
  const u8 = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  try {
    let texte = new TextDecoder('utf-8', { fatal: true }).decode(u8);
    if (texte.charCodeAt(0) === 0xfeff) texte = texte.slice(1);
    return { texte, encodage: 'UTF-8' };
  } catch {
    return { texte: new TextDecoder('windows-1252').decode(u8), encodage: 'Windows-1252' };
  }
}

/** Séparateur le plus fréquent et le plus régulier sur les premières lignes : ; , ou tabulation. */
export function detecterSeparateur(texte) {
  const lignes = texte.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let meilleur = ';';
  let score = -1;
  for (const sep of [';', ',', '\t']) {
    const comptes = lignes.map((l) => l.split(sep).length - 1);
    if (!comptes.length || comptes[0] === 0) continue;
    const reguliers = comptes.filter((c) => c === comptes[0]).length;
    const s = reguliers * 100 + comptes[0];
    if (s > score) { score = s; meilleur = sep; }
  }
  return meilleur;
}

/** Analyse CSV avec guillemets ("a;b", "" pour un guillemet). Renvoie un tableau de lignes. */
export function analyserCsv(texte, separateur) {
  const lignes = [];
  let ligne = [];
  let champ = '';
  let guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"') {
        if (texte[i + 1] === '"') { champ += '"'; i++; } else guillemets = false;
      } else champ += c;
    } else if (c === '"' && champ === '') {
      guillemets = true;
    } else if (c === separateur) {
      ligne.push(champ); champ = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(champ); champ = '';
      if (ligne.some((x) => x.trim() !== '')) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim() !== '')) lignes.push(ligne);
  return lignes.map((l) => l.map((x) => x.trim()));
}

/** Minuscules, sans accents ni ponctuation. */
export function normaliser(texte) {
  return String(texte || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export const CHAMPS_IMPORT = [
  { cle: 'nom', libelle: 'Nom' },
  { cle: 'prenom', libelle: 'Prénom' },
  { cle: 'classe', libelle: 'Classe' },
  { cle: 'sexe', libelle: 'Sexe' },
  { cle: 'idExterne', libelle: 'Identifiant établissement' },
];

const SYNONYMES = {
  nom: ['nom', 'nom de famille', 'nom eleve', 'nom d usage', 'nom usage', 'patronyme', 'last name', 'lastname'],
  prenom: ['prenom', 'prenom 1', 'premier prenom', 'prenom eleve', 'first name', 'firstname'],
  classe: ['classe', 'division', 'div', 'classes', 'groupe classe', 'libelle classe'],
  sexe: ['sexe', 'genre', 'sex', 'civilite'],
  idExterne: ['id', 'identifiant', 'ine', 'numero', 'num eleve', 'numero eleve', 'id eleve', 'identifiant eleve', 'ele id', 'n national', 'numero national'],
};

/** Propose une correspondance champ -> indice de colonne (ou -1 = ignoré) à partir des en-têtes. */
export function proposerCorrespondance(entetes) {
  const norm = entetes.map(normaliser);
  const correspondance = {};
  const prises = new Set();
  for (const { cle } of CHAMPS_IMPORT) {
    let indice = norm.findIndex((e, i) => !prises.has(i) && SYNONYMES[cle].includes(e));
    if (indice === -1) indice = norm.findIndex((e, i) => !prises.has(i) && SYNONYMES[cle].some((s) => s.length > 2 && e.startsWith(s)));
    correspondance[cle] = indice;
    if (indice >= 0) prises.add(indice);
  }
  return correspondance;
}

export function normaliserSexe(valeur) {
  const v = normaliser(valeur);
  if (['f', 'fille', 'feminin', 'femme', 'mme', 'mlle', '2'].includes(v)) return 'F';
  if (['m', 'g', 'garcon', 'masculin', 'homme', 'h', 'm.', 'mr', '1'].includes(v)) return 'M';
  return 'non_renseigne';
}

const formaterNom = (s) => String(s || '').trim().replace(/\s+/g, ' ');

/**
 * Transforme les lignes de données en élèves candidats et signale les anomalies.
 * classeParDefaut : nom de la classe cible si aucune colonne classe n'est choisie.
 */
export function lireEleves(lignesDonnees, correspondance, classeParDefaut = '') {
  const prendre = (ligne, cle) => (correspondance[cle] >= 0 ? (ligne[correspondance[cle]] ?? '') : '');
  const eleves = [];
  const anomalies = [];
  const vus = new Map();
  lignesDonnees.forEach((ligne, i) => {
    const numero = i + 2; // ligne 1 = en-têtes
    const eleve = {
      ligne: numero,
      nom: formaterNom(prendre(ligne, 'nom')),
      prenom: formaterNom(prendre(ligne, 'prenom')),
      classe: formaterNom(prendre(ligne, 'classe')) || classeParDefaut,
      sexe: correspondance.sexe >= 0 ? normaliserSexe(prendre(ligne, 'sexe')) : 'non_renseigne',
      idExterne: formaterNom(prendre(ligne, 'idExterne')),
    };
    if (!eleve.nom) { anomalies.push({ ligne: numero, type: 'nom_vide', message: `Ligne ${numero} : nom vide, ligne ignorée` }); return; }
    const cle = eleve.idExterne || `${normaliser(eleve.nom)}|${normaliser(eleve.prenom)}|${normaliser(eleve.classe)}`;
    if (vus.has(cle)) {
      anomalies.push({ ligne: numero, type: 'doublon', message: `Ligne ${numero} : doublon de la ligne ${vus.get(cle)} (${eleve.nom} ${eleve.prenom}), ignorée` });
      return;
    }
    vus.set(cle, numero);
    eleves.push(eleve);
  });
  return { eleves, anomalies };
}

const lettresNom = (nom) => normaliser(nom).replace(/[^a-z]/g, '');
const majuscule = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/**
 * Minimisation : ne garde que l'initiale du nom (« Martin » → « M. »). Pour deux élèves de la même
 * classe avec le même prénom et la même initiale, ajoute des lettres jusqu'à les distinguer
 * (« Ma. » / « Mo. ») ; de vrais homonymes reçoivent un numéro (« M.1 », « M.2 »).
 * Le nom complet reste seulement en mémoire (nomComplet), pour reconnaître un élève déjà importé.
 */
export function abregerNoms(eleves) {
  const groupes = new Map();
  for (const e of eleves) {
    const cle = `${normaliser(e.prenom)}|${normaliser(e.classe)}`;
    if (!groupes.has(cle)) groupes.set(cle, []);
    groupes.get(cle).push(e);
  }
  const abreges = new Map();
  for (const groupe of groupes.values()) {
    for (const e of groupe) {
      const l = lettresNom(e.nom);
      const autres = groupe.filter((x) => x !== e).map((x) => lettresNom(x.nom)).filter((x) => x !== l); // vrais homonymes : numérotés ensuite
      let k = 1;
      while (k < l.length && autres.some((a) => a.startsWith(l.slice(0, k)))) k += 1;
      abreges.set(e, `${majuscule(l.slice(0, k) || '?')}.`);
    }
    const parAbrege = new Map();
    for (const e of groupe) { const a = abreges.get(e); parAbrege.set(a, [...(parAbrege.get(a) || []), e]); }
    for (const [a, liste] of parAbrege) if (liste.length > 1) liste.forEach((e, i) => abreges.set(e, `${a}${i + 1}`));
  }
  return eleves.map((e) => ({ ...e, nom: abreges.get(e), nomComplet: e.nom }));
}

/** Noms de classes présents dans le fichier. */
export function classesDuFichier(eleves) {
  return [...new Set(eleves.map((e) => e.classe).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
}

/**
 * Prépare l'import : élève existant (même idExterne, sinon même nom + prénom + classe) -> mise à jour,
 * sinon création. classes : [{ id, nom }] ; existants : [{ id, idExterne, nom, prenom, classeId }].
 * Les élèves dont la classe n'existe pas sont ignorés (créer les classes avant).
 */
export function planifierImport(eleves, classes, existants) {
  const classeParNom = new Map(classes.map((c) => [normaliser(c.nom), c]));
  const parIdExterne = new Map(existants.filter((e) => e.idExterne).map((e) => [e.idExterne, e]));
  const parIdentite = new Map(existants.map((e) => [`${normaliser(e.nom)}|${normaliser(e.prenom)}|${e.classeId}`, e]));
  const aCreer = [];
  const aMettreAJour = [];
  const ignores = [];
  const dejaPris = new Set();
  for (const e of eleves) {
    const classe = classeParNom.get(normaliser(e.classe));
    if (!classe) { ignores.push({ ...e, raison: `Classe inconnue : « ${e.classe || 'vide'} »` }); continue; }
    const donnees = { nom: e.nom, prenom: e.prenom, sexe: e.sexe, classeId: classe.id, ...(e.idExterne ? { idExterne: e.idExterne } : {}) };
    let existant = (e.idExterne && parIdExterne.get(e.idExterne)) || parIdentite.get(`${normaliser(e.nom)}|${normaliser(e.prenom)}|${classe.id}`);
    if (!existant && e.nomComplet) {
      // Nom abrégé : reconnaître l'élève déjà enregistré sous son nom complet ou sous une autre abréviation.
      const complet = lettresNom(e.nomComplet);
      const candidats = existants.filter((x) => x.classeId === classe.id && !dejaPris.has(x.id) && normaliser(x.prenom) === normaliser(e.prenom)
        && lettresNom(x.nom) && complet.startsWith(lettresNom(x.nom)));
      if (candidats.length === 1) [existant] = candidats;
    }
    if (existant && dejaPris.has(existant.id)) existant = null;
    if (existant) { dejaPris.add(existant.id); aMettreAJour.push({ id: existant.id, donnees }); }
    else aCreer.push(donnees);
  }
  return { aCreer, aMettreAJour, ignores };
}
