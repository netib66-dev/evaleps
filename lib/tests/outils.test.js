import { describe, it, expect } from 'vitest';
import * as o from '../outils.js';

describe('outils du cours', () => {
  it('formate et lit les durées', () => {
    expect(o.formatTemps(83456)).toBe('1:23,4');
    expect(o.formatTemps(3723000, { dixiemes: false })).toBe('1:02:03');
    expect(o.lireDuree('12:30')).toBe(750);
    expect(o.lireDuree('1:02:05')).toBe(3725);
    expect(o.lireDuree('95')).toBe(95);
    expect(o.lireDuree('1:2a')).toBe(null);
  });

  it('calcule vitesse, allure et temps de passage', () => {
    expect(o.vitesseEtAllure(1000, 300)).toEqual({ vitesse: 12, allure: 300 });
    expect(o.vitesseEtAllure(0, 300)).toBe(null);
    const p = o.tempsDePassage({ vma: 12, pourcentage: 80, distance: 500, pas: 100 });
    expect(p.vitesse).toBe(9.6);
    expect(p.passages).toHaveLength(5);
    expect(p.passages[0].temps).toBeCloseTo(37.5);
    expect(p.tempsTotal).toBeCloseTo(187.5);
    expect(o.tempsDePassage({ vma: 12, distance: 130, pas: 50 }).passages.map((x) => x.distance)).toEqual([50, 100, 130]);
    expect(o.distancePourDuree(12, 360)).toBe(1200);
  });

  it('tire des équipes équilibrées, avec mixité', () => {
    const eleves = Array.from({ length: 23 }, (_, i) => ({ id: `e${i}`, sexe: i < 10 ? 'F' : 'M' }));
    const equipes = o.tirerEquipes(eleves, 4, { mixite: true, alea: o.generateur(7) });
    expect(equipes.map((q) => q.length).sort()).toEqual([5, 6, 6, 6]);
    for (const q of equipes) expect(q.filter((e) => e.sexe === 'F').length).toBeGreaterThanOrEqual(2);
    expect(new Set(equipes.flat().map((e) => e.id)).size).toBe(23);
    expect(o.tirerEquipes(eleves.slice(0, 2), 5)).toHaveLength(2);
  });

  it('déroule un programme de fractionné', () => {
    const p = o.programmeIntervalles({ travail: 30, recup: 30, repetitions: 3 });
    expect(p.etapes.map((e) => e.type)).toEqual(['travail', 'recup', 'travail', 'recup', 'travail']);
    expect(p.total).toBe(150);
    expect(o.etapeA(p, 45)).toMatchObject({ type: 'recup', repetition: 1, restant: 15 });
    expect(o.etapeA(p, 150)).toBe(null);
  });
});

describe('chronomètre natation', () => {
  it('compte les longueurs, arrête la ligne à la fin du contrat', () => {
    const ligne = { passages: [30000, 62000, 95000, 365000], arrivee: null, contrat: 6 };
    const pendant = o.etatLigneEau(ligne, 100000, 25);
    expect(pendant).toMatchObject({ longueurs: 3, distance: 75, dernier: 33000, termine: false, restant: 260000 });
    const apres = o.etatLigneEau(ligne, 400000, 25);
    expect(apres).toMatchObject({ longueurs: 3, termine: true, temps: 360000, restant: null });
    expect(o.etatLigneEau({ passages: [40000, 80000], arrivee: 80000, contrat: 0 }, 120000, 50)).toMatchObject({ longueurs: 2, distance: 100, temps: 80000, termine: true, vitesse: 4.5 });
  });
});

import { referentielNatation } from '../donneesFictives.js';
import { figerReferentiel } from '../bareme.js';

describe('report du chronomètre natation dans l’évaluation', () => {
  const r = referentielNatation('u1', '2026-12-22T10:00:00Z', 'c1');
  const copie = figerReferentiel(r.Activite[0], r.Competence, r.Critere);
  const evaluation = { id: 'ev', classeId: 'c1', copieCriteres: copie };
  const eleves = [{ id: 'a', classeId: 'c1' }, { id: 'b', classeId: 'c1' }, { id: 'x', classeId: 'autre' }];
  it('trouve le critère du contrat', () => {
    expect(o.critereContrat(copie, 9).id).toBe('cr_nat_9');
    expect(o.critereContrat(copie, 12).id).toBe('cr_nat_12');
    expect(o.critereContrat(copie, 7)).toBe(null);
  });
  it('garde la meilleure course et explique ce qui est ignoré', () => {
    const p = o.planReportNatation([
      { eleveId: 'a', nom: 'A', contrat: 6, longueurs: 9 },
      { eleveId: 'a', nom: 'A', contrat: 6, longueurs: 11 },
      { eleveId: 'b', nom: 'B', contrat: 12, longueurs: 20 },
      { eleveId: 'b', nom: 'B', contrat: 0, longueurs: 4 },
      { eleveId: 'x', nom: 'X', contrat: 6, longueurs: 8 },
      { nom: 'Invité', contrat: 6, longueurs: 8 },
    ], evaluation, eleves, [{ eleveId: 'b', critereId: 'cr_nat_12', valeur: 18 }]);
    expect(p.aReporter.map((l) => [l.eleveId, l.critereId, l.valeur, l.actuelle])).toEqual([['a', 'cr_nat_6', 11, null], ['b', 'cr_nat_12', 20, 18]]);
    expect(p.ignores.map((i) => i.raison)).toEqual(['temps libre, sans contrat', 'pas un élève de cette classe', 'pas un élève de cette classe']);
  });
});

describe('chrono compétition natation', () => {
  it('arrive à la dernière longueur et garde les temps intermédiaires', () => {
    const e = o.etatCouloir({ touches: [31000, 66000, 70000] }, 50, 25);
    expect(e).toMatchObject({ longueurs: 2, nbLongueurs: 2, arrive: true, temps: 66000 });
    expect(e.intermediaires[1]).toEqual({ distance: 50, temps: 66000, longueur: 35000 });
    expect(o.etatCouloir({ touches: [31000] }, 100, 25)).toMatchObject({ arrive: false, temps: null, nbLongueurs: 4 });
  });
  it('classe au dixième, ex aequo, disqualifiés à la fin', () => {
    const c = o.classer([
      { nom: 'A', temps: 40120, statut: null },
      { nom: 'B', temps: 38050, statut: null },
      { nom: 'C', temps: 40190, statut: null },
      { nom: 'D', temps: 36000, statut: 'dsq' },
      { nom: 'E', temps: null, statut: null },
      { nom: 'F', temps: 41000, statut: null },
    ]);
    expect(c.map((x) => [x.nom, x.place])).toEqual([['B', 1], ['A', 2], ['C', 2], ['F', 4], ['D', null], ['E', null]]);
    expect(c[1].ecart).toBe(2070);
  });
});
