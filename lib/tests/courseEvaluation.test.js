import { describe, it, expect, afterAll } from 'vitest';
import * as ce from '../courseEvaluation.js';
import * as co from '../orientation.js';
import * as d from '../accesDonnees.js';
import { appliquerCarton, attribuerSignes, retourParCarton, texteCarton } from '../cartonOrientation.js';
import { creerPdfFiches } from '../cartonPdf.js';
import { creerEvaluation, dupliquerEvaluation, supprimerEvaluation } from '../serviceReferentiel.js';
import { garderParcours } from '../serviceResultats.js';

const MIN = 60000;
const eleves = [{ id: 'z', nom: 'Zed', prenom: 'A' }, { id: 'b', nom: 'Bo', prenom: 'B' }, { id: 'e', nom: 'Élan', prenom: 'C' }];
const evaluation = { id: 'ev', epreuve: { parcours: { nom: 'Parc', balises: attribuerSignes(co.creerBalises(4)) } } };
const course = (presents = ['b', 'e', 'z']) => ce.creerCourseEleves({ evaluation, equipes: [['b'], ['e'], ['z']], presents, limite: 30 }, 1000);

describe('course au score dans une évaluation', () => {
  it('propose seize balises et garde les motifs quand leur nombre change', () => {
    expect(ce.parcoursEpreuve({ id: 'x' }).balises).toHaveLength(16);
    const { balises } = evaluation.epreuve.parcours;
    expect(ce.changerNombre(balises, 2)).toEqual(balises.slice(0, 2));
    expect(ce.changerNombre(balises, 6).map((b) => b.numero)).toEqual(['31', '32', '33', '34', '35', '36']);
    expect(ce.changerNombre(balises, 6).slice(0, 4)).toEqual(balises);
    expect(ce.changerNombre(balises, 40)).toHaveLength(16);
  });
  it('numérote les équipes par ordre alphabétique, puis ne change plus un numéro donné', () => {
    const q = ce.completerEquipes([], eleves);
    expect(q).toEqual([['b'], ['e'], ['z']]);
    expect(ce.completerEquipes(q, [...eleves, { id: 'a', nom: 'Aa', prenom: 'A' }])).toEqual([['b'], ['e'], ['z'], ['a']]);
    expect(ce.completerEquipes(q, [eleves[0], eleves[1], { id: 'n', nom: 'Neuf', prenom: 'N' }])).toEqual([['b'], ['n'], ['z']]);
  });
  it('forme des duos, un seul élève en solo si l’effectif est impair, et change un élève d’équipe', () => {
    const classe = Array.from({ length: 25 }, (_, i) => ({ id: `e${i}`, nom: `N${i}`, prenom: 'P', sexe: i % 2 ? 'F' : 'M' }));
    const duos = ce.equipesDuo(classe);
    expect(duos.map((q) => q.length)).toEqual([...Array(12).fill(2), 1]);
    expect(new Set(duos.flat()).size).toBe(25);
    expect(ce.equipesDuo([])).toEqual([]);
    const q = ce.changerEquipe([['b'], ['e'], ['z']], 'z', 1);
    expect(q).toEqual([['b', 'z'], ['e']]);
    expect(ce.changerEquipe(q, 'e', 1)).toBe(q); // deux élèves au plus
    expect(ce.changerEquipe(q, 'z', 5)).toEqual([['b'], ['e'], [], [], ['z']]);
  });
  it('écrit le prénom et l’initiale du nom, avec une lettre de plus pour les homonymes', () => {
    expect(ce.nomsFiches([{ id: 1, nom: 'Bellec', prenom: 'Zoé' }, { id: 2, nom: 'BONNET', prenom: 'Zoé' }, { id: 3, nom: 'élan', prenom: 'Marie-Lou' }])).toEqual({ 1: 'Zoé BE.', 2: 'Zoé BO.', 3: 'Marie-Lou É.' });
  });
  it('garde le numéro de fiche quand un élève est absent ; en duo, l’autre court seul', () => {
    expect(course(['b', 'z']).equipes.map((e) => [e.numero, e.eleveIds])).toEqual([[1, ['b']], [3, ['z']]]);
    const duo = ce.creerCourseEleves({ evaluation, equipes: [['b', 'e'], ['z']], presents: ['e'], limite: 30 }, 1000);
    expect(duo.equipes.map((e) => [e.numero, e.eleveIds])).toEqual([[1, ['e']]]);
  });
  it('accepte un retardataire : dans son équipe si elle attend, sinon avec un numéro libre', () => {
    const equipes = [['b', 'e'], ['z']];
    const c = ce.creerCourseEleves({ evaluation, equipes, presents: ['b', 'z'], limite: 30 }, 1000);
    const r = ce.ajouterEleve(c, equipes, 'e');
    expect(r.course.equipes.map((e) => e.eleveIds)).toEqual([['b', 'e'], ['z']]);
    expect(ce.ajouterEleve(r.course, r.equipes, 'e').course).toBe(r.course);
    const parti = ce.ajouterEleve(co.partir(c, 'eq_1', 0), equipes, 'e');
    expect(parti.course.equipes.map((e) => [e.numero, e.eleveIds])).toEqual([[1, ['b']], [2, ['z']], [3, ['e']]]);
    expect(parti.equipes).toEqual([['b'], ['z'], ['e']]);
  });
  it('en duo, les deux élèves reçoivent le résultat de la fiche', () => {
    let c = co.departGroupe(ce.creerCourseEleves({ evaluation, equipes: [['b', 'e'], ['z']], presents: ['b', 'e', 'z'], limite: 30 }, 0), 0);
    c = appliquerCarton(c, 1, ['juste', 'juste', 'vide', 'vide'], 10 * MIN).course;
    expect(ce.resultatsAEnvoyer(c).map((r) => [r.eleveId, r.balises, r.temps])).toEqual([['b', 2, 600], ['e', 2, 600]]);
  });
  it('envoie le résultat une fois la fiche lue, pas avant, et une seule fois', () => {
    let c = co.departGroupe(course(), 0);
    expect(ce.resultatsAEnvoyer(c)).toEqual([]);
    c = retourParCarton(c, 'eq_2', 25 * MIN);
    expect(ce.resultatsAEnvoyer(c)).toEqual([]); // QR code lu, balises pas encore
    c = appliquerCarton(c, 2, ['juste', 'faux', 'juste', 'vide'], 25 * MIN).course;
    const [r, ...reste] = ce.resultatsAEnvoyer(c);
    expect(r).toMatchObject({ eleveId: 'e', balises: 2, temps: 1500 });
    expect(reste).toEqual([]);
    expect(ce.resultatsAEnvoyer(c, { e: r.signature })).toEqual([]);
    expect(ce.resultatsAEnvoyer(co.noterPoincon(c, 'eq_2', '32', 'juste'), { e: r.signature })[0].balises).toBe(3);
  });
  it('n’invente pas un zéro : il faut toucher une balise ou confirmer « aucune »', () => {
    const c = co.rentrer(co.departGroupe(course(), 0), 'eq_1', 20 * MIN);
    expect(ce.resultatsAEnvoyer(c)).toEqual([]);
    expect(ce.resultatsAEnvoyer(co.noterPoincon(c, 'eq_1', '31', 'faux'))[0]).toMatchObject({ eleveId: 'b', balises: 0 });
    expect(ce.resultatsAEnvoyer(ce.aucuneBalise(c, 'eq_1'))[0]).toMatchObject({ eleveId: 'b', balises: 0, temps: 1200 });
  });
  it('suit le temps limite et les motifs imprimés après la préparation, sauf si les balises ont changé', () => {
    const sans = { ...course(), balises: co.creerBalises(4) };
    const c = ce.suivreEpreuve(sans, evaluation.epreuve.parcours.balises, 20);
    expect(c.limite).toBe(20);
    expect(c.balises.map((b) => b.signe)).toEqual(evaluation.epreuve.parcours.balises.map((b) => b.signe));
    expect(ce.suivreEpreuve(sans, attribuerSignes(co.creerBalises(5)), 20).balises).toEqual(sans.balises);
  });
  it('imprime 32 fiches différentes sur 16 feuilles A4, sans nom dans le QR code', async () => {
    const { balises } = evaluation.epreuve.parcours;
    const doc = await creerPdfFiches(evaluation.epreuve.parcours, ce.NB_FICHES, { 1: 'Zoé BE. et Lucas C.', 2: 'Marie-Antoinette-Alexandra DE LA. et Jean-Sébastien-Emmanuel ROCHEF.' });
    expect(doc.getNumberOfPages()).toBe(16);
    expect(new Set(Array.from({ length: 32 }, (_, i) => texteCarton(balises, i + 1))).size).toBe(32);
    expect(texteCarton(balises, 1)).toMatch(/^EVCO\d:[^:]+:1:4$/);
    expect((await creerPdfFiches(evaluation.epreuve.parcours, [7])).getNumberOfPages()).toBe(1);
  });
  it('garde le parcours avec l’évaluation ; dupliquée, elle garde les affiches mais pas les équipes', async () => {
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr');
    const ev = await creerEvaluation({ activiteId: 'act_co', classeId: 'cl_4b', nom: 'CO', dateDebut: '2026-12-24', dateFin: '2026-12-24', epreuve: { limite: 25 } });
    await garderParcours(ev.id, { parcours: evaluation.epreuve.parcours, equipes: [['b']] });
    expect((await d.lire('Evaluation', ev.id)).epreuve).toMatchObject({ limite: 25, nbBalises: 4, equipes: [['b']] });
    const copie = await dupliquerEvaluation(ev.id, 'cl_3a');
    expect(copie.epreuve.parcours).toEqual(evaluation.epreuve.parcours);
    expect(copie.epreuve.equipes).toBeUndefined();
    d.garderOutil(`orientation:${ev.id}`, { course: {} });
    await supprimerEvaluation(ev.id);
    expect(d.lireOutil(`orientation:${ev.id}`)).toBe(null);
  });
  afterAll(() => d.deconnexion());
});
