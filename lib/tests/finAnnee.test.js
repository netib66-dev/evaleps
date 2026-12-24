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
import { supprimerAnnee, anneesSupprimables, donneesEleve } from '../serviceConfidentialite.js';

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

  it('efface aussi les courses d’orientation gardées sur l’appareil, celles des collègues comprises, pas les autres', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    const classe4b = (await d.lister('Classe')).find((c) => c.nom === '4e B');
    const [a, b] = await d.lister('Eleve', { classeId: classe4b.id });
    const evaluation = await d.lire('Evaluation', 'ev_co');
    d.connexion('collegue@demo.fr');
    const u = d.utilisateurCourant();
    const c = await d.creer('Classe', { nom: '5e C', anneeScolaire: '2030-2031', niveau: '5e', enseignantId: u.id, partageModificationIds: [], partageLectureIds: [], archivee: false });
    const garde = await d.creer('Eleve', { classeId: c.id, nom: 'Test', prenom: 'Élève', enseignantId: u.id, actif: true });
    const equipe = (numero, eleveIds) => ({ id: `eq_${numero}`, numero, eleveIds, sorties: [{ depart: 1, retour: 2 }], poincons: {} });
    const parcours = [{ id: 'p1', nom: 'Parc', balises: [] }];
    d.garderOutil('orientation:ev_co', { course: { equipes: [equipe(1, [a.id])] } });
    d.garderOutil('orientation', { parcours, evaluationId: 'ev_co', brouillon: [[a.id], [garde.id, b.id]], course: { equipes: [equipe(1, [a.id]), equipe(2, [garde.id, b.id]), equipe(3, [])] } });
    d.connexion('prof@demo.fr');
    d.garderOutil(`orientation:${evaluation.id}`, { course: { equipes: [equipe(1, [b.id])] } });
    d.garderOutil('orientation', { parcours, evaluationId: '', brouillon: [], course: { equipes: [equipe(1, [a.id, b.id])] } });

    await supprimerAnnee(classe4b.anneeScolaire);
    expect(d.lireOutil('orientation:ev_co')).toBe(null);
    expect(d.lireOutil('orientation')).toMatchObject({ parcours, course: null });
    d.connexion('collegue@demo.fr');
    expect(d.lireOutil('orientation:ev_co')).toBe(null);
    const reste = d.lireOutil('orientation');
    expect(reste).toMatchObject({ parcours, evaluationId: '', brouillon: [[garde.id]] });
    expect(reste.course.equipes.map((e) => [e.numero, e.eleveIds])).toEqual([[2, [garde.id]], [3, []]]);
  });

  it('efface la copie gardée avant une restauration, qui contient encore les élèves', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    d.connexion('prof@demo.fr');
    await d.restaurer({});
    expect(d.restaurationAnnulable()).toBeTruthy();
    await supprimerAnnee((await d.lister('Classe'))[0].anneeScolaire);
    expect(d.restaurationAnnulable()).toBe(null);
    await expect(d.annulerRestauration()).rejects.toThrow(/Aucune restauration/);
    expect(await d.lister('Eleve')).toEqual([]);
  });

  it('n’inscrit aucun nom d’élève au journal, mais garde la trace', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    const eleves = await d.lister('Eleve');
    const export1 = await donneesEleve(eleves[0].id);
    expect(export1.eleve.nom).toBe(eleves[0].nom); // le fichier remis à la famille garde le nom
    await supprimerAnnee((await d.lister('Classe'))[0].anneeScolaire);
    const lignes = (await d.lister('Journal')).filter((j) => j.entite === 'Eleve');
    expect(lignes).toHaveLength(eleves.length + 1);
    expect(lignes.every((j) => j.details === '' && j.entiteId)).toBe(true);
    const tout = JSON.stringify(await d.exporterTout());
    expect(eleves.filter((e) => tout.includes(`${e.nom} ${e.prenom}`))).toEqual([]);
  });

  it('retire les noms d’une ancienne sauvegarde restaurée, sans toucher aux autres lignes', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    const u = d.utilisateurCourant();
    const ligne = (id, entite, details) => ({ id, utilisateurId: u.id, enseignantId: u.id, action: 'suppression', entite, entiteId: 'x', details, date: '2026-01-01' });
    await d.restaurer({ Journal: [ligne('j_a', 'Eleve', 'Ancien Zoé'), ligne('j_b', 'Classe', '3e B')] });
    expect((await d.lire('Journal', 'j_a')).details).toBe('');
    expect((await d.lire('Journal', 'j_b')).details).toBe('3e B');
  });

  it('garde la course d’une évaluation d’une autre année', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    d.connexion('prof@demo.fr');
    d.garderOutil('orientation:ev_co', { course: { equipes: [] } });
    await supprimerAnnee('2020-2021');
    expect(d.lireOutil('orientation:ev_co')).toEqual({ course: { equipes: [] } });
  });

  it('le rôle consultation ne peut rien supprimer', async () => {
    d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    d.connexion('coord@demo.fr');
    await expect(supprimerAnnee('2026-2027')).rejects.toThrow(/Réservé/);
    expect(anneesSupprimables(d.utilisateurCourant(), await d.lister('Classe'))).toEqual([]);
  });
});
