import { describe, it, expect } from 'vitest';
import { anneeDeFin, echeanceSuppression, debutRappel, anneesASupprimer, sauvegardeRecente } from '../finAnnee.js';

describe('Fin d’année : suppression des données au plus tard le 15 août', () => {
  it('calcule l’échéance et le début du rappel', () => {
    expect(anneeDeFin('2025-2026')).toBe(2026);
    expect(anneeDeFin('2025/2026')).toBe(2026);
    expect(anneeDeFin('année inconnue')).toBe(null);
    expect(echeanceSuppression('2025-2026')).toEqual(new Date(2026, 7, 15));
    expect(debutRappel('2025-2026')).toEqual(new Date(2026, 5, 1));
  });

  it('ne rappelle rien avant le 1er juin, puis compte les jours jusqu’au 15 août', () => {
    const annees = ['2025-2026', '2026-2027', '2025-2026'];
    expect(anneesASupprimer(annees, new Date(2026, 4, 31))).toEqual([]);
    const juin = anneesASupprimer(annees, new Date(2026, 5, 1, 10));
    expect(juin).toHaveLength(1);
    expect(juin[0]).toMatchObject({ anneeScolaire: '2025-2026', joursRestants: 75, depassee: false });
    expect(anneesASupprimer(annees, new Date(2026, 7, 15, 23))[0]).toMatchObject({ joursRestants: 0, depassee: false });
    expect(anneesASupprimer(annees, new Date(2026, 7, 16))[0]).toMatchObject({ joursRestants: -1, depassee: true });
  });

  it('liste toutes les années en retard, la plus ancienne d’abord', () => {
    const r = anneesASupprimer(['2026-2027', '2024-2025', '2025-2026'], new Date(2027, 6, 1));
    expect(r.map((x) => x.anneeScolaire)).toEqual(['2024-2025', '2025-2026', '2026-2027']);
    expect(r.map((x) => x.depassee)).toEqual([true, true, false]);
  });

  it('considère une sauvegarde comme récente pendant 24 h', () => {
    const maintenant = new Date('2026-07-01T12:00:00Z');
    expect(sauvegardeRecente('2026-07-01T08:00:00Z', maintenant)).toBe(true);
    expect(sauvegardeRecente('2026-06-30T11:00:00Z', maintenant)).toBe(false);
    expect(sauvegardeRecente(null, maintenant)).toBe(false);
  });
});

import * as d from '../accesDonnees.js';
import { supprimerAnnee, anneesSupprimables } from '../serviceConfidentialite.js';

describe('Supprimer les données d’une année', () => {
  it('un enseignant supprime ses classes seulement, avec élèves et observations', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    const annee = (await d.lister('Classe'))[0].anneeScolaire;
    d.connexion('collegue@demo.fr');
    const u = d.utilisateurCourant();
    const c = await d.creer('Classe', { nom: '5e C', anneeScolaire: annee, niveau: '5e', enseignantId: u.id, partageModificationIds: [], partageLectureIds: [], archivee: false });
    await d.creer('Eleve', { classeId: c.id, nom: 'Test', prenom: 'Élève', enseignantId: u.id, actif: true });
    expect(anneesSupprimables(u, await d.lister('Classe'))).toEqual([annee]); // la 3e B partagée en lecture n'en fait pas partie
    expect(await supprimerAnnee(annee)).toEqual({ classes: 1, eleves: 1 });
    d.connexion('prof@demo.fr');
    expect((await d.lister('Classe')).map((x) => x.nom).sort()).toEqual(['3e B', '4e B']);
    const r = await supprimerAnnee(annee);
    expect(r.classes).toBe(2);
    expect(await d.lister('Observation')).toEqual([]);
    expect(await d.lister('Eleve')).toEqual([]);
  });

  it('le rôle consultation ne peut rien supprimer', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    d.connexion('coord@demo.fr');
    await expect(supprimerAnnee('2026-2027')).rejects.toThrow(/Réservé/);
    expect(anneesSupprimables(d.utilisateurCourant(), await d.lister('Classe'))).toEqual([]);
  });
});
