import { describe, it, expect, beforeAll } from 'vitest';
import QRCode from 'qrcode';
import * as ca from '../cartonOrientation.js';
import { creerPdfAffiches, creerPdfFiches, creerPdfModele } from '../cartonPdf.js';
import * as co from '../orientation.js';
import { generateur } from '../outils.js';

const MIN = 60000;
// Quatre pinces différentes (positions des picots en mm, autour du centre).
const PINCES = [
  [[-4, -4], [0, -4], [4, -4], [-4, 0], [-4, 4], [0, 4], [2, 1]],
  [[-4, -4], [-2, -2], [0, 0], [2, 2], [4, 4], [4, -4], [-1, 4]],
  [[-3, -4], [-3, 0], [-3, 4], [3, -4], [3, 1], [0, 2]],
  [[0, -4], [-3, 0], [3, 0], [-4, 4], [4, 4], [0, 1], [1, -2], [2, 4]],
];
const balises = ca.attribuerSignes(co.creerBalises(4), generateur(1));
const signes = balises.map((b) => b.signe);

/**
 * Photo simulée d'une fiche : perspective, ombre et bruit. `cases` : indice de la pince utilisée dans chaque case, ou null.
 * `noircis` : signe noirci pour chaque balise (0 = rien), `crayon` : gris du trait.
 */
function photo(equipe, cases, { l = 1300, h = 960, coins = [[150, 110], [1160, 170], [1120, 850], [110, 800]], rotation = 0.2, clair = false, rayon = 0.5, graine = 1, trou = 30, noircis = [], crayon = 90 } = {}) {
  const alea = generateur(graine);
  const { modules } = QRCode.create(ca.texteCarton(balises, equipe), { version: ca.QR.version, errorCorrectionLevel: 'M' });
  const versMm = ca.homographie(coins, [[0, 0], [ca.LARGEUR, 0], [ca.LARGEUR, ca.HAUTEUR], [0, ca.HAUTEUR]]);
  const points = cases.flatMap((k, i) => {
    if (k === null) return [];
    const c = ca.casesCarton(balises.length)[i];
    const a = rotation * (alea() - 0.5) * 2;
    return PINCES[k].map(([x, y]) => [c.x + 7.7 + x * Math.cos(a) - y * Math.sin(a), c.y + 7.9 + x * Math.sin(a) + y * Math.cos(a)]);
  });
  const positions = ca.casesCarton(balises.length);
  const encre = (x, y) => {
    if (x < 0 || y < 0 || x > ca.LARGEUR || y > ca.HAUTEUR) return clair ? 250 : 40;
    if (points.some(([a, b]) => Math.hypot(a - x, b - y) < rayon)) return clair ? 255 * 1.5 : trou;
    if (ca.REPERES.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) < ca.REPERE / 2)) return 15;
    for (let i = 0; i < noircis.length; i++) {
      const { mx, my } = positions[i];
      const a = Math.floor((x - mx) / ca.PAS_CARRE), b = Math.floor((y - my) / ca.PAS_CARRE);
      if (a >= 0 && b >= 0 && a < 3 && b < 3 && (noircis[i] >> (3 * b + a)) & 1) return crayon;
    }
    const m = ca.QR.cote / ca.QR.modules;
    const c = Math.floor((x - ca.QR.x) / m), r = Math.floor((y - ca.QR.y) / m);
    if (c >= 0 && r >= 0 && c < ca.QR.modules && r < ca.QR.modules && modules.get(r, c)) return 15;
    return 235;
  };
  const gris = new Uint8ClampedArray(l * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    let v = 0;
    for (const [a, b] of [[0.25, 0.25], [0.75, 0.75]]) v += encre(...ca.projeter(versMm, x + a, y + b)) / 2;
    gris[y * l + x] = v * (clair ? 0.62 : 0.55 + (0.4 * x) / l) + (alea() - 0.5) * 8;
  }
  return [gris, l, h];
}

let lecteur;
beforeAll(async () => { lecteur = await ca.chargerLecteurQr(); });
const lire = (image, avecTrous = true) => {
  const c = ca.chercherCarton(lecteur, ...image);
  return c && { ...c, ...ca.lireFiche(...image, c.points, c.nb, avecTrous) };
};

describe('fiche d’équipe : QR code et disposition', () => {
  it('garde toutes les cases, le QR code et les repères séparés, dans le carton', () => {
    for (const nb of [1, 8, 9, 16]) {
      const cases = ca.casesCarton(nb);
      expect(cases).toHaveLength(nb);
      for (const c of cases) {
        expect(c.x >= 5 && c.y >= 5 && c.x + ca.CASE <= ca.LARGEUR - 5 && c.y + ca.CASE <= ca.HAUTEUR - 5).toBe(true);
        const motif = 2 * ca.PAS_CARRE + ca.CARRE;
        expect(c.my + motif < ca.QR.y - 2 || c.my > ca.QR.y + ca.QR.cote + 2).toBe(true);
        expect(c.my + motif < c.y || c.my > c.y + ca.CASE).toBe(true); // le motif ne touche pas la case à poinçonner
        for (const [x] of ca.REPERES) expect(c.x > x + 4 || c.x + ca.CASE < x - 4).toBe(true);
      }
    }
    expect(ca.problemeCarton(co.creerBalises(16))).toBe(null);
    expect(ca.problemeCarton(co.creerBalises(17))).toMatch(/16 balises/);
  });
  it('identifie le parcours et l’équipe, sans aucun nom', () => {
    const t = ca.texteCarton(balises, 12);
    expect(ca.lireTexteCarton(t)).toEqual({ empreinte: ca.empreinteBalises(balises), equipe: 12, nb: 4 });
    expect(ca.empreinteBalises(co.creerBalises(5))).not.toBe(ca.empreinteBalises(balises));
    for (const autre of ['', 'https://exemple.fr', 'EVCO3:AB:1:0', 'EVCO3:AB:1:17', 'EVQ1:x']) expect(ca.lireTexteCarton(autre)).toBe(null);
  });
  it('crée les PDF : quatre fiches par page, deux affiches par page, le carton modèle seul', async () => {
    const parcours = { nom: 'Forêt', balises };
    expect((await creerPdfFiches(parcours, 13)).getNumberOfPages()).toBe(4);
    expect((await creerPdfAffiches(parcours)).getNumberOfPages()).toBe(2);
    expect((await creerPdfModele(parcours)).getNumberOfPages()).toBe(1);
  });
  it('donne des motifs bien distincts : une erreur sur un ou deux carrés ne donne jamais une autre balise', () => {
    const noirs = (x) => ca.carresNoirs(x).filter(Boolean).length;
    ca.SIGNES.forEach((a, i) => { expect(noirs(a)).toBe(4); ca.SIGNES.slice(i + 1).forEach((b) => expect(noirs(a ^ b)).toBeGreaterThanOrEqual(4)); });
    const b = ca.attribuerSignes(co.creerBalises(16));
    expect(new Set(b.map((x) => x.signe)).size).toBe(16);
    // Une balise ajoutée ou un doublon reçoit un nouveau motif ; les autres gardent le leur (affiches déjà imprimées).
    const c = ca.attribuerSignes([b[0], b[1], { ...b[2], signe: b[0].signe }, { numero: '99' }]);
    expect(c.slice(0, 2)).toEqual(b.slice(0, 2));
    expect(new Set(c.map((x) => x.signe)).size).toBe(4);
  });
});

describe('fiche d’équipe : lecture des motifs noircis', { timeout: 60000 }, () => {
  it('reconnaît juste, faux, vide et oubli, sans fond noir ni pince apprise', () => {
    const oubli = signes[3] & (signes[3] - 1); // un carré en moins
    for (const [noircis, attendu, options] of [
      [signes, ['juste', 'juste', 'juste', 'juste'], {}],
      [[signes[0], signes[2], 0, oubli], ['juste', 'faux', 'vide', 'doute'], { graine: 5, crayon: 130 }],
      [[0, signes[1], signes[2], signes[0]], ['vide', 'juste', 'juste', 'faux'], { graine: 6, coins: [[1150, 860], [140, 800], [170, 100], [1180, 130]] }],
    ]) {
      const r = lire(photo(5, [null, null, null, null], { noircis, ...options }), false);
      expect(r).toMatchObject({ equipe: 5, trous: null });
      expect(r.noircis.map((v, i) => ca.controlerSigne(v, i, signes))).toEqual(attendu);
    }
  });
  it('doute quand le crayon est trop clair, un carré à moitié rempli ou le motif inconnu', () => {
    const v = (signe, noir, blanc = 0.02) => ca.carresNoirs(signe).map((x) => (x ? noir : blanc));
    expect(ca.controlerSigne(v(signes[0], 0.6), 0, signes)).toBe('juste');
    expect(ca.controlerSigne(v(signes[0], 0.18), 0, signes)).toBe('doute');
    expect(ca.controlerSigne(v(0, 0), 0, signes)).toBe('vide');
    const moitie = v(signes[0], 0.7); moitie[moitie.indexOf(0.02)] = 0.3;
    expect(ca.controlerSigne(moitie, 0, signes)).toBe('doute');
    expect(ca.controlerSigne(v(ca.SIGNES.find((x) => !signes.includes(x)), 0.6), 0, signes)).toBe('doute');
  });
  it('le poinçon prouve le passage : sans lui, un motif juste est à vérifier', () => {
    expect(ca.combinerPassage('juste', 'juste', 7)).toBe('juste');
    for (const p of ['vide', 'faux', 'doute']) expect(ca.combinerPassage('juste', p, 0)).toBe('poincon');
    expect(ca.combinerPassage('vide', 'juste', 7)).toBe('doute'); // passé, mais motif oublié
    expect(ca.combinerPassage('vide', 'doute', 5)).toBe('doute');
    expect(ca.combinerPassage('vide', 'doute', 1)).toBe('vide'); // simple saleté
    expect(ca.combinerPassage('faux', 'vide', 0)).toBe('faux');
    expect(ca.combinerPassage('faux', 'juste', 7)).toBe('doute');
  });
});

describe('fiche d’équipe : lecture des trous de pince', { timeout: 60000 }, () => {
  it('apprend les pinces sur le modèle puis reconnaît juste, faux et vide', () => {
    const modele = lire(photo(0, [0, 1, 2, 3], { rotation: 0.05 }));
    expect(modele).toMatchObject({ equipe: 0, nb: 4 });
    expect(modele.trous.map((t) => t.length)).toEqual(PINCES.map((p) => p.length));
    expect(ca.controlerModele(modele.trous, balises)).toEqual({ illisibles: [], semblables: [] });
    const motifs = ca.apprendreMotifs(balises, modele.trous).map((b) => b.motif);
    for (const [cases, attendu, options] of [
      [[0, 1, 2, 3], ['juste', 'juste', 'juste', 'juste'], { graine: 2, rotation: 0.4 }],
      [[0, 3, null, 1], ['juste', 'faux', 'vide', 'faux'], { graine: 3, coins: [[1150, 860], [140, 800], [170, 100], [1180, 130]] }], // carton à l'envers
      [[2, 1, null, 3], ['faux', 'juste', 'vide', 'juste'], { graine: 4, clair: true }], // lumière derrière le carton
    ]) {
      const r = lire(photo(7, cases, options));
      expect(r.equipe).toBe(7);
      expect(r.trous.map((t, i) => ca.controlerCase(t, i, motifs))).toEqual(attendu);
    }
  });
  it('refuse une image mal cadrée ou trop lointaine plutôt que de deviner', () => {
    const coupe = photo(3, [0, 1, 2, 3], { coins: [[150, 110], [1500, 170], [1480, 1000], [110, 900]] });
    expect(lire(coupe)).toMatchObject({ equipe: 3, probleme: 'cadrage' });
    const loin = photo(3, [0, 1, 2, 3], { coins: [[300, 300], [960, 310], [955, 770], [295, 765]], noircis: signes });
    expect(lire(loin)).toMatchObject({ equipe: 3, probleme: 'loin' }); // trop loin pour des trous de pince…
    expect(lire(loin, false).noircis.map((v, i) => ca.controlerSigne(v, i, signes))).toEqual(['juste', 'juste', 'juste', 'juste']); // … mais pas pour les carrés
    expect(lire([new Uint8ClampedArray(400 * 300).fill(200), 400, 300])).toBe(null);
  });
  it('compare les motifs quels que soient la position, l’orientation et la face, trous manquants compris', () => {
    const tourner = (m, a, dx, miroir = 1) => m.map(([x, y]) => [miroir * x * Math.cos(a) - y * Math.sin(a) + dx, miroir * x * Math.sin(a) + y * Math.cos(a) + 1]);
    expect(ca.ressemblance(PINCES[0], tourner(PINCES[0], 2.5, 3))).toBe(1);
    expect(ca.ressemblance(PINCES[0], tourner(PINCES[0], 0.3, 3, -1))).toBe(1);
    expect(ca.ressemblance(PINCES[0], tourner(PINCES[0], 0.3, 3).slice(1))).toBeGreaterThan(0.9);
    expect(ca.ressemblance(PINCES[0], tourner(PINCES[1], 0.3, 3))).toBeLessThan(0.8);
    expect(ca.controlerCase(PINCES[0].slice(0, 3), 0, PINCES)).toBe('doute');
    expect(ca.controlerCase([[1, 1]], 0, PINCES)).toBe('doute');
    expect(ca.controlerCase(PINCES[0], 0, [undefined, PINCES[1]])).toBe('doute'); // pince pas apprise
    expect(ca.controlerModele([PINCES[0], PINCES[0], PINCES[1], [[1, 1]]], balises)).toEqual({ illisibles: ['34'], semblables: [['31', '32']] });
  });
  it('attend deux lectures identiques, ou la majorité après plusieurs essais', () => {
    expect(ca.reunirLectures([['juste', 'vide']])).toBe(null);
    expect(ca.reunirLectures([['juste', 'vide'], ['juste', 'vide']])).toEqual(['juste', 'vide']);
    expect(ca.reunirLectures([['juste', 'doute'], ['juste', 'doute']])).toBe(null);
    const l = [['juste', 'doute', 'juste'], ['juste', 'doute', 'faux'], ['juste', 'doute', 'juste'], ['doute', 'doute', 'faux'], ['juste', 'doute', 'juste']];
    expect(ca.reunirLectures(l, 5)).toEqual(['juste', 'doute', 'doute']);
  });
});

describe('fiche d’équipe : report sur la course', () => {
  const course = (format = 'score') => co.creerCourse({ parcours: { nom: 'Parc', balises: ca.apprendreMotifs(balises, PINCES) }, format, limite: 20, penalite: 1, equipes: [['a'], ['b']] }, 0);
  it('garde les motifs dans la course, enregistre le retour et sépare les cases à vérifier', () => {
    let c = co.partir(course(), 'eq_1', 0);
    expect(c.balises[0]).toMatchObject({ motif: PINCES[0], signe: signes[0] });
    const r = ca.appliquerCarton(c, 1, ['juste', 'faux', 'doute', 'vide'], 10 * MIN);
    expect(r).toMatchObject({ statut: 'lu', justes: 1, fausses: 1, aVerifier: ['33'] });
    c = r.course;
    expect(co.etatEquipe(c, c.equipes[0], 0)).toMatchObject({ etat: 'rentree', temps: 10 * MIN, justes: 1, aVerifier: 1 });
    c = co.noterPoincon(c, 'eq_1', '33', 'juste');
    expect(co.etatEquipe(c, c.equipes[0], 0)).toMatchObject({ justes: 2, aVerifier: 0 });
    // Relu par erreur : la correction faite à la main est gardée, sauf demande explicite.
    expect(ca.appliquerCarton(c, 1, ['vide', 'vide', 'vide', 'vide'], 11 * MIN)).toEqual({ course: c, statut: 'deja' });
    expect(ca.appliquerCarton(c, 1, ['juste', 'vide', 'vide', 'vide'], 11 * MIN, { forcer: true })).toMatchObject({ statut: 'lu', justes: 1, fausses: 0 });
    expect(co.annulerDernier(c, 'eq_1').equipes[0]).toMatchObject({ carton: false, aVerifier: [] });
  });
  it('indique quand c’est le poinçon qui manque', () => {
    const r = ca.appliquerCarton(co.partir(course(), 'eq_1', 0), 1, ['juste', 'poincon', 'doute', 'vide'], MIN);
    expect(r).toMatchObject({ justes: 1, aVerifier: ['32', '33'], sansPoincon: ['32'] });
    expect(ca.texteAVerifier(r.course.equipes[0])).toBe('32 (poinçon), 33');
    expect(ca.texteAVerifier(co.noterPoincon(r.course, 'eq_1', '32', 'juste').equipes[0])).toBe('33');
    expect(ca.reunirLectures([['juste', 'poincon'], ['juste', 'poincon']])).toBe(null); // on laisse une chance de mieux lire
  });
  it('signale une équipe rentrée dont les cases n’ont pas été lues', () => {
    let c = ca.retourParCarton(co.partir(course(), 'eq_1', 0), 'eq_1', 5 * MIN);
    expect(co.etatEquipe(c, c.equipes[0], 0)).toMatchObject({ etat: 'rentree', temps: 5 * MIN, aLire: true });
    expect(ca.retourParCarton(c, 'eq_1', 9 * MIN)).toBe(c); // déjà rentrée : rien ne change
    expect(ca.retourParCarton(c, 'eq_2', 9 * MIN)).toBe(c); // pas partie
    expect(co.noterPoincon(c, 'eq_1', '31', 'juste').equipes[0].aLire).toBe(false);
    c = ca.appliquerCarton(c, 1, ['vide', 'vide', 'vide', 'vide'], 9 * MIN).course;
    expect(c.equipes[0]).toMatchObject({ aLire: false, carton: true });
    expect(c.equipes[0].sorties[0].retour).toBe(5 * MIN);
  });
  it('garde l’heure d’un retour déjà touché, refuse une équipe pas partie ou inconnue', () => {
    const c = co.rentrer(co.partir(course(), 'eq_1', 0), 'eq_1', 5 * MIN);
    expect(ca.appliquerCarton(c, 1, ['juste', 'vide', 'vide', 'vide'], 9 * MIN).course.equipes[0].sorties[0].retour).toBe(5 * MIN);
    expect(ca.appliquerCarton(c, 2, [], 0).statut).toBe('pasPartie');
    expect(ca.appliquerCarton(c, 9, [], 0).statut).toBe('inconnue');
  });
  it('en étoile, le même carton sert à chaque sortie', () => {
    let c = co.partir(course('etoile'), 'eq_1', 0, '31');
    c = ca.appliquerCarton(c, 1, ['juste', 'vide', 'vide', 'vide'], MIN).course;
    c = co.partir(c, 'eq_1', 2 * MIN, '32');
    const r = ca.appliquerCarton(c, 1, ['doute', 'faux', 'vide', 'vide'], 3 * MIN);
    expect(r).toMatchObject({ statut: 'lu', justes: 1, fausses: 1, aVerifier: [] });
  });
});
