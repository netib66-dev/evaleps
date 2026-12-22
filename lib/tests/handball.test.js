import { describe, it, expect } from 'vitest';
import { referentielHandball } from '../donneesFictives.js';
import { criteresDeCopie, pointsCritere, estNote, noteFinale, efficaciteCompetence } from '../bareme.js';
import { calculerResultats } from '../resultats.js';
import * as d from '../accesDonnees.js';

const r = referentielHandball('u1', '2026-12-22T10:00:00Z', 'c1');
const ev = r.Evaluation[0];
const criteres = Object.fromEntries(criteresDeCopie(ev.copieCriteres).map((k) => [k.id, k]));
const obs = (eleveId, valeurs) => Object.entries(valeurs).map(([critereId, valeur]) => ({ evaluationId: ev.id, eleveId, critereId, essai: 1, valeur, saisieLe: '2026-12-22T10:00:00Z' }));

describe('référentiel Handball (fiche d’observation)', () => {
  it('une seule catégorie de tir, compteurs colorés, tirs non cadrés sans points', () => {
    expect(Object.values(criteres).map((k) => k.libelle)).toEqual(['Tir cadré', 'Tir non cadré', 'But', 'Match joué', 'Match gagné', 'Balle perdue', 'Interception', 'Gardien tout le match', 'Gardien – tir adverse cadré', 'Gardien – but encaissé']);
    expect(Object.values(criteres).filter((k) => k.typeSaisie !== 'case').every((k) => k.typeSaisie === 'nombre' && k.compteur && k.couleur)).toBe(true);
    expect(r.Competence.map((c) => [c.nom, c.poids])).toEqual([['Efficacité individuelle', 6], ['Efficacité collective', 4], ['Conservation de la balle', 4], ['Défense et gardien', 6]]);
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
      cr_hb_but: 6, cr_hb_joues: 3, cr_hb_gagnes: 3, cr_hb_bp: 1, cr_hb_inter: 3,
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
  it('efficacité individuelle : ratio sur les tirs tentés (cadré +1, but +2, non cadré −1)', () => {
    const tir = (v) => noteFinale(ev, obs('e', v), {}).scoresCompetences.cp_hb_tir.pourcentage;
    expect(tir({ cr_hb_cadre: 3, cr_hb_but: 2 })).toBe(70); // 5 tirs, 7 pts sur 10
    expect(tir({ cr_hb_cadre: 3, cr_hb_but: 2, cr_hb_noncadre: 1 })).toBe(50); // 6 tirs, 6 pts sur 12
    expect(tir({ cr_hb_cadre: 2, cr_hb_but: 1, cr_hb_noncadre: 3 })).toBe(8.3); // 6 tirs, 1 pt sur 12
    expect(tir({ cr_hb_noncadre: 4, cr_hb_inter: 1 })).toBe(0); // négatif → 0
    expect(tir({ cr_hb_but: 5 })).toBe(100);
    expect(tir({ cr_hb_inter: 2 })).toBe(0); // aucun tir tenté = 0
    const c = ev.copieCriteres.competences.find((x) => x.id === 'cp_hb_tir');
    expect(efficaciteCompetence(c, obs('e', { cr_hb_cadre: 3, cr_hb_but: 2, cr_hb_noncadre: 1 }))).toMatchObject({ tentes: 6, points: 6, max: 12, pourcentage: 50 });
  });
  it('efficacité collective : matchs gagnés ÷ matchs joués, sur 4 points', () => {
    const n = (v) => noteFinale(ev, obs('e', v), {});
    expect(n({ cr_hb_joues: 4, cr_hb_gagnes: 3, cr_hb_but: 1 }).scoresCompetences.cp_hb_coll.pourcentage).toBe(75);
    expect(n({ cr_hb_but: 1 }).scoresCompetences.cp_hb_coll.pourcentage).toBe(null); // aucun match joué : non observée
    // 2 buts (100 % → 6/6), 2 matchs sur 4 gagnés (2/4), 0 balle perdue (4/4), 0 interception (0/6) : 12/20
    expect(n({ cr_hb_but: 2, cr_hb_joues: 4, cr_hb_gagnes: 2 }).note).toBe(12);
  });
  it('gardien tout le match : défense = 1 − buts encaissés ÷ tirs adverses', () => {
    const def = (v) => noteFinale(ev, obs('e', v), {}).scoresCompetences.cp_hb_def.pourcentage;
    const tit = { cr_hb_gardien_titulaire: true };
    expect(def({ ...tit, cr_hb_tirs_adv: 10, cr_hb_encaisses: 3, cr_hb_inter: 0 })).toBe(70);
    expect(def({ ...tit, cr_hb_tirs_adv: 10, cr_hb_encaisses: 3, cr_hb_inter: 3 })).toBe(70); // interceptions ignorées
    expect(def({ ...tit, cr_hb_tirs_adv: 4 })).toBe(100); // aucun but encaissé
    expect(def({ cr_hb_inter: 2 })).toBeCloseTo(66.7, 1); // joueur de champ : interceptions
  });
  it('gardien tout le match : noté sur 10 points (collective + gardien), ramenés sur 20', () => {
    const n = noteFinale(ev, obs('e', { cr_hb_gardien_titulaire: true, cr_hb_tirs_adv: 10, cr_hb_encaisses: 3, cr_hb_joues: 2, cr_hb_gagnes: 1 }), {});
    expect(n.scoresCompetences.cp_hb_tir.pourcentage).toBe(null);
    expect(n.scoresCompetences.cp_hb_balle.pourcentage).toBe(null);
    expect(n.scoresCompetences.cp_hb_def.pourcentage).toBe(70);
    expect(n.note).toBe(12.5); // (50 % × 4 + 70 % × 6) = 6,2 / 10 → 12,4 → 12,5
  });
  it('joueur de champ passé gardien : barème commun, défense = moyenne interceptions et gardien', () => {
    const n = noteFinale(ev, obs('e', { cr_hb_tirs_adv: 10, cr_hb_encaisses: 3, cr_hb_inter: 1, cr_hb_cadre: 3, cr_hb_but: 2 }), {});
    expect(n.scoresCompetences.cp_hb_tir.pourcentage).toBe(70);
    expect(n.scoresCompetences.cp_hb_balle.pourcentage).toBe(100);
    expect(n.scoresCompetences.cp_hb_def.pourcentage).toBe(51.7); // (33,3 + 70) / 2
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
