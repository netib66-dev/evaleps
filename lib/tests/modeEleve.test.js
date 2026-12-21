import { describe, it, expect, beforeEach } from 'vitest';
import * as me from '../modeEleve.js';

const evaluation = { id: 'ev1', nom: 'Demi-fond', copieCriteres: { competences: [{ id: 'c1', criteres: [{ id: 'k1', typeSaisie: 'case' }, { id: 'k2', typeSaisie: 'echelle' }] }] } };
const classe = { id: 'cl1', nom: '4e B' };
const eleves = [{ id: 'e1', nom: 'Bellec', prenom: 'Zoé', actif: true, sexe: 'F', aptitude: 'apte' }, { id: 'e2', nom: 'Arnoux', prenom: 'Lucas', actif: true }, { id: 'e3', nom: 'Parti', prenom: 'Léo', actif: false }];

describe('fichier de séance', () => {
  it('ne garde que le nécessaire et ne contient pas le code en clair', async () => {
    const p = await me.creerPaquet({ evaluation, classe, eleves, code: '4821' });
    expect(p.eleves.map((e) => e.id)).toEqual(['e2', 'e1']);
    expect(Object.keys(p.eleves[0]).sort()).toEqual(['id', 'nom', 'prenom']);
    expect(JSON.stringify(p)).not.toContain('4821');
    expect(await me.verifierCode(p, '4821')).toBe(true);
    expect(await me.verifierCode(p, '0000')).toBe(false);
    expect(me.lirePaquet(JSON.stringify(p)).id).toBe(p.id);
  });
  it('refuse un code invalide et un mauvais fichier', async () => {
    await expect(me.creerPaquet({ evaluation, classe, eleves, code: '12' })).rejects.toThrow();
    expect(() => me.lirePaquet('{"format":"autre"}')).toThrow();
    expect(() => me.lirePaquet('pas du json')).toThrow();
  });
});

describe('saisies sur la tablette', () => {
  beforeEach(() => me.terminer());
  it('exige un observateur, remplace une saisie et exporte', async () => {
    const p = await me.creerPaquet({ evaluation, classe, eleves, code: '1234' });
    me.demarrer(p);
    expect(() => me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true })).toThrow();
    me.choisirObservateur('e2');
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true });
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: false });
    me.saisir({ eleveId: 'e1', critereId: 'k2', valeur: 2 });
    const f = me.exporterSaisies();
    expect(f.saisies).toHaveLength(2);
    expect(f.saisies.find((s) => s.critereId === 'k1').valeur).toBe(false);
    expect(f.saisies[0].observateurEleveId).toBe('e2');
    expect(me.lireFichierSaisies(JSON.stringify(f)).evaluationId).toBe('ev1');
    me.terminer();
    expect(me.lireEtat().paquet).toBeNull();
  });
});

describe('import chez l’enseignant', () => {
  const s = (o) => ({ evaluationId: 'ev1', essai: 1, valeur: true, ...o });
  const fichier = (tab, saisies) => ({ format: me.FORMAT_SAISIES, evaluationId: 'ev1', tablette: { id: tab, nom: '' }, saisies });
  it('garde la saisie la plus récente et ignore les inconnues', () => {
    const plan = me.planifierImport([
      fichier('t1', [s({ eleveId: 'e1', critereId: 'k1', saisieLe: '2026-01-01T10:00', tabletteId: 't1', observateurEleveId: 'e2' }), s({ eleveId: 'x', critereId: 'k1', saisieLe: '2026-01-01T10:00' })]),
      fichier('t2', [s({ eleveId: 'e1', critereId: 'k1', valeur: false, saisieLe: '2026-01-01T10:05', tabletteId: 't2', observateurEleveId: 'e1' })]),
    ], { evaluation, eleves, observations: [{ eleveId: 'e1', critereId: 'k2', essai: 1, saisieLe: '2026-01-02' }] });
    expect(plan.aEcrire).toHaveLength(1);
    expect(plan.aEcrire[0].valeur).toBe(false);
    expect(plan.ignorees).toBe(0);
    expect(plan.inconnues).toBe(1);
    expect(plan.alertes).toHaveLength(0);
  });
  it('n’écrase pas une observation plus récente et signale un même nom sur deux tablettes', () => {
    const plan = me.planifierImport([
      fichier('t1', [s({ eleveId: 'e1', critereId: 'k2', saisieLe: '2026-01-01', tabletteId: 't1', observateurEleveId: 'e2' })]),
      fichier('t2', [s({ eleveId: 'e2', critereId: 'k1', saisieLe: '2026-01-01', tabletteId: 't2', observateurEleveId: 'e2' })]),
      { ...fichier('t3', [s({ eleveId: 'e1', critereId: 'k1' })]), evaluationId: 'autre' },
    ], { evaluation, eleves, observations: [{ eleveId: 'e1', critereId: 'k2', essai: 1, saisieLe: '2026-01-02' }] });
    expect(plan.aEcrire.map((x) => x.eleveId)).toEqual(['e2']);
    expect(plan.alertes[0]).toMatchObject({ type: 'meme_nom_plusieurs_tablettes', observateurEleveId: 'e2' });
    expect(plan.autreEvaluation).toBe(1);
  });
  it('exclut les observations douteuses du calcul', () => {
    expect(me.observationsValides([{ id: 1 }, { id: 2, douteuse: true }])).toEqual([{ id: 1 }]);
  });
});

describe('QR code de séance', () => {
  it('allège les critères et fait l’aller-retour par l’adresse', async () => {
    const ev = { ...evaluation, copieCriteres: { activite: { nom: 'Demi-fond' }, competences: [{ id: 'c1', nom: 'C1', poids: 2, criteres: [{ id: 'k1', libelle: 'Allure', typeSaisie: 'echelle', poids: 3, bareme: { niveaux: [{ libelle: 'Non atteint', points: 0 }, { libelle: 'Atteint', points: 4 }] } }] }] } };
    const p = await me.creerPaquet({ evaluation: ev, classe, eleves, code: '9876' });
    const k = p.evaluation.copieCriteres.competences[0].criteres[0];
    expect(k.bareme.niveaux).toEqual([{ libelle: 'Non atteint' }, { libelle: 'Atteint' }]);
    expect(JSON.stringify(p)).not.toMatch(/points|poids/);
    const adresse = await me.adresseSeance(p, 'https://exemple.fr/evaleps/');
    expect(adresse.startsWith('https://exemple.fr/evaleps/#/seance/')).toBe(true);
    expect(adresse).toMatch(/^[A-Za-z0-9:/.#_-]+$/);
    const retour = await me.decoderPaquet(adresse.split(me.PREFIXE_ADRESSE)[1]);
    expect(retour).toEqual(p);
    expect(await me.verifierCode(retour, '9876')).toBe(true);
    await expect(me.decoderPaquet('nimportequoi')).rejects.toThrow();
  });
});
