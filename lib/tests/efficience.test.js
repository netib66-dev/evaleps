import { describe, it, expect, afterAll } from 'vitest';
import * as d from '../accesDonnees.js';
import { referentielOrientation } from '../donneesFictives.js';
import { criteresDeCopie, efficienceClasse, nomNiveau, pointsCompetences } from '../bareme.js';
import { mesurerEfficience, pointsEfficience, reglagesEfficience } from '../efficience.js';
import { calculerResultats } from '../resultats.js';
import { lignesCourse, texteCsv } from '../exports.js';
import { creerEvaluation, changerStatut, dupliquerActivite, referentielComplet } from '../serviceReferentiel.js';
import { recalculerEvaluation, reglerEpreuve, verrouillerNotes } from '../serviceResultats.js';
import { criteresPourSaisie } from '../modeEleve.js';

const ref = referentielOrientation('u1', '2026-12-24T08:00:00Z', 'c1');
const evaluation = (epreuve = {}, champs = {}) => ({ ...ref.Evaluation[0], id: 'ev', epreuve, ...champs });
const eleves = [{ id: 'a', nom: 'Alix', prenom: 'A', sexe: 'F' }, { id: 'b', nom: 'Bo', prenom: 'B', sexe: 'M' }, { id: 'c', nom: 'Cy', prenom: 'C', sexe: 'F' }, { id: 'e', nom: 'Eo', prenom: 'E', sexe: 'M' }];
const course = (eleveId, balises, minutes) => [{ eleveId, critereId: 'cr_co_validees', valeur: balises, essai: 1 }, { eleveId, critereId: 'cr_co_temps', valeur: minutes * 60, essai: 1 }];
const niveau = (eleveId, critereId, points) => {
  const k = criteresDeCopie(ref.Evaluation[0].copieCriteres).find((x) => x.id === critereId);
  return { eleveId, critereId, essai: 1, valeur: k.bareme.niveaux.findIndex((n) => n.points === points) };
};
// Ratios : a 12/25 = 0,48 ; b 15/25 = 0,60 (record) ; c 6/30 = 0,20.
const observations = [...course('a', 12, 25), ...course('b', 15, 25), ...course('c', 6, 30)];
const points = (epreuve, obs = observations, groupes) => {
  const r = efficienceClasse(evaluation(epreuve), eleves, obs, groupes);
  return Object.fromEntries(Object.entries(r.parEleve).map(([id, m]) => [id, m.points]));
};

describe('efficience : balises par minute', () => {
  it('compare chaque élève au meilleur ratio de la classe', () => {
    const r = efficienceClasse(evaluation(), eleves, observations);
    expect(r.parEleve.a.ratio).toBeCloseTo(0.48, 6);
    expect(r.parCle.classe).toMatchObject({ eleveId: 'b', ratio: 0.6 });
    expect([...r.detenteurs]).toEqual(['b']);
    expect(points()).toEqual({ a: 4, b: 5, c: 1.5 }); // 4 ; 5 ; 1,67 arrondi au demi
    expect(points({ pas: 0.25 })).toEqual({ a: 4, b: 5, c: 1.75 });
  });
  it('compare par sexe, par groupe ou à un ratio fixé', () => {
    expect(points({ reference: 'sexe' })).toEqual({ a: 5, b: 5, c: 2 });
    const groupes = [{ id: 'g0', usage: 'Ateliers', eleveIds: ['a', 'b', 'c'] }, { id: 'g1', usage: 'VMA', eleveIds: ['c'] }, { id: 'g2', usage: 'VMA', eleveIds: ['a', 'b'] }];
    expect(points({ reference: 'groupe', usageGroupes: 'VMA' }, observations, groupes)).toEqual({ a: 4, b: 5, c: 5 });
    expect(points({ reference: 'manuel', ratioMax: 0.5 })).toEqual({ a: 5, b: 5, c: 2 }); // jamais plus de 5
  });
  it('en cas de retard, réduit le ratio ou plafonne la note', () => {
    const decote = reglagesEfficience(evaluation().copieCriteres.competences[2], evaluation());
    const m = mesurerEfficience(33, 33 * 60, decote);
    expect(m).toMatchObject({ retardSec: 180, minutesRetard: 3, ratio: 1 });
    expect(m.ratioRetenu).toBeCloseTo(0.9, 6);
    const obs = [...course('a', 15, 25), ...course('b', 33, 33)]; // b : ratio 1, mais 3 min de retard
    expect(points({ retard: 'plafond', plafond: 2 }, obs)).toEqual({ a: 3, b: 2 });
    expect(points({ limite: 0 }, obs)).toEqual({ a: 3, b: 5 }); // sans limite, pas de retard
    expect(mesurerEfficience(5, 70 * 60, decote).ratioRetenu).toBe(0);
  });
  it('ne note pas une saisie incomplète et donne 0 sans balise', () => {
    expect(points({}, [...course('a', 0, 25), ...course('b', 15, 25), course('c', 4, 20)[0]])).toEqual({ a: 0, b: 5 });
    expect(points({}, course('a', 0, 25))).toEqual({ a: 0 });
    expect(mesurerEfficience(5, 0, { limite: 30 })).toBe(null);
    expect(pointsEfficience(null, 1, {})).toBe(null);
  });
  it('signale un record très court et peut exiger un minimum de balises', () => {
    const obs = [...course('a', 12, 25), ...course('b', 15, 25), ...course('c', 10, 25), ...course('e', 1, 1)];
    expect(efficienceClasse(evaluation(), eleves, obs).douteux.map((r) => r.eleveId)).toEqual(['e']);
    expect(points({}, obs).b).toBe(3);
    expect(points({ minBalises: 5 }, obs)).toEqual({ a: 4, b: 5, c: 3.5, e: 5 });
    expect(efficienceClasse(evaluation({ minBalises: 5 }), eleves, obs).douteux).toEqual([]);
  });
});

describe('note sur 20 et bilan', () => {
  const obs = [...observations, niveau('a', 'cr_co_technique', 5.5), niveau('a', 'cr_co_strategie', 4.5), niveau('a', 'cr_co_citoyen', 2.5), niveau('b', 'cr_co_technique', 6), niveau('b', 'cr_co_strategie', 6), niveau('b', 'cr_co_citoyen', 3)];
  const res = calculerResultats(evaluation(), eleves, obs);
  const de = (id) => res.find((r) => r.eleveId === id);
  it('additionne exactement les points des quatre compétences', () => {
    expect(de('a').note).toBe(16.5); // 5,5 + 4,5 + 4 + 2,5
    expect(de('b').note).toBe(20);
    expect(Object.values(pointsCompetences(evaluation(), de('a'))).map((p) => p.points)).toEqual([5.5, 4.5, 4, 2.5]);
    expect(de('c')).toMatchObject({ note: null, motif: 'Moins de 50 % des critères observés' });
  });
  it('vérifie toutes les combinaisons de points : la note est leur somme', () => {
    const ev = evaluation();
    const base = course('b', 15, 25);
    for (const t of [0, 0.5, 1.5, 2.5, 3.5, 4, 5, 5.5, 6]) for (const s of [0, 1, 1.5, 3, 4.5, 5.5]) for (const c of [0, 0.5, 1.5, 2.5, 3]) {
      const l = calculerResultats(ev, eleves, [...base, niveau('b', 'cr_co_technique', t), niveau('b', 'cr_co_strategie', s), niveau('b', 'cr_co_citoyen', c)]);
      expect(l.find((r) => r.eleveId === 'b').note).toBe(t + s + c + 5);
    }
  });
  it('garde le niveau choisi par l’enseignant, pas un pourcentage converti', () => {
    const r = calculerResultats(evaluation(), eleves, [...obs, niveau('c', 'cr_co_technique', 1.5), niveau('c', 'cr_co_strategie', 4), niveau('c', 'cr_co_citoyen', 1.5)]).find((x) => x.eleveId === 'c');
    const nom = (id) => nomNiveau(evaluation(), r.scoresCompetences[id].niveau).slice(0, 2);
    expect(['cp_co_technique', 'cp_co_strategie', 'cp_co_citoyen'].map(nom)).toEqual(['N1', 'N3', 'N2']);
  });
  it('exporte temps, balises, ratio et points, lisibles par Excel en français', () => {
    const l = lignesCourse(evaluation(), eleves, res, obs);
    expect(l[0]).toEqual(['Nom', 'Prénom', 'Temps', 'Balises', 'Ratio (bal/min)', 'Technique et lecture de carte /6', 'Stratégie et gestion des ressources /6', 'Efficience (balises par minute) /5', 'Sécurité et citoyenneté /3', 'Note /20', 'Niveau global']);
    expect(l[1]).toEqual(['Alix', 'A', '25:00', 12, 0.48, 5.5, 4.5, 4, 2.5, 16.5, 'N4 Très bonne maîtrise']);
    expect(texteCsv([['a;b', 0.48], ['=1+1', 'dit "oui"']])).toBe('\uFEFF"a;b";0,48\r\n\'=1+1;"dit ""oui"""\r\n');
  });
  it('en mode élève, les tablettes reçoivent les niveaux sans les points', () => {
    const k = criteresPourSaisie(evaluation().copieCriteres).competences.flatMap((c) => c.criteres).find((x) => x.id === 'cr_co_technique');
    expect(k.bareme.niveaux[12]).toEqual({ libelle: 'N4', maitrise: 4 });
  });
});

describe('dans l’application', () => {
  afterAll(() => d.deconnexion());
  const demarrer = async () => { d.choisirMode('demo'); d.connexion('admin@demo.fr'); await d.reinitialiserDemo(); d.connexion('prof@demo.fr'); };
  it('un nouveau record recalcule les autres élèves, sauf les notes verrouillées', async () => {
    await demarrer();
    const ev = await creerEvaluation({ activiteId: 'act_co', classeId: 'cl_4b', nom: 'CO', dateDebut: '2026-12-24', dateFin: '2026-12-24' });
    await changerStatut(ev.id, 'en_cours');
    const [a, b] = await d.lister('Eleve', { classeId: 'cl_4b', actif: true });
    const saisir = async (e, liste) => { for (const o of liste) await d.creer('Observation', { ...o, evaluationId: ev.id, eleveId: e.id }); };
    const efficience = async (e) => (await d.lister('Resultat', { evaluationId: ev.id, eleveId: e.id }))[0]?.scoresCompetences.cp_co_efficience.pourcentage;
    const { recalculerResultatEleve } = await import('../serviceResultats.js');
    await saisir(a, course('', 10, 25)); await recalculerResultatEleve(ev.id, a.id);
    expect(await efficience(a)).toBe(100);
    await saisir(b, course('', 20, 25)); await recalculerResultatEleve(ev.id, b.id);
    expect([await efficience(a), await efficience(b)]).toEqual([50, 100]);
    expect(await d.lister('Resultat', { evaluationId: ev.id })).toHaveLength(2);
    await reglerEpreuve(ev.id, { reference: 'manuel', ratioMax: 0.4 });
    expect(await efficience(a)).toBe(100);
    await verrouillerNotes(ev.id, true);
    await reglerEpreuve(ev.id, { reference: 'classe' }); await recalculerEvaluation(ev.id);
    expect(await efficience(a)).toBe(100);
  });
  it('une copie de l’activité garde son calcul d’efficience', async () => {
    await demarrer();
    const r = await referentielComplet((await dupliquerActivite('act_co')).id);
    const c = r.competences.find((x) => x.efficience);
    expect(r.criteres.filter((k) => k.competenceId === c.id).map((k) => k.id).sort()).toEqual([c.efficience.balises, c.efficience.temps].sort());
  });
  const ancienne = (champs = {}) => ({
    Activite: { act_co: { id: 'act_co', nom: 'Course d’orientation', enseignantId: 'u', description: 'ancienne' } },
    Competence: Object.fromEntries(['balises', 'carte', 'roles', 'securite'].map((n) => [`cp_co_${n}`, { id: `cp_co_${n}`, activiteId: 'act_co', nom: n }])),
    Critere: Object.fromEntries([['balises', 'balises'], ['carte', 'carte'], ['itineraire', 'carte'], ['retard', 'securite'], ['consignes', 'securite'], ['equipe', 'roles']].map(([n, c]) => [`cr_co_${n}`, { id: `cr_co_${n}`, competenceId: `cp_co_${c}` }])),
    Evaluation: { ev_co: { id: 'ev_co', statut: 'brouillon', copieCriteres: { ancien: true } }, ev_x: { id: 'ev_x', activiteId: 'act_co', statut: 'en_cours', copieCriteres: { ancien: true } } },
    Observation: {}, ...champs,
  });
  it('remplace une fois l’ancien barème, sans toucher aux évaluations de l’enseignant', () => {
    const b = ancienne();
    expect(d.mettreAJourOrientation(b)).toBe(true);
    expect(Object.keys(b.Competence).sort()).toEqual(['cp_co_citoyen', 'cp_co_efficience', 'cp_co_strategie', 'cp_co_technique']);
    expect(Object.keys(b.Critere)).toHaveLength(5);
    expect(b.Evaluation.ev_x.copieCriteres).toEqual({ ancien: true });
    expect(b.Evaluation.ev_co.copieCriteres.competences).toHaveLength(4);
    expect(d.mettreAJourOrientation(b)).toBe(false);
    expect(d.mettreAJourOrientation({ ...ancienne(), Activite: {} })).toBe(false);
  });
  it('garde une activité modifiée et ajoute la nouvelle grille à côté', () => {
    const b = ancienne();
    b.Critere.cr_co_carte.modifieLe = '2026-12-24';
    b.Critere.cr_perso = { id: 'cr_perso', competenceId: 'cp_co_carte' };
    d.mettreAJourOrientation(b);
    expect(b.Critere.cr_perso).toBeTruthy();
    expect(b.Competence.cp_co_balises.activiteId).toBe('act_co');
    expect(b.Competence.cp_co_technique.activiteId).toBe('act_co_score');
    expect(b.Activite.act_co_score.nom).toMatch(/course au score/);
    expect(b.Evaluation.ev_co.copieCriteres).toEqual({ ancien: true });
  });
});
