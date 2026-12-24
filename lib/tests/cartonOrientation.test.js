import { describe, it, expect, beforeAll } from 'vitest';
import QRCode from 'qrcode';
import * as ca from '../cartonOrientation.js';
import { creerPdfCartons } from '../cartonPdf.js';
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
const balises = co.creerBalises(4);

/** Photo simulée d'un carton : perspective, ombre et bruit. `cases` : indice de la pince utilisée dans chaque case, ou null. */
function photo(equipe, cases, { l = 1300, h = 960, coins = [[150, 110], [1160, 170], [1120, 850], [110, 800]], rotation = 0.2, clair = false, rayon = 0.5, graine = 1, trou = 30 } = {}) {
  const alea = generateur(graine);
  const { modules } = QRCode.create(ca.texteCarton(balises, equipe), { version: ca.QR.version, errorCorrectionLevel: 'M' });
  const versMm = ca.homographie(coins, [[0, 0], [ca.LARGEUR, 0], [ca.LARGEUR, ca.HAUTEUR], [0, ca.HAUTEUR]]);
  const points = cases.flatMap((k, i) => {
    if (k === null) return [];
    const c = ca.casesCarton(balises.length)[i];
    const a = rotation * (alea() - 0.5) * 2;
    return PINCES[k].map(([x, y]) => [c.x + 7.7 + x * Math.cos(a) - y * Math.sin(a), c.y + 7.9 + x * Math.sin(a) + y * Math.cos(a)]);
  });
  const encre = (x, y) => {
    if (x < 0 || y < 0 || x > ca.LARGEUR || y > ca.HAUTEUR) return clair ? 250 : 40;
    if (points.some(([a, b]) => Math.hypot(a - x, b - y) < rayon)) return clair ? 255 * 1.5 : trou;
    if (ca.REPERES.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) < ca.REPERE / 2)) return 15;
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
const lire = (image) => {
  const c = ca.chercherCarton(lecteur, ...image);
  return c && { ...c, ...ca.lireTrous(...image, c.points, c.nb) };
};

describe('carton à poinçonner : QR code et disposition', () => {
  it('garde toutes les cases, le QR code et les repères séparés, dans le carton', () => {
    for (const nb of [1, 8, 16, 24]) {
      const cases = ca.casesCarton(nb);
      expect(cases).toHaveLength(nb);
      for (const c of cases) {
        expect(c.x >= 5 && c.y >= 5 && c.x + ca.CASE <= ca.LARGEUR - 5 && c.y + ca.CASE <= ca.HAUTEUR - 5).toBe(true);
        expect(c.y + ca.CASE < ca.QR.y - 2 || c.y > ca.QR.y + ca.QR.cote + 2).toBe(true);
        for (const [x] of ca.REPERES) expect(c.x > x + 4 || c.x + ca.CASE < x - 4).toBe(true);
      }
    }
    expect(ca.problemeCarton(co.creerBalises(24))).toBe(null);
    expect(ca.problemeCarton(co.creerBalises(25))).toMatch(/24 balises/);
  });
  it('identifie le parcours et l’équipe, sans aucun nom', () => {
    const t = ca.texteCarton(balises, 12);
    expect(ca.lireTexteCarton(t)).toEqual({ empreinte: ca.empreinteBalises(balises), equipe: 12, nb: 4 });
    expect(ca.empreinteBalises(co.creerBalises(5))).not.toBe(ca.empreinteBalises(balises));
    for (const autre of ['', 'https://exemple.fr', 'EVCO2:AB:1:0', 'EVCO2:AB:1:25', 'EVQ1:x']) expect(ca.lireTexteCarton(autre)).toBe(null);
  });
  it('crée un PDF avec le carton modèle et un carton par équipe, quatre par page', async () => {
    expect((await creerPdfCartons({ nom: 'Forêt', balises }, 12)).getNumberOfPages()).toBe(4);
  });
});

describe('carton à poinçonner : lecture des trous', { timeout: 60000 }, () => {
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
    const loin = photo(3, [0, 1, 2, 3], { coins: [[300, 300], [960, 310], [955, 770], [295, 765]] });
    expect(lire(loin)).toMatchObject({ equipe: 3, probleme: 'loin' });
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

describe('carton à poinçonner : report sur la course', () => {
  const course = (format = 'score') => co.creerCourse({ parcours: { nom: 'Parc', balises: ca.apprendreMotifs(balises, PINCES) }, format, limite: 20, penalite: 1, equipes: [['a'], ['b']] }, 0);
  it('garde les motifs dans la course, enregistre le retour et sépare les cases à vérifier', () => {
    let c = co.partir(course(), 'eq_1', 0);
    expect(c.balises[0].motif).toEqual(PINCES[0]);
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
