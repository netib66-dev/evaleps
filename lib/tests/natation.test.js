import { describe, it, expect } from 'vitest';
import { noteFinale, pointsDepuisValeur, pointsMaxCritere, criteresDeCopie } from '../bareme.js';
import { referentielNatation, genererDonneesDemo } from '../donneesFictives.js';

const nat = referentielNatation('u_prof', '2026-12-21T10:00:00.000Z');
const ev = nat.Evaluation[0];
const cr = Object.fromEntries(nat.Critere.map((c) => [c.id, c]));
const obs = (valeurs) => Object.entries(valeurs).map(([critereId, valeur]) => ({ critereId, valeur, essai: 1, saisieLe: '2026-12-21T10:00:00Z' }));

describe('Natation – Nager long', () => {
  it('reprend le barème de la fiche : contrats 6, 9 et 12 minutes', () => {
    expect(pointsDepuisValeur(cr.cr_nat_6, 4)).toBe(1);
    expect(pointsDepuisValeur(cr.cr_nat_6, 6)).toBe(2);
    expect(pointsDepuisValeur(cr.cr_nat_6, 13)).toBe(5);
    expect(pointsDepuisValeur(cr.cr_nat_9, 6)).toBe(1.5);
    expect(pointsDepuisValeur(cr.cr_nat_9, 17)).toBe(5.5);
    expect(pointsDepuisValeur(cr.cr_nat_9, 25)).toBe(6);
    expect(pointsDepuisValeur(cr.cr_nat_12, 8)).toBe(1.5);
    expect(pointsDepuisValeur(cr.cr_nat_12, 22)).toBe(7);
    expect(pointsDepuisValeur(cr.cr_nat_12, 24)).toBe(8);
  });

  it('« Noté sur » : chaque contrat est noté sur 8, même s’il plafonne plus bas', () => {
    for (const id of ['cr_nat_6', 'cr_nat_9', 'cr_nat_12']) expect(pointsMaxCritere(cr[id])).toBe(8);
    // Sans pointsSur, le maximum reste celui du meilleur palier.
    expect(pointsMaxCritere({ ...cr.cr_nat_6, bareme: { ...cr.cr_nat_6.bareme, pointsSur: undefined } })).toBe(5);
  });

  it('total sur 20 : la note est la somme des points de la fiche', () => {
    expect(criteresDeCopie(ev.copieCriteres)).toHaveLength(9);
    // Contrat 6 min, 12 longueurs (5 pts) + niveaux 3,2,2,1 (2+1.5+1.5+1) + règles 2 + rôles 1,5 = 14,5
    const r = noteFinale(ev, obs({ cr_nat_6: 12, cr_nat_mur: 3, cr_nat_resp: 2, cr_nat_equi: 2, cr_nat_effort: 1, cr_nat_regles: 3, cr_nat_roles: 2 }), { aptitude: 'apte' });
    expect(r.nonEvaluable).toBe(false);
    expect(r.note).toBe(14.5);
    // Contrat 12 min au maximum, tout au maximum : 20.
    const max = noteFinale(ev, obs({ cr_nat_12: 26, cr_nat_mur: 3, cr_nat_resp: 3, cr_nat_equi: 3, cr_nat_effort: 3, cr_nat_regles: 3, cr_nat_roles: 3 }), { aptitude: 'apte' });
    expect(max.note).toBe(20);
    // Contrat 6 min au maximum, tout au maximum : 17 (le contrat court plafonne à 5 sur 8).
    const court = noteFinale(ev, obs({ cr_nat_6: 20, cr_nat_mur: 3, cr_nat_resp: 3, cr_nat_equi: 3, cr_nat_effort: 3, cr_nat_regles: 3, cr_nat_roles: 3 }), { aptitude: 'apte' });
    expect(court.note).toBe(17);
  });

  it('fait partie des données de démonstration (évaluation en brouillon)', () => {
    const d = genererDonneesDemo(new Date('2026-12-21T10:00:00Z'));
    expect(d.Activite.map((a) => a.id)).toContain('act_nat');
    expect(d.Evaluation.find((e) => e.id === 'ev_nat')?.statut).toBe('brouillon');
  });
});
