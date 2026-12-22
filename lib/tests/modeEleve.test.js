import { describe, it, expect, beforeEach } from 'vitest';
import * as me from '../modeEleve.js';

const evaluation = { id: 'ev1', nom: 'Demi-fond', copieCriteres: { competences: [{ id: 'c1', criteres: [{ id: 'k1', typeSaisie: 'case' }, { id: 'k2', typeSaisie: 'echelle' }] }] } };
const classe = { id: 'cl1', nom: '4e B' };
const eleves = [{ id: 'e1', nom: 'Bellec', prenom: 'Zoé', actif: true, sexe: 'F', aptitude: 'apte' }, { id: 'e2', nom: 'Arnoux', prenom: 'Lucas', actif: true }, { id: 'e3', nom: 'Parti', prenom: 'Léo', actif: false }];

describe('fichier de séance', () => {
  it('ne garde que le nécessaire et ne contient pas le code en clair', async () => {
    const p = await me.creerPaquet({ evaluation, classe, eleves, code: '4821' });
    expect(p.eleves.map((e) => e.id)).toEqual(['e2', 'e1']);
    expect(Object.keys(p.eleves[0]).sort()).toEqual(['id', 'nom', 'prenom']); // pas de sexe sans barèmes filles / garçons
    expect(p.eleves.map((e) => `${e.prenom} ${e.nom}`)).toEqual(['Lucas A.', 'Zoé B.']);
    expect(JSON.stringify(p)).not.toMatch(/Bellec|Arnoux/);
    expect(JSON.stringify(p)).not.toContain('4821');
    expect(await me.verifierCode(p, '4821')).toBe(true);
    expect(await me.verifierCode(p, '0000')).toBe(false);
    expect(me.lirePaquet(JSON.stringify(p)).id).toBe(p.id);
  });
  it('refuse un code invalide et un mauvais fichier', async () => {
    await expect(me.creerPaquet({ evaluation, classe, eleves, code: '12' })).rejects.toThrow();
    expect(() => me.lirePaquet('{"format":"autre"}')).toThrow();
    expect(() => me.lirePaquet('pas du json')).toThrow();
  });
});

describe('saisies sur la tablette', () => {
  beforeEach(() => me.terminer());
  it('exige un observateur, remplace une saisie et exporte', async () => {
    const p = await me.creerPaquet({ evaluation, classe, eleves, code: '1234' });
    me.demarrer(p);
    expect(() => me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true })).toThrow();
    me.choisirObservateur('e2');
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true });
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: false });
    me.saisir({ eleveId: 'e1', critereId: 'k2', valeur: 2 });
    const f = me.exporterSaisies();
    expect(f.saisies).toHaveLength(2);
    expect(f.saisies.find((s) => s.critereId === 'k1').valeur).toBe(false);
    expect(f.saisies[0].observateurEleveId).toBe('e2');
    expect(me.lireFichierSaisies(JSON.stringify(f)).evaluationId).toBe('ev1');
    me.terminer();
    expect(me.lireEtat().paquet).toBeNull();
  });
});

describe('binôme d’observateurs sur une tablette', () => {
  beforeEach(() => me.terminer());
  const eleves4 = [...eleves, { id: 'e4', nom: 'Hamdi', prenom: 'Zoé', actif: true }];
  it('enregistre le binôme, et l’autre membre quand il observe son binôme', async () => {
    const p = await me.creerPaquet({ evaluation, classe, eleves: eleves4, code: '1234' });
    me.demarrer(p);
    me.choisirObservateur(['e1', 'e2']);
    expect(me.lireEtat().observateurId).toBe('e1+e2');
    me.saisir({ eleveId: 'e4', critereId: 'k1', valeur: true });
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true });
    me.saisir({ eleveId: 'e2', critereId: 'k1', valeur: true });
    const obs = Object.fromEntries(me.exporterSaisies().saisies.map((x) => [x.eleveId, x.observateurEleveId]));
    expect(obs).toEqual({ e4: 'e1+e2', e1: 'e2', e2: 'e1' });
    // Le QR code des saisies transporte le binôme.
    const f = me.exporterSaisies();
    const retour = me.decompacterSaisies(JSON.parse(JSON.stringify(me.compacterSaisies(f))));
    expect(retour.saisies.find((x) => x.eleveId === 'e4').observateurEleveId).toBe('e1+e2');
  });
  it('garde les deux évaluations du binôme indépendantes', async () => {
    const p = await me.creerPaquet({ evaluation, classe, eleves: eleves4, code: '1234' });
    me.demarrer(p);
    me.choisirObservateur(['e1', 'e2']);
    me.saisir({ eleveId: 'e1', critereId: 'k2', valeur: 3 });
    me.saisir({ eleveId: 'e2', critereId: 'k2', valeur: 1 });
    me.saisir({ eleveId: 'e1', critereId: 'k2', valeur: 2 }); // corriger l'un ne touche pas l'autre
    const parEleve = Object.fromEntries(me.exporterSaisies().saisies.map((x) => [x.eleveId, x.valeur]));
    expect(parEleve).toEqual({ e1: 2, e2: 1 });
  });
  it('affiche les deux noms et garde au plus deux élèves', () => {
    expect(me.nomObservateur('e1+e2', eleves)).toBe('Zoé Bellec et Lucas Arnoux');
    expect(me.nomObservateur('e1', eleves)).toBe('Zoé Bellec');
    expect(me.nomObservateur('inconnu', eleves)).toBe('');
    expect(me.observateurDeSaisie('e1', 'e1')).toBe('e1');
    me.choisirObservateur(['e1', 'e2', 'e4']);
    expect(me.idsObservateur(me.lireEtat().observateurId)).toEqual(['e1', 'e2']);
  });
  it('signale un élève de binôme choisi aussi sur une autre tablette', () => {
    const s = (o) => ({ evaluationId: 'ev1', essai: 1, valeur: true, saisieLe: '2026-01-01', ...o });
    const f = (tab, saisies) => ({ format: me.FORMAT_SAISIES, evaluationId: 'ev1', tablette: { id: tab, nom: '' }, saisies });
    const plan = me.planifierImport([
      f('t1', [s({ eleveId: 'e4', critereId: 'k1', tabletteId: 't1', observateurEleveId: 'e1+e2' })]),
      f('t2', [s({ eleveId: 'e4', critereId: 'k2', tabletteId: 't2', observateurEleveId: 'e2' })]),
    ], { evaluation, eleves: eleves4 });
    expect(plan.alertes.map((x) => x.observateurEleveId)).toEqual(['e2']);
    expect(plan.observateurs.map((o) => o.observateurEleveId)).toEqual(['e1+e2', 'e2']);
  });
});

describe('import chez l’enseignant', () => {
  const s = (o) => ({ evaluationId: 'ev1', essai: 1, valeur: true, ...o });
  const fichier = (tab, saisies) => ({ format: me.FORMAT_SAISIES, evaluationId: 'ev1', tablette: { id: tab, nom: '' }, saisies });
  it('garde la saisie la plus récente et ignore les inconnues', () => {
    const plan = me.planifierImport([
      fichier('t1', [s({ eleveId: 'e1', critereId: 'k1', saisieLe: '2026-01-01T10:00', tabletteId: 't1', observateurEleveId: 'e2' }), s({ eleveId: 'x', critereId: 'k1', saisieLe: '2026-01-01T10:00' })]),
      fichier('t2', [s({ eleveId: 'e1', critereId: 'k1', valeur: false, saisieLe: '2026-01-01T10:05', tabletteId: 't2', observateurEleveId: 'e1' })]),
    ], { evaluation, eleves, observations: [{ eleveId: 'e1', critereId: 'k2', essai: 1, saisieLe: '2026-01-02' }] });
    expect(plan.aEcrire).toHaveLength(1);
    expect(plan.aEcrire[0].valeur).toBe(false);
    expect(plan.ignorees).toBe(0);
    expect(plan.inconnues).toBe(1);
    expect(plan.alertes).toHaveLength(0);
  });
  it('n’écrase pas une observation plus récente et signale un même nom sur deux tablettes', () => {
    const plan = me.planifierImport([
      fichier('t1', [s({ eleveId: 'e1', critereId: 'k2', saisieLe: '2026-01-01', tabletteId: 't1', observateurEleveId: 'e2' })]),
      fichier('t2', [s({ eleveId: 'e2', critereId: 'k1', saisieLe: '2026-01-01', tabletteId: 't2', observateurEleveId: 'e2' })]),
      { ...fichier('t3', [s({ eleveId: 'e1', critereId: 'k1' })]), evaluationId: 'autre' },
    ], { evaluation, eleves, observations: [{ eleveId: 'e1', critereId: 'k2', essai: 1, saisieLe: '2026-01-02' }] });
    expect(plan.aEcrire.map((x) => x.eleveId)).toEqual(['e2']);
    expect(plan.alertes[0]).toMatchObject({ type: 'meme_nom_plusieurs_tablettes', observateurEleveId: 'e2' });
    expect(plan.autreEvaluation).toBe(1);
  });
  it('exclut les observations douteuses du calcul', () => {
    expect(me.observationsValides([{ id: 1 }, { id: 2, douteuse: true }])).toEqual([{ id: 1 }]);
  });
});

describe('Barèmes chiffrés sur la tablette', () => {
  it('plie les paliers réguliers en suites et les déplie à l’identique', async () => {
    const { paliersVitesse, genererDonneesDemo } = await import('../donneesFictives.js');
    for (const plancher of [3, 4.5, 6.5, 9]) {
      const paliers = paliersVitesse(plancher);
      const plie = me.plierPaliers(paliers);
      expect(plie.length).toBeLessThanOrEqual(3);
      expect(me.deplierPaliers(plie)).toEqual(paliers);
    }
    const irreguliers = [{ de: 0, a: 5, points: 1 }, { de: 6, a: 7, points: 2 }, { de: 8, a: 100, points: 5 }];
    expect(me.deplierPaliers(me.plierPaliers(irreguliers))).toEqual(irreguliers);
    // Évaluation de demi-fond (barèmes filles / garçons) : sexe transmis, note identique sur la tablette, QR code lisible.
    const d = genererDonneesDemo(new Date('2026-12-20T10:00:00Z'));
    const ev = d.Evaluation.find((e) => e.id === 'ev_fin');
    const p = await me.creerPaquet({ evaluation: ev, classe: d.Classe[0], eleves: d.Eleve.filter((e) => e.classeId === 'cl_4b'), code: '1357' });
    expect(p.eleves.every((e) => ['F', 'M'].includes(e.sexe))).toBe(true);
    expect(p.evaluation.baremesSexues).toBe(true);
    const { pointsDepuisValeur, criteresDeCopie } = await import('../bareme.js');
    const tablette = criteresDeCopie(me.deplierBaremes(p.evaluation.copieCriteres)).find((k) => k.id === 'cr_df_6');
    const original = criteresDeCopie(ev.copieCriteres).find((k) => k.id === 'cr_df_6');
    for (const v of [4, 8.3, 10.5, 12.4, 15]) for (const sexe of ['F', 'M']) expect(pointsDepuisValeur(tablette, v, sexe, true)).toBe(pointsDepuisValeur(original, v, sexe, true));
    expect((await me.adresseSeance(p, 'https://netib66-dev.github.io/evaleps/')).length).toBeLessThan(me.TAILLE_MAX_QR);
  });
});

describe('QR code de séance', () => {
  it('allège les critères et fait l’aller-retour par l’adresse', async () => {
    const ev = { ...evaluation, copieCriteres: { activite: { nom: 'Demi-fond' }, competences: [{ id: 'c1', nom: 'C1', poids: 2, criteres: [{ id: 'k1', libelle: 'Allure', typeSaisie: 'echelle', poids: 3, bareme: { niveaux: [{ libelle: 'Non atteint', points: 0 }, { libelle: 'Atteint', points: 4 }] } }] }] } };
    const p = await me.creerPaquet({ evaluation: ev, classe, eleves, code: '9876' });
    const k = p.evaluation.copieCriteres.competences[0].criteres[0];
    expect(k.bareme.niveaux).toEqual([{ libelle: 'Non atteint' }, { libelle: 'Atteint' }]);
    // Critère « écart » : la tablette reçoit les critères de référence et le barème de l'écart (points affichés).
    const kEcart = me.criteresPourSaisie({ competences: [{ id: 'c', nom: 'C', criteres: [{ id: 'p', libelle: 'Vitesse projetée', typeSaisie: 'nombre', unite: 'km/h', bareme: { mode: 'paliers', ecartAvec: ['v6', 'v9'], paliers: [{ de: 0, a: 0.49, points: 5 }], paliersF: [{ de: 0, a: 1, points: 1 }] } }] }] }).competences[0].criteres[0];
    expect(me.deplierBaremes({ competences: [{ criteres: [kEcart] }] }).competences[0].criteres[0].bareme)
      .toEqual({ ecartAvec: ['v6', 'v9'], mode: 'paliers', paliers: [{ de: 0, a: 0.49, points: 5 }], paliersF: [{ de: 0, a: 1, points: 1 }] });
    expect(JSON.stringify(p)).not.toMatch(/points|poids/);
    const adresse = await me.adresseSeance(p, 'https://exemple.fr/evaleps/');
    expect(adresse.startsWith('https://exemple.fr/evaleps/#/seance/')).toBe(true);
    expect(adresse).toMatch(/^[A-Za-z0-9:/.#_-]+$/);
    const retour = await me.decoderPaquet(adresse.split(me.PREFIXE_ADRESSE)[1]);
    expect(retour).toEqual(p);
    expect(await me.verifierCode(retour, '9876')).toBe(true);
    await expect(me.decoderPaquet('nimportequoi')).rejects.toThrow();
  });
});

describe('retour des saisies par QR code', () => {
  const fichier = (n) => ({
    format: me.FORMAT_SAISIES, version: 1, seanceId: 's1', evaluationId: 'ev1', classe: '4e B', tablette: { id: 'tab_1', nom: 'Tablette 1' }, exporteLe: '2026-03-01T10:30:00.000Z',
    saisies: Array.from({ length: n }, (_, i) => ({ idClient: 'x', evaluationId: 'ev1', eleveId: `el_cl_4b_${i % 24}`, critereId: `cr_${i % 4}`, essai: 1, valeur: i % 3 === 0 ? true : i % 3 === 1 ? 2 : 255.5, saisieLe: new Date(Date.UTC(2026, 2, 1, 10, 0, i)).toISOString(), observateurEleveId: 'el_cl_4b_3', tabletteId: 'tab_1' })),
  });
  it('fait l’aller-retour en un seul QR code pour une petite tablette', async () => {
    const f = fichier(12);
    const parties = await me.encoderSaisiesQr(f);
    expect(parties).toHaveLength(1);
    const a = me.creerAssembleur();
    const r = await a.ajouter(parties[0]);
    expect(r.fichier.saisies.map(({ idClient, ...s }) => s)).toEqual(f.saisies.map(({ idClient, ...s }) => s));
    expect(me.lireFichierSaisies(r.fichier).tablette.nom).toBe('Tablette 1');
  });
  it('découpe en plusieurs parties et les rassemble dans le désordre', async () => {
    const f = fichier(96);
    const parties = await me.encoderSaisiesQr(f, 300);
    expect(parties.length).toBeGreaterThan(1);
    const a = me.creerAssembleur();
    let dernier;
    for (const p of [...parties].reverse()) dernier = await a.ajouter(p);
    expect((await a.ajouter(parties[0])).nouvelle).toBe(false);
    expect(dernier.fichier.saisies).toHaveLength(96);
    expect(dernier.recues).toBe(parties.length);
  });
  it('refuse un QR code étranger', async () => {
    await expect(me.creerAssembleur().ajouter('https://exemple.fr')).rejects.toThrow();
  });
});

describe('nomsAbreges', () => {
  it('garde l’initiale, et ajoute des lettres seulement en cas d’homonymie', () => {
    const r = me.nomsAbreges([
      { id: 1, prenom: 'Zoé', nom: 'Bellec' }, { id: 2, prenom: 'Zoé', nom: 'Bonnet' },
      { id: 3, prenom: 'Zoé', nom: 'Bernard' }, { id: 4, prenom: 'Léo', nom: 'Bellec' }, { id: 5, prenom: 'Lou', nom: 'Al' },
    ]);
    expect(r.map((e) => e.nom)).toEqual(['Bel.', 'Bo.', 'Ber.', 'B.', 'A.']);
  });
});

describe('changement de séance sur une tablette', () => {
  const autreClasse = { id: 'c2', nom: '5e A' };
  it('met en attente une nouvelle séance tant que des saisies ne sont pas récupérées', async () => {
    const a = await me.creerPaquet({ evaluation, classe, eleves, code: '1111' });
    const b = await me.creerPaquet({ evaluation: { ...evaluation, id: 'ev2', nom: 'Badminton' }, classe: autreClasse, eleves, code: '2222' });
    me.terminer({ suivante: false });
    me.demarrer(a);
    me.choisirObservateur('e2');
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true });
    expect(me.saisiesNonRecuperees()).toBe(1);

    expect(me.proposerSeance(b)).toEqual({ statut: 'en_attente', restantes: 1 });
    expect(me.lireEtat().paquet.id).toBe(a.id);
    expect(me.lireEtat().saisies).toHaveLength(1);
    expect(me.lireEtat().enAttente.id).toBe(b.id);

    // L'enseignant de A récupère (QR code ou fichier) puis termine : B démarre.
    me.exporterSaisies();
    expect(me.saisiesNonRecuperees()).toBe(0);
    const tablette = me.lireEtat().tablette;
    me.terminer();
    const e = me.lireEtat();
    expect(e.paquet.id).toBe(b.id);
    expect(e.saisies).toHaveLength(0);
    expect(e.enAttente).toBeNull();
    expect(e.tablette).toEqual(tablette);
  });

  it('démarre tout de suite si tout a été récupéré (par fichier ou par wifi)', async () => {
    const a = await me.creerPaquet({ evaluation, classe, eleves, code: '1111' });
    const b = await me.creerPaquet({ evaluation: { ...evaluation, id: 'ev2' }, classe: autreClasse, eleves, code: '2222' });
    me.terminer({ suivante: false });
    me.demarrer(a);
    me.choisirObservateur('e2');
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true });
    const s = me.lireEtat().saisies[0];
    me.noterEnvoyees({ [`${s.eleveId}|${s.critereId}|${s.essai}`]: s.saisieLe });
    expect(me.proposerSeance(b).statut).toBe('demarree');
    expect(me.lireEtat().paquet.id).toBe(b.id);
  });

  it('une nouvelle séance en attente peut être ignorée, une saisie modifiée redevient à récupérer', async () => {
    const a = await me.creerPaquet({ evaluation, classe, eleves, code: '1111' });
    const b = await me.creerPaquet({ evaluation: { ...evaluation, id: 'ev2' }, classe: autreClasse, eleves, code: '2222' });
    me.terminer({ suivante: false });
    me.demarrer(a);
    me.choisirObservateur('e2');
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: true });
    me.exporterSaisies();
    await new Promise((r) => setTimeout(r, 5));
    me.saisir({ eleveId: 'e1', critereId: 'k1', valeur: false });
    expect(me.proposerSeance(b).statut).toBe('en_attente');
    me.abandonnerSeanceEnAttente();
    expect(me.lireEtat().enAttente).toBeNull();
    expect(me.lireEtat().paquet.id).toBe(a.id);
  });
});
