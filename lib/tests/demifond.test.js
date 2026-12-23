import { describe, it, expect } from 'vitest';
import { noteFinale, scoreCompetence, pointsDepuisValeur, pointsMaxCritere, criteresDeCopie, figerReferentiel } from '../bareme.js';
import { referentielDemiFond, DUREES_DEMI_FOND, genererDonneesDemo } from '../donneesFictives.js';

const df = referentielDemiFond('u_prof', '2026-12-21T10:00:00.000Z');
const cr = Object.fromEntries(df.Critere.map((c) => [c.id, c]));
const ev = { id: 'ev_t', noteMax: 20, pasArrondi: 0.5, baremesSexues: true, copieCriteres: figerReferentiel(df.Activite[0], df.Competence, df.Critere) };
const obs = (valeurs) => Object.entries(valeurs).map(([critereId, valeur]) => ({ critereId, valeur, essai: 1, saisieLe: '2026-12-21T10:00:00Z' }));
const note = (critere, vitesse, sexe) => pointsDepuisValeur(critere, vitesse, sexe, true);

describe('Demi-fond – course de durée', () => {
  it('barème des vitesses : 10/10 et 0/10 du tableau, filles et garçons', () => {
    // [durée, 10/10 filles, 10/10 garçons] d'après le barème de l'enseignant.
    const dix = { cr_df_1m30: [15, 17], cr_df_3: [14, 16], cr_df_4m30: [13, 15], cr_df_6: [12.5, 14], cr_df_9: [12, 13], cr_df_12: [11, 12] };
    for (const [id, , f, m] of DUREES_DEMI_FOND) {
      expect(note(cr[id], dix[id][0], 'F')).toBe(10);
      expect(note(cr[id], dix[id][1], 'M')).toBe(10);
      expect(note(cr[id], f, 'F')).toBe(0);
      expect(note(cr[id], m, 'M')).toBe(0);
      expect(note(cr[id], 25, 'M')).toBe(10);
      expect(pointsMaxCritere(cr[id])).toBe(10);
    }
  });

  it('demi-points tous les 0,4 km/h, valeur intermédiaire arrondie au palier inférieur', () => {
    expect(note(cr.cr_df_6, 10.5, 'F')).toBe(7.5);
    expect(note(cr.cr_df_6, 10.7, 'F')).toBe(7.5);
    expect(note(cr.cr_df_6, 10.9, 'F')).toBe(8);
    expect(note(cr.cr_df_1m30, 13, 'M')).toBe(5);
    expect(note(cr.cr_df_12, 8.4, 'M')).toBe(5.5);
    expect(note(cr.cr_df_12, 2, 'F')).toBe(0);
  });

  it('note sur 20 = performance /10 + engagement /3 + projet /5 + rôles /2', () => {
    expect(criteresDeCopie(ev.copieCriteres)).toHaveLength(9);
    // Fille, 6 min à 10,5 km/h (7,5) + engagement satisfaisant (2) + projet 11,2 km/h, écart 0,7 (3,5) + rôles très satisfaisants (2) = 15
    const r = noteFinale(ev, obs({ cr_df_6: 10.5, cr_df_eng: 2, cr_df_projet_v: 11.2, cr_df_roles: 3 }), { sexe: 'F', aptitude: 'apte' });
    expect(r.nonEvaluable).toBe(false);
    expect(r.note).toBe(15);
    const max = noteFinale(ev, obs({ cr_df_12: 12, cr_df_eng: 3, cr_df_projet_v: 12 }), { sexe: 'M', aptitude: 'apte' });
    expect(max.note).toBe(20);
    const min = noteFinale(ev, obs({ cr_df_3: 5, cr_df_eng: 0, cr_df_projet_v: 8, cr_df_roles: 0 }), { sexe: 'M', aptitude: 'apte' });
    expect(min.note).toBe(1.5);
  });

  it('performance « au choix » : une seule durée à remplir, les autres ne comptent pas comme manquantes', () => {
    // Performance (10) + engagement (3) observés = 13/20 du poids : l'élève a une note.
    const r = noteFinale(ev, obs({ cr_df_6: 12.5, cr_df_eng: 3 }), { sexe: 'F', aptitude: 'apte' });
    expect(r.nonEvaluable).toBe(false);
    expect(r.partObservee).toBeCloseTo(0.65);
    expect(r.note).toBe(20);
    // Deux durées remplies : la meilleure est retenue.
    const deux = noteFinale(ev, obs({ cr_df_6: 8.5, cr_df_12: 11, cr_df_eng: 3 }), { sexe: 'F', aptitude: 'apte' });
    expect(deux.scoresCompetences.cp_df_perf.pourcentage).toBe(100);
  });

  it('projet : points selon l’écart entre vitesse projetée et vitesse réalisée', () => {
    const projet = ev.copieCriteres.competences.find((c) => c.id === 'cp_df_projet');
    const par = Object.fromEntries(criteresDeCopie(ev.copieCriteres).map((k) => [k.id, k]));
    const score = (valeurs) => scoreCompetence(projet, obs(valeurs), 'F', true, par).pourcentage;
    expect(score({ cr_df_9: 10, cr_df_projet_v: 10.4 })).toBe(100); // écart 0,4 : 5/5
    expect(score({ cr_df_9: 10, cr_df_projet_v: 9.5 })).toBe(70); // 0,5 : 3,5/5
    expect(score({ cr_df_9: 10, cr_df_projet_v: 11 })).toBe(70); // 1 : 3,5/5
    expect(score({ cr_df_9: 10, cr_df_projet_v: 11.1 })).toBe(40); // 1,1 : 2/5
    expect(score({ cr_df_9: 10, cr_df_projet_v: 8 })).toBe(40); // 2 : 2/5
    expect(score({ cr_df_9: 10, cr_df_projet_v: 12.5 })).toBe(10); // 2,5 : 0,5/5
    expect(score({ cr_df_1m30: 13.25, cr_df_projet_v: 13 })).toBe(100); // n'importe quelle durée sert de référence
    // Sans vitesse réalisée, le projet n'est pas encore évalué (il ne vaut pas zéro).
    expect(score({ cr_df_projet_v: 10 })).toBe(null);
  });

  it('toutes les évaluations de démonstration de demi-fond utilisent la fiche', () => {
    const d = genererDonneesDemo(new Date('2026-12-20T10:00:00Z'));
    const evs = d.Evaluation.filter((e) => e.activiteId === 'act_df');
    expect(new Set(evs.map((e) => e.classeId))).toEqual(new Set(['cl_4b'])); // une seule : l'évaluation finale de la 4e B
    for (const e of evs) expect(criteresDeCopie(e.copieCriteres).map((c) => c.id)).toContain('cr_df_projet_v');
    expect(d.Observation.filter((o) => o.evaluationId === 'ev_fin').every((o) => o.critereId.startsWith('cr_df_'))).toBe(true);
  });
});

describe('Demi-fond – copie d’activité', () => {
  it('la vitesse projetée d’une copie se compare aux vitesses de la copie', async () => {
    const d = await import('../accesDonnees.js');
    const { dupliquerActivite } = await import('../serviceReferentiel.js');
    d.connexion('prof@demo.fr');
    const copie = await dupliquerActivite('act_df', 'Demi-fond (copie)');
    const comps = await d.lister('Competence', { activiteId: copie.id });
    expect(comps.find((c) => c.nom === 'Performance en course').auChoix).toBe(true);
    const criteres = await d.lister('Critere', { competenceId: comps.map((c) => c.id) });
    const projet = criteres.find((k) => k.libelle === 'Vitesse projetée');
    const ids = new Set(criteres.map((k) => k.id));
    expect(projet.bareme.ecartAvec).toHaveLength(6);
    expect(projet.bareme.ecartAvec.every((id) => ids.has(id) && !id.startsWith('cr_df_'))).toBe(true);
  });
});

describe('Demi-fond – avancement de la saisie', () => {
  it('une seule durée compte pour la performance', async () => {
    const { avancementSaisie } = await import('../bareme.js');
    expect(avancementSaisie(ev.copieCriteres, [])).toEqual({ faits: 0, total: 4 });
    expect(avancementSaisie(ev.copieCriteres, ['cr_df_6', 'cr_df_eng', 'cr_df_projet_v', 'cr_df_roles'])).toEqual({ faits: 4, total: 4 });
    expect(avancementSaisie(ev.copieCriteres, ['cr_df_6', 'cr_df_9'])).toEqual({ faits: 1, total: 4 });
  });
});

describe('Demi-fond – affichage de l’écart', () => {
  it('légende du barème et détail des points', async () => {
    const { legendeEcart, detailEcart } = await import('../bareme.js');
    expect(legendeEcart(cr.cr_df_projet_v)).toEqual([
      { libelle: '< 0,5', points: 5 }, { libelle: '0,5 à 1', points: 3.5 }, { libelle: '1 à 2', points: 2 }, { libelle: '> 2', points: 0.5 },
    ]);
    expect(detailEcart(cr.cr_df_projet_v, obs({ cr_df_6: 10.8, cr_df_projet_v: 10.2 }), cr)).toEqual({ reference: 10.8, ecart: 0.6, points: 3.5, pointsMax: 5 });
    expect(detailEcart(cr.cr_df_projet_v, obs({ cr_df_projet_v: 10.2 }), cr).points).toBe(null);
  });
});
