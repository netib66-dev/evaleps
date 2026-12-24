import { describe, it, expect, afterAll } from 'vitest';
import * as ce from '../courseEvaluation.js';
import * as co from '../orientation.js';
import * as d from '../accesDonnees.js';
import { appliquerCarton, attribuerSignes, retourParCarton, texteCarton } from '../cartonOrientation.js';
import { creerPdfFichesEleves } from '../cartonPdf.js';
import { creerEvaluation, dupliquerEvaluation, supprimerEvaluation } from '../serviceReferentiel.js';
import { garderParcours } from '../serviceResultats.js';

const MIN = 60000;
const eleves = [{ id: 'z', nom: 'Zed', prenom: 'A' }, { id: 'b', nom: 'Bo', prenom: 'B' }, { id: 'e', nom: 'Élan', prenom: 'C' }];
const evaluation = { id: 'ev', epreuve: { parcours: { nom: 'Parc', balises: attribuerSignes(co.creerBalises(4)) } } };
const course = (presents = ['b', 'e', 'z']) => ce.creerCourseEleves({ evaluation, numeros: ['b', 'e', 'z'], presents, limite: 30 }, 1000);

describe('course au score dans une évaluation', () => {
  it('propose seize balises et garde les motifs quand leur nombre change', () => {
    expect(ce.parcoursEpreuve({ id: 'x' }).balises).toHaveLength(16);
    const { balises } = evaluation.epreuve.parcours;
    expect(ce.changerNombre(balises, 2)).toEqual(balises.slice(0, 2));
    expect(ce.changerNombre(balises, 6).map((b) => b.numero)).toEqual(['31', '32', '33', '34', '35', '36']);
    expect(ce.changerNombre(balises, 6).slice(0, 4)).toEqual(balises);
    expect(ce.changerNombre(balises, 40)).toHaveLength(16);
  });
  it('numérote les élèves par ordre alphabétique, puis ne change plus un numéro donné', () => {
    const n = ce.numeroterEleves([], eleves);
    expect(n).toEqual(['b', 'e', 'z']);
    expect(ce.numeroterEleves(n, [...eleves.slice(0, 2), { id: 'a', nom: 'Aa', prenom: 'A' }])).toEqual(['b', 'e', 'z', 'a']);
  });
  it('écrit le prénom et l’initiale du nom, avec une lettre de plus pour les homonymes', () => {
    expect(ce.nomsFiches([{ id: 1, nom: 'Bellec', prenom: 'Zoé' }, { id: 2, nom: 'BONNET', prenom: 'Zoé' }, { id: 3, nom: 'élan', prenom: 'Marie-Lou' }])).toEqual({ 1: 'Zoé BE.', 2: 'Zoé BO.', 3: 'Marie-Lou É.' });
  });
  it('garde le numéro de fiche quand un élève est absent, et accepte un retardataire', () => {
    const c = course(['b', 'z']);
    expect(c.equipes.map((e) => [e.numero, e.eleveIds])).toEqual([[1, ['b']], [3, ['z']]]);
    const avec = ce.ajouterEleve(c, 2, 'e');
    expect(avec.equipes.map((e) => e.numero)).toEqual([1, 2, 3]);
    expect(ce.ajouterEleve(avec, 2, 'e')).toBe(avec);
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
  it('imprime une fiche par élève, deux par page, sans son nom dans le QR code', async () => {
    const doc = await creerPdfFichesEleves(evaluation.epreuve.parcours, [{ numero: 1, nom: 'Zoé Bellec' }, { numero: 2, nom: '' }, { numero: 3, nom: 'Marie-Antoinette de La Rochefoucauld-Montmorency de Saint-Exupéry' }]);
    expect(doc.getNumberOfPages()).toBe(2);
    expect(texteCarton(evaluation.epreuve.parcours.balises, 1)).toMatch(/^EVCO\d:[^:]+:1:4$/);
  });
  it('garde le parcours avec l’évaluation ; dupliquée, elle garde les affiches mais pas les numéros des élèves', async () => {
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr');
    const ev = await creerEvaluation({ activiteId: 'act_co', classeId: 'cl_4b', nom: 'CO', dateDebut: '2026-12-24', dateFin: '2026-12-24', epreuve: { limite: 25 } });
    await garderParcours(ev.id, { parcours: evaluation.epreuve.parcours, numeros: ['b'] });
    expect((await d.lire('Evaluation', ev.id)).epreuve).toMatchObject({ limite: 25, nbBalises: 4, numeros: ['b'] });
    const copie = await dupliquerEvaluation(ev.id, 'cl_3a');
    expect(copie.epreuve.parcours).toEqual(evaluation.epreuve.parcours);
    expect(copie.epreuve.numeros).toBeUndefined();
    d.garderOutil(`orientation:${ev.id}`, { course: {} });
    await supprimerEvaluation(ev.id);
    expect(d.lireOutil(`orientation:${ev.id}`)).toBe(null);
  });
  afterAll(() => d.deconnexion());
});
