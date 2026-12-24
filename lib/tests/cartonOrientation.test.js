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
 * `coches` : signe marqué pour chaque balise (0 = rien), avec des croix, ou des carrés noircis si `plein` ; `crayon` : gris du trait.
 */
function photo(equipe, cases, { l = 1600, h = 1180, coins = [[160, 110], [1450, 180], [1410, 1060], [120, 1000]], rotation = 0.2, clair = false, rayon = 0.5, graine = 1, trou = 30, coches = [], crayon = 110, plein = false } = {}) {
  const alea = generateur(graine);
  const { modules } = QRCode.create(ca.texteCarton(balises, equipe), { version: ca.QR.version, errorCorrectionLevel: 'M' });
  const versMm = ca.homographie(coins, [[0, 0], [ca.LARGEUR, 0], [ca.LARGEUR, ca.HAUTEUR], [0, ca.HAUTEUR]]);
  const points = cases.flatMap((k, i) => {
    if (k === null) return [];
    const c = ca.casesCarton(balises.length)[i];
    const a = rotation * (alea() - 0.5) * 2;
    return PINCES[k].map(([x, y]) => [c.x + 10 + x * Math.cos(a) - y * Math.sin(a), c.y + 10.4 + x * Math.sin(a) + y * Math.cos(a)]);
  });
  const positions = ca.casesCarton(balises.length);
  const encre = (x, y) => {
    if (x < 0 || y < 0 || x > ca.LARGEUR || y > ca.HAUTEUR) return clair ? 250 : 40;
    if (points.some(([a, b]) => Math.hypot(a - x, b - y) < rayon)) return clair ? 255 * 1.5 : trou;
    if (ca.REPERES.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) < ca.REPERE / 2)) return 15;
    for (let i = 0; i < coches.length; i++) {
      const X = x - positions[i].mx, Y = y - positions[i].my;
      const a = Math.floor(X / ca.PAS_CARRE), b = Math.floor(Y / ca.PAS_CARRE);
      if (a < 0 || b < 0 || a > 2 || b > 2) continue;
      const u = X - a * ca.PAS_CARRE, v = Y - b * ca.PAS_CARRE;
      if (u > ca.CARRE || v > ca.CARRE) continue;
      const croix = Math.abs(u - v) < 0.3 || Math.abs(u + v - ca.CARRE) < 0.3;
      if ((coches[i] >> (3 * b + a)) & 1 && (plein || croix)) return crayon;
      if (Math.min(u, v, ca.CARRE - u, ca.CARRE - v) < 0.12) return 170; // carré imprimé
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
  it('place cases, motifs, QR code et repères sans qu’ils se touchent, dans la fiche', () => {
    for (const nb of [1, 7, 10, 16]) {
      const cases = ca.casesCarton(nb);
      expect(cases).toHaveLength(nb);
      const zones = [
        ...cases.map((c) => [c.x, c.y, ca.CASE]), ...cases.map((c) => [c.mx, c.my, ca.COTE_MOTIF]),
        ...ca.REPERES.map(([x, y]) => [x - ca.REPERE / 2, y - ca.REPERE / 2, ca.REPERE]), [ca.QR.x, ca.QR.y, ca.QR.cote],
      ];
      zones.forEach(([x, y, c], i) => {
        expect(x >= 5 && y >= 5 && x + c <= ca.LARGEUR - 5 && y + c <= ca.HAUTEUR - 5).toBe(true);
        zones.slice(i + 1).forEach(([X, Y, C]) => expect(x + c + 1.4 < X || X + C + 1.4 < x || y + c + 1.4 < Y || Y + C + 1.4 < y).toBe(true));
      });
    }
    expect(ca.problemeCarton(co.creerBalises(16))).toBe(null);
    expect(ca.problemeCarton(co.creerBalises(17))).toMatch(/16 balises/);
  });
  it('met les cases à poinçonner au bord, à égale distance sur tout le tour', () => {
    const cases = ca.casesCarton(16);
    for (const c of cases) expect(Math.min(c.x, c.y, ca.LARGEUR - ca.CASE - c.x, ca.HAUTEUR - ca.CASE - c.y)).toBe(5.5);
    const memeCote = cases.map((c, i) => [c, cases[(i + 1) % 16]]).filter(([a, b]) => a.x === b.x || a.y === b.y);
    expect(memeCote).toHaveLength(12);
    for (const [a, b] of memeCote) expect([29, 30]).toContain(Math.abs(a.x - b.x) + Math.abs(a.y - b.y));
  });
  it('identifie le parcours et l’équipe, sans aucun nom', () => {
    const t = ca.texteCarton(balises, 12);
    expect(ca.lireTexteCarton(t)).toEqual({ empreinte: ca.empreinteBalises(balises), equipe: 12, nb: 4 });
    expect(ca.empreinteBalises(co.creerBalises(5))).not.toBe(ca.empreinteBalises(balises));
    for (const autre of ['', 'https://exemple.fr', 'EVCO4:AB:1:0', 'EVCO4:AB:1:17', 'EVQ1:x']) expect(ca.lireTexteCarton(autre)).toBe(null);
  });
  it('crée les PDF : deux fiches par page, deux affiches par page, le carton modèle seul', async () => {
    const parcours = { nom: 'Forêt', balises };
    expect((await creerPdfFiches(parcours, 13)).getNumberOfPages()).toBe(7);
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

describe('fiche d’équipe : lecture des croix', { timeout: 90000 }, () => {
  const etats = (r) => r.marques.map((m, i) => ca.controlerSigne(m, i, signes));
  const sansPince = [null, null, null, null];
  it('reconnaît juste, faux, vide et oubli, sans fond noir ni pince apprise', () => {
    const oubli = signes[3] & (signes[3] - 1); // une croix en moins
    for (const [coches, attendu, options] of [
      [signes, ['juste', 'juste', 'juste', 'juste'], {}],
      [[signes[0], signes[2], 0, oubli], ['juste', 'faux', 'vide', 'doute'], { graine: 5, crayon: 165 }], // crayon clair
      [[0, signes[1], signes[2], signes[0]], ['vide', 'juste', 'juste', 'faux'], { graine: 6, coins: [[1430, 1060], [150, 1000], [180, 100], [1470, 140]] }], // à l'envers
      [signes, ['juste', 'juste', 'juste', 'juste'], { graine: 7, plein: true }], // carrés noircis
      [[0, 0, 0, 0], ['vide', 'vide', 'vide', 'vide'], { graine: 8 }],
    ]) {
      const r = lire(photo(5, sansPince, { coches, ...options }), false);
      expect(r).toMatchObject({ equipe: 5, trous: null });
      expect(etats(r)).toEqual(attendu);
    }
  });
  it('doute quand une croix est partielle, trop claire ou le motif inconnu', () => {
    const m = (signe, part, trace = 0.5) => ({ parts: ca.carresNoirs(signe).map((x) => (x ? part : 0)), trace });
    expect(ca.controlerSigne(m(signes[0], 0.35), 0, signes)).toBe('juste');
    expect(ca.controlerSigne(m(signes[1], 0.35), 0, signes)).toBe('faux');
    expect(ca.controlerSigne(m(signes[0], 0.12), 0, signes)).toBe('doute');
    expect(ca.controlerSigne(m(0, 0, 0.02), 0, signes)).toBe('vide');
    expect(ca.controlerSigne(m(0, 0, 0.12), 0, signes)).toBe('doute'); // trait à peine visible : jamais « non trouvée » en silence
    const partielle = m(signes[0], 0.35); partielle.parts[partielle.parts.indexOf(0)] = 0.12;
    expect(ca.controlerSigne(partielle, 0, signes)).toBe('doute');
    expect(ca.controlerSigne(m(ca.SIGNES.find((x) => !signes.includes(x)), 0.35), 0, signes)).toBe('doute');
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

describe('fiche d’équipe : lecture des trous de pince', { timeout: 90000 }, () => {
  it('apprend les pinces sur le modèle puis reconnaît juste, faux et vide', () => {
    const modele = lire(photo(0, [0, 1, 2, 3], { rotation: 0.05 }));
    expect(modele).toMatchObject({ equipe: 0, nb: 4 });
    expect(modele.trous.map((t) => t.length)).toEqual(PINCES.map((p) => p.length));
    expect(ca.controlerModele(modele.trous, balises)).toEqual({ illisibles: [], semblables: [] });
    const motifs = ca.apprendreMotifs(balises, modele.trous).map((b) => b.motif);
    for (const [cases, attendu, options] of [
      [[0, 1, 2, 3], ['juste', 'juste', 'juste', 'juste'], { graine: 2, rotation: 0.4 }],
      [[0, 3, null, 1], ['juste', 'faux', 'vide', 'faux'], { graine: 3, coins: [[1430, 1060], [150, 1000], [180, 100], [1470, 140]] }], // carton à l'envers
      [[2, 1, null, 3], ['faux', 'juste', 'vide', 'juste'], { graine: 4, clair: true }], // lumière derrière le carton
    ]) {
      const r = lire(photo(7, cases, options));
      expect(r.equipe).toBe(7);
      expect(r.trous.map((t, i) => ca.controlerCase(t, i, motifs))).toEqual(attendu);
    }
  });
  it('refuse une image mal cadrée ou trop lointaine plutôt que de deviner', () => {
    const coupe = photo(3, [0, 1, 2, 3], { coins: [[160, 110], [1750, 180], [1740, 1300], [120, 1150]] });
    expect(lire(coupe)).toMatchObject({ equipe: 3, probleme: 'cadrage' });
    const loin = photo(3, [0, 1, 2, 3], { coins: [[300, 200], [1200, 212], [1195, 845], [295, 836]], coches: signes });
    expect(lire(loin)).toMatchObject({ equipe: 3, probleme: 'loin' }); // trop loin pour des trous de pince…
    expect(lire(loin, false).marques.map((m, i) => ca.controlerSigne(m, i, signes))).toEqual(['juste', 'juste', 'juste', 'juste']); // … mais pas pour les croix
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
