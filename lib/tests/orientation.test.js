import { describe, it, expect, afterAll } from 'vitest';
import * as co from '../orientation.js';
import * as d from '../accesDonnees.js';
import { dupliquerActivite } from '../serviceReferentiel.js';
import { referentielOrientation } from '../donneesFictives.js';
import { criteresDeCopie, pointsMaxCritere } from '../bareme.js';

const MIN = 60000;
const parcours = { nom: 'Parc', balises: [{ numero: '31', code: 'KX', points: 1 }, { numero: '32', code: 'BT', points: 2 }, { numero: '33', code: 'ZA', points: '3' }] };
const course = (options = {}) => co.creerCourse({ parcours, format: 'score', limite: 20, penalite: 1, equipes: [['a', 'b'], ['c', 'd'], ['e']], ...options }, 1000);
const eq = (c, i) => c.equipes[i];

describe('course d’orientation : préparation', () => {
  it('crée des balises à la suite et signale un parcours inutilisable', () => {
    expect(co.creerBalises(3).map((b) => b.numero)).toEqual(['31', '32', '33']);
    expect(co.creerBalises('', '')).toHaveLength(1);
    expect(co.problemeParcours([])).toMatch(/au moins une/);
    expect(co.problemeParcours([{ numero: '31', points: 1 }, { numero: ' 31', points: 1 }])).toMatch(/double/);
    expect(co.problemeParcours([{ numero: '', points: 1 }])).toMatch(/numéro/);
    expect(co.problemeParcours([{ numero: '31', points: '' }])).toMatch(/points/);
    expect(co.problemeParcours(parcours.balises)).toBe(null);
  });
  it('ne laisse pas un élève seul quand on demande des équipes', () => {
    expect(co.nombreEquipes(25, 2)).toBe(12);
    expect(co.nombreEquipes(24, 2)).toBe(12);
    expect(co.nombreEquipes(25, 3)).toBe(9);
    expect(co.nombreEquipes(5, 3)).toBe(2);
    expect(co.nombreEquipes(25, 1)).toBe(25);
    expect(co.nombreEquipes(1, 2)).toBe(1);
    expect(co.nombreEquipes(0, 2)).toBe(0);
  });
  it('fige les balises : changer le parcours ensuite ne change pas la course', () => {
    const p = structuredClone(parcours);
    const c = co.creerCourse({ parcours: p, format: 'score', limite: 20, penalite: 1, equipes: [['a']] }, 1000);
    p.balises[0].points = 50;
    expect(c.balises.map((b) => b.points)).toEqual([1, 2, 3]);
  });
});

describe('course d’orientation : départs, retours, points', () => {
  it('suit qui est dehors, prévient du retard, retire les points par minute commencée', () => {
    let c = co.departGroupe(course(), 0);
    expect(co.bilanCourse(c, 5 * MIN)).toEqual({ attente: 0, dehors: 3, rentrees: 0, retards: [] });
    c = co.rentrer(c, 'eq_1', 20 * MIN);
    c = co.rentrer(c, 'eq_2', 21 * MIN + 1000);
    expect(co.bilanCourse(c, 22 * MIN)).toEqual({ attente: 0, dehors: 1, rentrees: 2, retards: [3] });
    for (const [e, n] of [['eq_1', '31'], ['eq_1', '32'], ['eq_2', '32'], ['eq_2', '33']]) c = co.noterPoincon(c, e, n, 'juste');
    c = co.noterPoincon(c, 'eq_1', '33', 'faux');
    expect(co.etatEquipe(c, eq(c, 0), 0)).toMatchObject({ justes: 2, fausses: 1, points: 3, penalite: 0, score: 3, temps: 20 * MIN });
    expect(co.etatEquipe(c, eq(c, 1), 0)).toMatchObject({ points: 5, penalite: 2, score: 3 });
    expect(co.classerCourse(c, 22 * MIN).map((l) => [l.equipe.numero, l.place])).toEqual([[1, 1], [2, 2], [3, null]]);
  });
  it('le score ne descend pas sous zéro et la pénalité ne vaut que pour la course au score', () => {
    let c = co.rentrer(co.partir(course(), 'eq_1', 0), 'eq_1', 60 * MIN);
    expect(co.etatEquipe(c, eq(c, 0), 0)).toMatchObject({ penalite: 40, score: 0 });
    c = co.rentrer(co.partir(course({ format: 'parcours' }), 'eq_1', 0), 'eq_1', 60 * MIN);
    expect(co.etatEquipe(c, eq(c, 0), 0).penalite).toBe(0);
  });
  it('ignore un deuxième toucher sur départ ou retour, et annule le dernier toucher', () => {
    let c = co.partir(course(), 'eq_1', 1000);
    expect(co.partir(c, 'eq_1', 5000)).toEqual(c);
    c = co.rentrer(c, 'eq_1', 9000);
    expect(co.rentrer(c, 'eq_1', 20000)).toEqual(c);
    expect(co.partir(c, 'eq_1', 20000)).toEqual(c);
    c = co.annulerDernier(c, 'eq_1');
    expect(co.etatEquipe(c, eq(c, 0), 31000)).toMatchObject({ etat: 'dehors', ecoule: 30000 });
    c = co.annulerDernier(c, 'eq_1');
    expect(co.etatEquipe(c, eq(c, 0), 0).etat).toBe('attente');
    expect(co.annulerDernier(c, 'eq_1')).toEqual(c);
  });
  it('donne la même place à score et temps égaux', () => {
    let c = co.departGroupe(course({ format: 'parcours' }), 0);
    for (const e of ['eq_1', 'eq_2', 'eq_3']) c = co.noterPoincon(co.rentrer(c, e, e === 'eq_1' ? 90000 : 60000), e, '31', 'juste');
    expect(co.classerCourse(c, 0).map((l) => [l.equipe.numero, l.place])).toEqual([[2, 1], [3, 1], [1, 3]]);
  });
  it('fait tourner les états d’une balise', () => {
    expect([undefined, 'juste', 'faux'].map(co.poinconSuivant)).toEqual(['juste', 'faux', null]);
  });
});

describe('course d’orientation : étoile', () => {
  it('répartit les équipes, additionne les sorties et repropose une balise fausse', () => {
    let c = co.departGroupe(course({ format: 'etoile' }), 0);
    expect(c.equipes.map((e) => e.sorties[0].balise)).toEqual(['31', '32', '33']);
    c = co.noterPoincon(co.rentrer(c, 'eq_1', 3 * MIN), 'eq_1', '31', 'juste');
    c = co.rentrer(co.partir(c, 'eq_1', 10 * MIN, '32'), 'eq_1', 14 * MIN);
    c = co.noterPoincon(c, 'eq_1', '32', 'faux');
    expect(co.etatEquipe(c, eq(c, 0), 0)).toMatchObject({ temps: 7 * MIN, sorties: 2, justes: 1, fausses: 1, etat: 'rentree' });
    c = co.rentrer(co.rentrer(c, 'eq_2', 15 * MIN), 'eq_3', 15 * MIN);
    expect(co.prochaineBalise(c, eq(c, 0))).toBe('32');
    for (const n of ['32', '33']) c = co.noterPoincon(c, 'eq_1', n, 'juste');
    expect(co.prochaineBalise(c, eq(c, 0))).toBe(null);
  });
  it('annuler un retour retire aussi le contrôle de cette balise', () => {
    let c = co.noterPoincon(co.rentrer(co.partir(course({ format: 'etoile' }), 'eq_1', 0, '31'), 'eq_1', 1000), 'eq_1', '31', 'juste');
    c = co.annulerDernier(c, 'eq_1');
    expect(eq(c, 0)).toMatchObject({ poincons: {}, sorties: [{ depart: 0, retour: null, balise: '31' }] });
  });
});

describe('course d’orientation : activité modèle et report dans une évaluation', () => {
  const r = referentielOrientation('u1', '2026-12-24T08:00:00Z', 'c1');
  const copie = r.Evaluation[0].copieCriteres;
  const evaluation = { classeId: 'c1', copieCriteres: copie };
  const eleves = ['a', 'b', 'c', 'e'].map((id) => ({ id, classeId: 'c1' })).concat({ id: 'd', classeId: 'c2' });
  const critere = (id) => criteresDeCopie(copie).find((k) => k.id === id);

  it('est notée sur 20 : technique 6, stratégie 6, efficience 5, sécurité 3', () => {
    expect(copie.activite.outil).toBe('orientation');
    expect(copie.competences.map((c) => [c.id, c.poids])).toEqual([['cp_co_technique', 6], ['cp_co_strategie', 6], ['cp_co_efficience', 5], ['cp_co_citoyen', 3]]);
    expect(['cr_co_technique', 'cr_co_strategie', 'cr_co_citoyen'].map((id) => pointsMaxCritere(critere(id)))).toEqual([6, 6, 3]);
    expect(copie.competences[2].efficience).toMatchObject({ balises: 'cr_co_validees', temps: 'cr_co_temps', limite: 30, reference: 'classe' });
    expect(critere('cr_co_technique').bareme.maitrises).toHaveLength(4);
  });
  it('propose le bon résultat pour chaque critère', () => {
    const c = course();
    expect(co.criteresReportables(copie).map((k) => [k.id, co.mesureSuggeree(k, c)])).toEqual([['cr_co_validees', 'justes'], ['cr_co_temps', 'temps']]);
    expect(co.mesureSuggeree({ libelle: 'Retard au retour', unite: 'min', typeSaisie: 'nombre' }, c)).toBe('retard');
    expect(co.mesureSuggeree({ libelle: 'Retard au retour', unite: 'min', typeSaisie: 'nombre' }, course({ limite: 0 }))).toBe('');
    expect(co.mesureSuggeree({ libelle: 'Balises justes', unite: '%', typeSaisie: 'nombre' }, c)).toBe('reussite');
    expect(co.mesureSuggeree({ libelle: 'Vitesse', unite: 'km/h', typeSaisie: 'nombre' }, c)).toBe('');
  });
  it('donne à chaque élève le résultat de son équipe, sans les équipes encore dehors', () => {
    let c = co.departGroupe(course(), 0);
    c = co.noterPoincon(co.rentrer(co.rentrer(c, 'eq_1', 10 * MIN), 'eq_2', 23 * MIN + 1), 'eq_1', '32', 'juste');
    const p = co.planReportOrientation(c, { evaluation, choix: { cr_co_validees: 'justes', cr_co_temps: 'temps' } }, eleves, [{ eleveId: 'a', critereId: 'cr_co_validees', valeur: 1 }, { eleveId: 'b', critereId: 'cr_co_validees', valeur: 2 }]);
    expect(p.aReporter.map((l) => [l.eleveId, l.critereId, l.valeur, l.actuelle])).toEqual([
      ['a', 'cr_co_temps', 600, null], ['b', 'cr_co_validees', 1, 2], ['b', 'cr_co_temps', 600, null], ['c', 'cr_co_validees', 0, null], ['c', 'cr_co_temps', 1380, null],
    ]);
    expect(p).toMatchObject({ dejaAJour: 1, autreClasse: 1, nonRentrees: [3] });
    expect(co.planReportOrientation(c, { evaluation, choix: { cr_co_validees: '' } }, eleves).aReporter).toEqual([]);
  });
  it('en étoile, garde le plus grand retard des sorties', () => {
    let c = course({ format: 'etoile', limite: 5 });
    for (const [n, dep, ret] of [['31', 0, 8], ['32', 10, 12]]) c = co.rentrer(co.partir(c, 'eq_1', dep * MIN, n), 'eq_1', ret * MIN);
    expect(co.etatEquipe(c, eq(c, 0), 0)).toMatchObject({ minutesRetard: 3, penalite: 0 });
  });
  it('fait partie de la démonstration et garde son outil quand on la duplique', async () => {
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr');
    expect(await d.lire('Activite', 'act_co')).toMatchObject({ outil: 'orientation', estModele: true });
    const copieActivite = await dupliquerActivite('act_co');
    expect(copieActivite.outil).toBe('orientation');
  });
});

describe('état des outils gardé sur l’appareil', () => {
  afterAll(() => { d.effacerDonneesEtablissement(); d.choisirMode('demo'); });
  it('est propre à chaque compte et à chaque mode, et effacé avec les données de l’établissement', async () => {
    d.choisirMode('demo'); d.connexion('prof@demo.fr');
    d.garderOutil('orientation', { x: 1 });
    expect(d.lireOutil('orientation')).toEqual({ x: 1 });
    d.connexion('collegue@demo.fr');
    expect(d.lireOutil('orientation')).toBe(null);
    d.choisirMode('etablissement');
    expect(d.lireOutil('orientation')).toBe(null);
    expect(() => d.garderOutil('orientation', {})).toThrow(/Connexion/);
    await d.creerCompteEtablissement({ nom: 'T', email: 't@college.fr', code: 'sauts-42' });
    d.garderOutil('orientation', { x: 2 });
    d.effacerDonneesEtablissement();
    await d.creerCompteEtablissement({ nom: 'T', email: 't@college.fr', code: 'sauts-42' });
    expect(d.lireOutil('orientation')).toBe(null);
    d.choisirMode('demo'); d.connexion('prof@demo.fr');
    expect(d.lireOutil('orientation')).toEqual({ x: 1 });
  });
});
