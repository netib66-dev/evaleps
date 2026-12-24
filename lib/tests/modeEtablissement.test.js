import { describe, it, expect, afterAll } from 'vitest';
import * as d from '../accesDonnees.js';
import { problemeCode, attenteApresErreurs } from '../codeVerrou.js';

afterAll(() => { d.effacerDonneesEtablissement(); d.choisirMode('demo'); });

describe('mode établissement', () => {
  it('démarre vide, avec les activités modèles ; le premier compte est enseignant et responsable de l’appareil', async () => {
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    d.choisirMode('etablissement'); d.effacerDonneesEtablissement();
    expect(d.utilisateurCourant()).toBe(null);
    expect(d.comptesAppareil()).toEqual([]);
    await expect(Promise.resolve().then(() => d.connexion('prof@demo.fr'))).rejects.toThrow(/établissement/);
    const u = await d.creerCompteEtablissement({ nom: 'Thibaut', email: 'T@college.fr', code: 'sauts-42' });
    expect(u.role).toBe('enseignant');
    expect(u.adminAppareil).toBe(true);
    expect(d.utilisateurCourant().email).toBe('t@college.fr');
    expect(await d.lister('Classe')).toEqual([]);
    expect(await d.lister('Eleve')).toEqual([]);
    expect((await d.lister('Activite')).map((a) => a.nom).sort()).toEqual(['Course d’orientation', 'Demi-fond – course de durée', 'Handball – tirs, balles perdues et défense', 'Natation – Nager long']);
    await expect(d.reinitialiserDemo()).rejects.toThrow(/établissement/);
  });

  it('se verrouille et se déverrouille avec le code', async () => {
    const u = d.utilisateurCourant();
    d.deconnexion();
    expect(d.utilisateurCourant()).toBe(null);
    await expect(d.deverrouiller(u.id, 'mauvais1')).rejects.toThrow(/incorrect/);
    await d.deverrouiller(u.id, 'sauts-42');
    expect(d.utilisateurCourant().id).toBe(u.id);
  });

  it('un second compte demande le code du responsable de l’appareil', async () => {
    const admin = d.utilisateurCourant();
    d.deconnexion();
    await expect(d.creerCompteEtablissement({ nom: 'Nadia', email: 'n@college.fr', code: 'course-7', adminId: admin.id, codeAdmin: 'faux-code' })).rejects.toThrow(/incorrect/);
    const n = await d.creerCompteEtablissement({ nom: 'Nadia', email: 'n@college.fr', code: 'course-7', adminId: admin.id, codeAdmin: 'sauts-42' });
    expect(n.adminAppareil).toBe(false);
    await expect(d.changerCode(admin.id, 'pirate-99')).rejects.toThrow(/Réservé/);
    expect(d.comptesAppareil()).toHaveLength(2);
  });

  it('les données de démonstration et celles de l’établissement ne se mélangent pas', async () => {
    const c = await d.creer('Classe', { nom: '6e A', anneeScolaire: '2026-2027', niveau: '6e', enseignantId: d.utilisateurCourant().id, partageModificationIds: [], partageLectureIds: [], archivee: false });
    d.choisirMode('demo');
    expect(d.utilisateurCourant()).toBe(null);
    d.connexion('admin@demo.fr');
    const demo = (await d.lister('Classe')).map((x) => x.nom);
    expect(demo).toContain('4e B');
    expect(demo).not.toContain('6e A');
    d.choisirMode('etablissement');
    await d.deverrouiller(d.comptesAppareil().find((x) => x.nom === 'Nadia').id, 'course-7');
    expect((await d.lister('Classe')).map((x) => x.id)).toEqual([c.id]);
  });

  it('restaure dans le mode établissement une sauvegarde faite ailleurs (même e-mail)', async () => {
    d.choisirMode('demo'); d.connexion('prof@demo.fr');
    const donnees = await d.exporterTout();
    d.choisirMode('etablissement'); d.effacerDonneesEtablissement();
    await d.creerCompteEtablissement({ nom: 'Paul Durand', email: 'prof@demo.fr', code: 'relais-4x' });
    await d.restaurer(donnees);
    expect((await d.lister('Classe')).map((x) => x.nom).sort()).toEqual(['3e B', '4e B']);
    expect((await d.lister('Eleve')).length).toBeGreaterThan(20);
  });

  it('règles du code et attente après erreurs', () => {
    expect(problemeCode('12345')).toMatch(/6 caractères/);
    expect(problemeCode('111111')).toMatch(/facile/);
    expect(problemeCode('saut-en-long')).toBe(null);
    expect(attenteApresErreurs(4)).toBe(0);
    expect(attenteApresErreurs(5)).toBe(30000);
    expect(attenteApresErreurs(20)).toBe(300000);
  });
});
