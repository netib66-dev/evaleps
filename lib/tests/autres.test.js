import { describe, it, expect } from 'vitest';
import { resume, histogramme, tauxReussiteParCompetence, comparerPar, progression } from '../statistiques.js';
import { decoderOctets, detecterSeparateur, analyserCsv, proposerCorrespondance, lireEleves, planifierImport, normaliserSexe, classesDuFichier } from '../importCsv.js';
import { autorise, accesClasse } from '../droits.js';
import { genererGroupesAleatoires } from '../groupes.js';
import { formaterTemps, lireTemps } from '../temps.js';
import { tauxCompletion } from '../resultats.js';
import { genererDonneesDemo } from '../donneesFictives.js';

describe('statistiques', () => {
  it('résumé', () => {
    expect(resume([10, 12, 14, 16])).toEqual({ effectif: 4, moyenne: 13, mediane: 13, ecartType: 2.24, min: 10, max: 16 });
    expect(resume([]).moyenne).toBeNull();
  });
  it('histogramme', () => {
    const h = histogramme([0, 3.5, 4, 19, 20], 20, 5);
    expect(h.map((t) => t.effectif)).toEqual([2, 1, 0, 0, 2]);
  });
  it('taux de réussite et comparaison', () => {
    const r = [
      { eleveId: 'a', note: 12, scoresCompetences: { c: { niveau: 'Atteint' } } },
      { eleveId: 'b', note: 8, scoresCompetences: { c: { niveau: 'Partiellement' } } },
      { eleveId: 'c', note: null, scoresCompetences: {} },
    ];
    expect(tauxReussiteParCompetence(r, [{ id: 'c', nom: 'C' }])[0].taux).toBe(50);
    expect(comparerPar(r, (id) => (id === 'a' ? 'F' : 'M')).map((x) => x.moyenne)).toEqual([12, 8]);
    expect(progression([{ eleveId: 'a', note: 10 }], [{ eleveId: 'a', note: 12.5 }])[0].ecart).toBe(2.5);
  });
});

describe('import CSV', () => {
  it('décode le Windows-1252', () => {
    const octets = new Uint8Array([0x50, 0x72, 0xe9, 0x6e, 0x6f, 0x6d]); // « Prénom » en Windows-1252
    expect(decoderOctets(octets)).toEqual({ texte: 'Prénom', encodage: 'Windows-1252' });
    expect(decoderOctets(new TextEncoder().encode('\ufeffPrénom')).texte).toBe('Prénom');
  });
  it('détecte le séparateur et gère les guillemets', () => {
    const texte = 'NOM;Prénom;Division\n"DE LA TOUR; fils";Éloïse;4e B\nMARTIN;Léo;4e B';
    expect(detecterSeparateur(texte)).toBe(';');
    expect(analyserCsv(texte, ';')[1]).toEqual(['DE LA TOUR; fils', 'Éloïse', '4e B']);
    expect(detecterSeparateur('a\tb\tc\n1\t2\t3')).toBe('\t');
  });
  it('propose la correspondance des colonnes', () => {
    expect(proposerCorrespondance(['N° national', 'NOM', 'Prénom', 'Sexe', 'Adresse', 'Division']))
      .toEqual({ nom: 1, prenom: 2, classe: 5, sexe: 3, idExterne: 0 });
    expect(proposerCorrespondance(['Nom de famille', 'Prénom 1', 'Classe']).nom).toBe(0);
  });
  it('anomalies, doublons et mise à jour sans duplication', () => {
    const lignes = [['MARTIN', 'Léo', '4e B', 'G'], ['', 'X', '4e B', 'F'], ['MARTIN', 'Léo', '4e B', 'G'], ['DURAND', 'Zoé', '5e C', 'F']];
    const { eleves, anomalies } = lireEleves(lignes, { nom: 0, prenom: 1, classe: 2, sexe: 3, idExterne: -1 });
    expect(eleves).toHaveLength(2);
    expect(anomalies.map((a) => a.type)).toEqual(['nom_vide', 'doublon']);
    expect(classesDuFichier(eleves)).toEqual(['4e B', '5e C']);
    const plan = planifierImport(eleves, [{ id: 'c1', nom: '4E B' }], [{ id: 'e1', nom: 'Martin', prenom: 'LEO', classeId: 'c1' }]);
    expect(plan.aMettreAJour).toHaveLength(1);
    expect(plan.aCreer).toHaveLength(0);
    expect(plan.ignores[0].raison).toMatch(/Classe inconnue/);
    expect(normaliserSexe('Féminin')).toBe('F');
  });
});

describe('droits', () => {
  const d = genererDonneesDemo(new Date('2026-12-20T10:00:00Z'));
  const index = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Object.fromEntries(v.map((x) => [x.id, x]))]));
  const trouver = (e, id) => index[e]?.[id] ?? null;
  const u = (id) => index.Utilisateur[id];
  const eleve = d.Eleve[0];
  const obs = d.Observation[0];
  it('enseignant propriétaire, collègue en lecture, consultation limitée', () => {
    expect(accesClasse(u('u_prof'), index.Classe.cl_4b)).toBe('proprietaire');
    expect(autorise(u('u_collegue'), 'lire', 'Eleve', eleve, trouver)).toBe(true); // 4e B partagée en lecture
    expect(autorise(u('u_collegue'), 'modifier', 'Eleve', eleve, trouver, eleve)).toBe(false);
    expect(autorise(u('u_collegue'), 'lire', 'Eleve', d.Eleve.find((e) => e.classeId === 'cl_3a'), trouver)).toBe(true);
    expect(autorise(u('u_collegue'), 'modifier', 'Eleve', d.Eleve.find((e) => e.classeId === 'cl_3a'), trouver, d.Eleve.find((e) => e.classeId === 'cl_3a'))).toBe(false);
    expect(autorise(u('u_coord'), 'lire', 'Resultat', d.Resultat[0], trouver)).toBe(true);
    expect(autorise(u('u_coord'), 'lire', 'Observation', obs, trouver)).toBe(false);
  });
  it('réattribution réservée à l’admin ; activités modèles en lecture', () => {
    const c = index.Classe.cl_4b;
    expect(autorise(u('u_prof'), 'modifier', 'Classe', { ...c, enseignantId: 'u_collegue' }, trouver, c)).toBe(false);
    expect(autorise(u('u_admin'), 'modifier', 'Classe', { ...c, enseignantId: 'u_collegue' }, trouver, c)).toBe(true);
    expect(autorise(u('u_collegue'), 'lire', 'Critere', d.Critere[0], trouver)).toBe(true);
    expect(autorise(u('u_collegue'), 'modifier', 'Critere', d.Critere[0], trouver, d.Critere[0])).toBe(false);
  });
  it('un élève ne peut pas être déplacé vers une classe non accessible', () => {
    const autre = { ...eleve, classeId: 'cl_inconnue' };
    expect(autorise(u('u_prof'), 'modifier', 'Eleve', autre, trouver, eleve)).toBe(false);
  });
});

describe('divers', () => {
  it('groupes aléatoires équilibrés', () => {
    const eleves = Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, sexe: i < 6 ? 'F' : 'M' }));
    const g = genererGroupesAleatoires(eleves, { taille: 4, equilibrerSexe: true, aleatoire: () => 0.3 });
    expect(g.map((x) => x.length)).toEqual([4, 3, 3]);
    expect(g.flat().sort()).toEqual(eleves.map((e) => e.id).sort());
    expect(g.map((x) => x.filter((id) => Number(id.slice(1)) < 6).length)).toEqual([2, 2, 2]);
  });
  it('temps mm:ss,cc', () => {
    expect(formaterTemps(205.4)).toBe('3:25,40');
    expect(lireTemps('3:25,40')).toBe(205.4);
    expect(lireTemps("3'25")).toBe(205);
    expect(lireTemps('62,5')).toBe(62.5);
    expect(lireTemps('3:75')).toBeNull();
  });
  it('taux de complétion', () => {
    expect(tauxCompletion([{ id: 'a' }, { id: 'b' }], [{ eleveId: 'a', valeur: 3 }]).taux).toBe(50);
  });
  it('jeu de démonstration : 2 classes de 24 élèves, 9 critères de demi-fond + 9 de natation + 10 de handball + 5 de course d’orientation', () => {
    const d = genererDonneesDemo(new Date('2026-12-20T10:00:00Z'));
    expect(d.Classe).toHaveLength(2);
    expect(d.Eleve).toHaveLength(48);
    expect(d.Critere.filter((c) => c.competenceId.startsWith('cp_nat'))).toHaveLength(9);
    expect(d.Critere.filter((c) => c.competenceId.startsWith('cp_df'))).toHaveLength(9);
    expect(d.Critere).toHaveLength(33);
    expect(d.Evaluation.map((e) => e.id).sort()).toEqual(['ev_co', 'ev_fin', 'ev_hb', 'ev_nat']);
    expect(d.Resultat.filter((r) => r.evaluationId === 'ev_fin' && r.note !== null).length).toBeGreaterThan(10);
  });
});

describe('suppression d’une évaluation', () => {
  it('efface l’évaluation en cours avec ses observations et ses notes, et détache les séances', async () => {
    const d = await import('../accesDonnees.js');
    const { supprimerEvaluation, contenuEvaluation } = await import('../serviceReferentiel.js');
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr');
    const ev = (await d.lister('Evaluation')).find((e) => e.statut === 'en_cours');
    expect((await contenuEvaluation(ev.id)).observations).toBeGreaterThan(0);
    const s = await d.creer('Seance', { classeId: ev.classeId, date: '2026-12-01', activiteId: '', evaluationId: ev.id, notes: '' });
    const autres = (await d.lister('Observation')).filter((o) => o.evaluationId !== ev.id).length;
    await supprimerEvaluation(ev.id);
    expect(await d.lire('Evaluation', ev.id)).toBeNull();
    expect(await d.lister('Observation', { evaluationId: ev.id })).toEqual([]);
    expect(await d.lister('Resultat', { evaluationId: ev.id })).toEqual([]);
    expect((await d.lire('Seance', s.id)).evaluationId).toBe('');
    expect((await d.lister('Observation')).length).toBe(autres);
  });
  it('est refusée à un compte en consultation', async () => {
    const d = await import('../accesDonnees.js');
    const { supprimerEvaluation } = await import('../serviceReferentiel.js');
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    const ev = (await d.lister('Evaluation'))[0];
    const consult = (await d.lister('Utilisateur')).find((x) => x.role === 'consultation');
    if (!consult) return;
    d.connexion(consult.email);
    await expect(supprimerEvaluation(ev.id)).rejects.toThrow();
  });
});

describe('barème propre à une évaluation', () => {
  it('se modifie en brouillon sans toucher à l’activité, puis se refuse une fois démarrée', async () => {
    const d = await import('../accesDonnees.js');
    const { modifierBaremeEvaluation, actualiserCopie, changerStatut } = await import('../serviceReferentiel.js');
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr');
    const ev = (await d.lister('Evaluation')).find((e) => e.statut === 'brouillon');
    const copie = JSON.parse(JSON.stringify(ev.copieCriteres));
    const k = copie.competences[0].criteres[0];
    const critereAvant = await d.lire('Critere', k.id);
    copie.competences[0].poids = 7; k.poids = 3; k.nbEssais = 2;
    await modifierBaremeEvaluation(ev.id, copie);
    const apres = await d.lire('Evaluation', ev.id);
    expect(apres.copieCriteres.competences[0].poids).toBe(7);
    expect(apres.copieCriteres.competences[0].criteres[0].poids).toBe(3);
    expect(apres.copieCriteres.competences[0].criteres[0].nbEssais).toBe(2);
    expect(apres.copieCriteres.modifiee).toBe(true);
    if (critereAvant) expect((await d.lire('Critere', k.id)).poids).toBe(critereAvant.poids);
    // structure verrouillée
    const triche = JSON.parse(JSON.stringify(apres.copieCriteres)); triche.competences[0].criteres.pop();
    await expect(modifierBaremeEvaluation(ev.id, triche)).rejects.toThrow();
    // reprendre le référentiel actuel efface la modification
    await actualiserCopie(ev.id);
    expect((await d.lire('Evaluation', ev.id)).copieCriteres.modifiee).toBeUndefined();
    // démarrée : refus
    await changerStatut(ev.id, 'en_cours');
    await expect(modifierBaremeEvaluation(ev.id, (await d.lire('Evaluation', ev.id)).copieCriteres)).rejects.toThrow();
  });
});

describe('démonstration partagée avec tous les enseignants', () => {
  it('un nouveau compte voit et peut utiliser les classes et évaluations fictives', async () => {
    const d = await import('../accesDonnees.js');
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo();
    d.connexion('nouveau.prof@demo.fr', 'Nouveau Prof');
    const evs = (await d.lister('Evaluation')).map((e) => e.nom);
    expect(evs.some((n) => /Demi-fond/.test(n))).toBe(true);
    expect((await d.lister('Classe')).map((c) => c.nom).sort()).toEqual(['3e B', '4e B']);
    const c = await d.lire('Classe', 'cl_4b');
    expect(c.partageModificationIds).toContain(d.utilisateurCourant().id);
    d.connexion('collegue@demo.fr');
    expect((await d.lister('Classe')).length).toBe(2);
    expect((await d.lire('Classe', 'cl_3a')).partageModificationIds).not.toContain('u_collegue');
  });
});

describe('suppression d’une activité', () => {
  it('efface l’activité et son référentiel, les évaluations gardent leur barème et leurs notes', async () => {
    const d = await import('../accesDonnees.js');
    const { supprimerActivite, actualiserCopie } = await import('../serviceReferentiel.js');
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr');
    const ev = await d.lire('Evaluation', 'ev_fin');
    const nbObs = (await d.lister('Observation', { evaluationId: 'ev_fin' })).length;
    const r = await supprimerActivite(ev.activiteId);
    expect(r.criteres).toBeGreaterThan(0);
    expect(await d.lire('Activite', ev.activiteId)).toBeNull();
    expect(await d.lister('Competence', { activiteId: ev.activiteId })).toEqual([]);
    const apres = await d.lire('Evaluation', 'ev_fin');
    expect(apres.copieCriteres.competences.length).toBe(ev.copieCriteres.competences.length);
    expect((await d.lister('Observation', { evaluationId: 'ev_fin' })).length).toBe(nbObs);
    await expect(actualiserCopie('ev_nat').then(() => null)).resolves.toBeNull(); // autre activité intacte
  });
  it('est refusée à un collègue qui n’en est pas l’auteur', async () => {
    const d = await import('../accesDonnees.js');
    const { supprimerActivite } = await import('../serviceReferentiel.js');
    d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('collegue@demo.fr');
    await expect(supprimerActivite('act_hb')).rejects.toThrow();
    d.connexion('admin@demo.fr');
    expect(await d.lire('Activite', 'act_hb')).not.toBeNull();
  });
});
