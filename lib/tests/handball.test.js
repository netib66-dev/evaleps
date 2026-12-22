import { describe, it, expect } from 'vitest';
import { referentielHandball } from '../donneesFictives.js';
import { criteresDeCopie, pointsCritere, estNote } from '../bareme.js';
import { calculerResultats } from '../resultats.js';
import * as d from '../accesDonnees.js';

const r = referentielHandball('u1', '2026-12-22T10:00:00Z', 'c1');
const ev = r.Evaluation[0];
const criteres = Object.fromEntries(criteresDeCopie(ev.copieCriteres).map((k) => [k.id, k]));
const obs = (eleveId, valeurs) => Object.entries(valeurs).map(([critereId, valeur]) => ({ evaluationId: ev.id, eleveId, critereId, essai: 1, valeur, saisieLe: '2026-12-22T10:00:00Z' }));

describe('référentiel Handball (fiche d’observation)', () => {
  it('reprend les 9 colonnes de la fiche, tirs non cadrés sans points', () => {
    expect(Object.values(criteres).map((k) => k.libelle)).toEqual(['Tir n°1 – cadré', 'Tir n°1 – non cadré', 'Tir n°1 – but', 'Tir n°2 – cadré', 'Tir n°2 – non cadré', 'Tir n°2 – but', 'Balles perdues', 'Interceptions – défense', 'Arrêts gardien']);
    expect(Object.values(criteres).every((k) => k.typeSaisie === 'nombre')).toBe(true);
    expect(estNote(criteres.cr_hb_t1_noncadre)).toBe(false);
    expect(r.Competence.reduce((s, c) => s + c.poids, 0)).toBe(20);
  });
  it('barème : buts, balles perdues (moins = mieux)', () => {
    expect(pointsCritere(criteres.cr_hb_t1_but, obs('e', { cr_hb_t1_but: 2 })).points).toBe(2);
    expect(pointsCritere(criteres.cr_hb_bp, obs('e', { cr_hb_bp: 0 })).points).toBe(3);
    expect(pointsCritere(criteres.cr_hb_bp, obs('e', { cr_hb_bp: 7 })).points).toBe(0);
  });
  it('un joueur de champ sans arrêts saisis a une note complète sur 20', () => {
    const [res] = calculerResultats(ev, [{ id: 'e', classeId: 'c1' }], obs('e', {
      cr_hb_t1_cadre: 5, cr_hb_t1_noncadre: 2, cr_hb_t1_but: 4, cr_hb_t2_cadre: 5, cr_hb_t2_but: 4, cr_hb_bp: 1, cr_hb_inter: 3,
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
  });
});
