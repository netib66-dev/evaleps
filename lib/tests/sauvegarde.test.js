import { describe, it, expect } from 'vitest';
import * as sv from '../sauvegarde.js';
import * as d from '../accesDonnees.js';

const emailDe = (role) => d.comptesDemo().find((c) => c.role === role).email;

describe('fichier de sauvegarde', () => {
  const donnees = { Classe: [{ id: 'c1', nom: '4e B' }], Eleve: [{ id: 'e1', nom: 'Bellec', prenom: 'Zoé' }] };
  it('sans mot de passe : lisible, intégrité vérifiée', async () => {
    const f = await sv.creerSauvegarde(donnees, { auteur: { id: 'u1', email: 'a@b.fr' } });
    expect(f.chiffre).toBe(false);
    expect(f.resume).toMatchObject({ classes: 1, eleves: 1 });
    const texte = JSON.stringify(f);
    expect((await sv.ouvrirSauvegarde(texte)).donnees).toEqual(donnees);
    await expect(sv.ouvrirSauvegarde(texte.replace('Bellec', 'Martin'))).rejects.toThrow(/abîmé/);
  });
  it('avec mot de passe : aucun nom en clair, mauvais mot de passe refusé', async () => {
    const f = await sv.creerSauvegarde(donnees, { auteur: { id: 'u1' }, motDePasse: 'cheval-bleu-42' });
    const texte = JSON.stringify(f);
    expect(f.chiffre).toBe(true);
    expect(texte).not.toMatch(/Bellec|Zoé/);
    await expect(sv.ouvrirSauvegarde(texte)).rejects.toThrow(/protégée/);
    await expect(sv.ouvrirSauvegarde(texte, { motDePasse: 'mauvais-mdp' })).rejects.toThrow(/incorrect/);
    expect((await sv.ouvrirSauvegarde(texte, { motDePasse: 'cheval-bleu-42' })).donnees).toEqual(donnees);
    await expect(sv.creerSauvegarde(donnees, { motDePasse: 'court' })).rejects.toThrow(/court/);
  });
  it('refuse un autre fichier', () => {
    expect(() => sv.lireEntete('{"format":"evaleps-seance"}')).toThrow(/pas une sauvegarde/);
    expect(() => sv.lireEntete('pas du json')).toThrow(/illisible/);
  });
});

describe('restauration', () => {
  it('rend les données sur un « nouvel appareil » où le compte a un autre identifiant', async () => {
    const ancien = d.connexion('nouvelle.prof@exemple.fr', 'Nouvelle Prof');
    const classe = await d.creer('Classe', { nom: '5e Z', niveau: '5e', partageModificationIds: [], partageLectureIds: [] });
    await d.creer('Eleve', { nom: 'Test', prenom: 'Léa', classeId: classe.id, actif: true });
    const fichier = JSON.stringify(await sv.creerSauvegarde(await d.exporterTout(), { auteur: ancien, motDePasse: 'mot-de-passe-1' }));

    // « Nouvel appareil » : données de démo, puis même e-mail → nouvel identifiant.
    d.connexion(emailDe('admin')); await d.reinitialiserDemo();
    const nouveau = d.connexion('nouvelle.prof@exemple.fr', 'Nouvelle Prof');
    expect(nouveau.id).not.toBe(ancien.id);
    // Les classes fictives de la démo sont partagées avec tous : on ne compte que celles du compte.
    const siennes = async () => (await d.lister('Classe')).filter((c) => c.enseignantId === nouveau.id);
    expect(await siennes()).toHaveLength(0);

    const { donnees } = await sv.ouvrirSauvegarde(fichier, { motDePasse: 'mot-de-passe-1' });
    const bilan = await d.restaurer(donnees);
    expect(bilan.ajoutes).toBeGreaterThanOrEqual(2);
    const classes = await siennes();
    expect(classes.map((c) => c.nom)).toEqual(['5e Z']);
    expect(classes[0].enseignantId).toBe(nouveau.id);
    expect((await d.lister('Eleve', { classeId: classe.id }))[0].prenom).toBe('Léa');

    // Annulation
    expect(d.restaurationAnnulable()).toBeTruthy();
    await d.annulerRestauration();
    expect(await siennes()).toHaveLength(0);
  });

  it('n’écrit pas ce que l’utilisateur n’a pas le droit d’écrire', async () => {
    d.connexion(emailDe('admin')); await d.reinitialiserDemo();
    d.connexion('collegue@demo.fr'); // lecture seule sur la 3e B de Paul Durand
    const autre = await d.lire('Classe', 'cl_3a');
    const bilan = await d.restaurer({ Classe: [{ ...autre, nom: 'Piratée' }], Utilisateur: [{ id: 'u_x', email: 'x@x.fr', nom: 'X', role: 'admin' }] });
    expect(bilan.ignores).toBe(1);
    d.connexion(emailDe('admin'));
    expect((await d.lire('Classe', autre.id)).nom).not.toBe('Piratée');
    expect((await d.lire('Utilisateur', 'u_x')).role).toBe('enseignant');
  });

  it('refuse le rôle consultation', async () => {
    d.connexion(emailDe('consultation'));
    await expect(d.restaurer({})).rejects.toThrow();
  });
});
