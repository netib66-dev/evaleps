import { describe, it, expect } from 'vitest';
import { referentielHandball } from '../donneesFictives.js';
import { criteresDeCopie, pointsCritere, estNote, noteFinale } from '../bareme.js';
import { calculerResultats } from '../resultats.js';
import * as d from '../accesDonnees.js';

const r = referentielHandball('u1', '2026-12-22T10:00:00Z', 'c1');
const ev = r.Evaluation[0];
const criteres = Object.fromEntries(criteresDeCopie(ev.copieCriteres).map((k) => [k.id, k]));
const obs = (eleveId, valeurs) => Object.entries(valeurs).map(([critereId, valeur]) => ({ evaluationId: ev.id, eleveId, critereId, essai: 1, valeur, saisieLe: '2026-12-22T10:00:00Z' }));

describe('référentiel Handball (fiche d’observation)', () => {
  it('une seule catégorie de tir, compteurs colorés, tirs non cadrés sans points', () => {
    expect(Object.values(criteres).map((k) => k.libelle)).toEqual(['Tir cadré', 'Tir non cadré', 'But', 'Balle perdue', 'Interception', 'Arrêt gardien']);
    expect(Object.values(criteres).every((k) => k.typeSaisie === 'nombre' && k.compteur && k.couleur)).toBe(true);
    expect(r.Competence.map((c) => c.nom)).toEqual(['Tir', 'Conservation de la balle', 'Défense et gardien']);
    expect(estNote(criteres.cr_hb_noncadre)).toBe(true);
    expect(r.Competence.reduce((s, c) => s + c.poids, 0)).toBe(20);
  });
  it('barème : buts, balles perdues (moins = mieux)', () => {
    expect(pointsCritere(criteres.cr_hb_but, obs('e', { cr_hb_but: 2 })).points).toBe(4);
    expect(pointsCritere(criteres.cr_hb_noncadre, obs('e', { cr_hb_noncadre: 3 })).points).toBe(-3);
    expect(pointsCritere(criteres.cr_hb_bp, obs('e', { cr_hb_bp: 0 })).points).toBe(3);
    expect(pointsCritere(criteres.cr_hb_bp, obs('e', { cr_hb_bp: 7 })).points).toBe(0);
  });
  it('un joueur de champ sans arrêts saisis a une note complète sur 20', () => {
    const [res] = calculerResultats(ev, [{ id: 'e', classeId: 'c1' }], obs('e', {
      cr_hb_cadre: 8, cr_hb_noncadre: 2, cr_hb_but: 6, cr_hb_bp: 1, cr_hb_inter: 3,
    }));
    expect(res.note).toBe(20);
  });
  it('est proposé dans la démonstration (évaluation 3e B) et au premier compte du mode établissement', async () => {
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr');
    expect((await d.lister('Evaluation')).find((e) => e.id === 'ev_hb')?.classeId).toBe('cl_3a');
    d.choisirMode('etablissement'); d.effacerDonneesEtablissement();
    await d.creerCompteEtablissement({ nom: 'T', email: 't@c.fr', code: 'balle-hand-7' });
    expect((await d.lister('Activite')).map((a) => a.id)).toContain('act_hb');
    d.effacerDonneesEtablissement(); d.choisirMode('demo');
  }, 20000);
  it('tir : cadré +1, but +2, non cadré −1, total borné entre 0 et 10', () => {
    const tir = (v) => noteFinale(ev, obs('e', v), {}).scoresCompetences.cp_hb_tir.pourcentage;
    expect(tir({ cr_hb_cadre: 2, cr_hb_but: 1, cr_hb_noncadre: 3 })).toBe(10); // 2 + 2 − 3 = 1 → 1/10
    expect(tir({ cr_hb_cadre: 3, cr_hb_but: 2 })).toBe(70); // 3 + 4 = 7/10
    expect(tir({ cr_hb_noncadre: 4, cr_hb_inter: 1 })).toBe(0); // −4 → 0
    expect(tir({ cr_hb_cadre: 4, cr_hb_but: 5 })).toBe(100); // 14 → plafonné à 10
  });
  it('un compteur non touché vaut 0, sauf les arrêts du gardien (facultatif)', () => {
    const n = noteFinale(ev, obs('e', { cr_hb_inter: 2 }), {});
    expect(n.scoresCompetences.cp_hb_balle.pourcentage).toBe(100); // 0 balle perdue → 3/3
    expect(n.scoresCompetences.cp_hb_def.pourcentage).toBeCloseTo(66.7, 1); // arrêts vides : seules les interceptions
    expect(noteFinale(ev, [], {}).motif).toBe('Aucune observation');
  });
  it('le barème des compteurs passe dans la copie figée de l’évaluation', () => {
    expect(criteres.cr_hb_but).toMatchObject({ compteur: true, couleur: '#2e9d5b' });
  });
});
