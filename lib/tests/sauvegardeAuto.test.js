import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLE_REPERES, creerSauvegardeAuto, doitRappeler, empreinteDonnees } from '../sauvegardeAuto.js';
import { ouvrirSauvegarde } from '../sauvegarde.js';

const MDP = 'cheval-bleu-42';
const erreur = (name) => Object.assign(new Error(name), { name });
/** Dossier du navigateur, simulé : écriture visible seulement à la fermeture, comme createWritable. */
const creerDossier = () => {
  const d = { name: 'Sauvegardes EPS', f: new Map(), droit: 'granted', panne: null, ecritures: 0,
    queryPermission: async () => d.droit, requestPermission: async () => { d.droit = d.reponse || 'granted'; return d.droit; },
    getFileHandle: async (nom, { create } = {}) => {
      if (d.panne === 'debranche') throw erreur('NotFoundError');
      if (!d.f.has(nom) && !create) throw erreur('NotFoundError');
      return { getFile: async () => new Blob([d.f.get(nom) || '']),
        createWritable: async () => { let t = ''; return { write: async (x) => { if (d.panne === 'plein') throw erreur('QuotaExceededError'); t += x; }, abort: async () => {}, close: async () => { d.f.set(nom, t); d.ecritures += 1; } }; } };
    } };
  return d;
};
let dossier; let donnees; let maintenant; let reglages; let ctx; let valeurs; let options;
const nouvelle = () => creerSauvegardeAuto({ contexte: () => ctx, exporter: async () => structuredClone(donnees), horloge: () => maintenant, delai: 5,
  magasin: { lire: async (c) => reglages.get(c), ecrire: async (c, v) => { reglages.set(c, v); }, supprimer: async (c) => { reglages.delete(c); } },
  stockage: { getItem: (k) => valeurs.get(k) ?? null, setItem: (k, v) => valeurs.set(k, v) }, ...options });
const avancer = (jours) => { maintenant = new Date(maintenant.getTime() + jours * 864e5); };
const fichier = (fin) => [...dossier.f].find(([n]) => n.endsWith('-precedente.json') === (fin === 'precedente'))?.[1];
const ouvrir = async (texte) => (await ouvrirSauvegarde(texte, { motDePasse: MDP })).donnees;
beforeEach(() => {
  dossier = creerDossier(); reglages = new Map(); valeurs = new Map(); options = {}; maintenant = new Date(2026, 11, 1, 10);
  donnees = { Classe: [{ id: 'c1', nom: '4e B' }], Eleve: [{ id: 'e1', nom: 'Bellec' }], Journal: [] };
  ctx = { cle: 'etablissement:u1', demo: false, auteur: { id: 'u1' } };
});

describe('sauvegarde automatique dans un dossier', () => {
  it('écrit un fichier chiffré à l’activation, puis à chaque changement seulement', async () => {
    const a = nouvelle(); await a.activer(dossier, MDP);
    expect(a.etat()).toMatchObject({ active: true, statut: 'a_jour', dossier: 'Sauvegardes EPS' });
    expect(fichier()).not.toContain('Bellec');
    expect(await ouvrir(fichier())).toEqual(donnees);
    await expect(ouvrirSauvegarde(fichier(), { motDePasse: 'mauvais-mdp' })).rejects.toThrow();
    donnees.Journal.push({ id: 'j1' }); await a.verifier();
    expect(dossier.ecritures).toBe(1);
    donnees.Eleve.push({ id: 'e2', nom: 'Martin' }); a.signaler(); a.signaler();
    await vi.waitFor(() => expect(dossier.ecritures).toBe(2));
    expect((await ouvrir(fichier())).Eleve).toHaveLength(2);
  });

  it('ne garde pas le mot de passe, et la clé ne peut pas être extraite', async () => {
    const a = nouvelle(); await a.activer(dossier, MDP);
    const conf = reglages.get(ctx.cle);
    expect(conf.cle.cle.extractable).toBe(false);
    expect(JSON.stringify([conf, [...valeurs]])).not.toContain(MDP);
    await expect(nouvelle().activer(dossier, 'court')).rejects.toThrow(/court/);
  });

  it('garde la sauvegarde du jour précédent, et ne remplace jamais celle d’une autre activation', async () => {
    const a = nouvelle(); await a.activer(dossier, MDP);
    avancer(1); donnees.Eleve[0].nom = 'Changé'; await a.verifier();
    expect((await ouvrir(fichier('precedente'))).Eleve[0].nom).toBe('Bellec');
    expect((await ouvrir(fichier())).Eleve[0].nom).toBe('Changé');
    const avant = new Map(dossier.f); reglages.clear();
    await nouvelle().activer(dossier, MDP);
    expect(dossier.f.size).toBe(3);
    for (const [n, t] of avant) expect(dossier.f.get(n)).toBe(t);
  });

  it('classes disparues : demande avant de remplacer, et met l’ancienne de côté', async () => {
    const a = nouvelle(); await a.activer(dossier, MDP);
    donnees = { Classe: [], Eleve: [], Journal: [] }; await a.verifier();
    expect(a.etat().statut).toBe('vide');
    expect((await ouvrir(fichier())).Classe).toHaveLength(1);
    await a.verifier({ forcer: true });
    expect(a.etat().statut).toBe('a_jour');
    expect((await ouvrir(fichier('precedente'))).Classe).toHaveLength(1);
  });

  it('autorisation retirée ou clé USB débranchée : le dit, garde l’ancien fichier, puis repart', async () => {
    const a = nouvelle(); await a.activer(dossier, MDP); const avant = fichier();
    donnees.Eleve[0].nom = 'Changé'; dossier.droit = 'prompt'; await a.verifier();
    expect(a.etat().statut).toBe('autorisation');
    dossier.reponse = 'denied'; await expect(a.autoriser()).rejects.toThrow(/refusée/);
    for (const panne of ['debranche', 'plein']) {
      dossier.droit = 'granted'; dossier.panne = panne; await a.verifier();
      expect(a.etat().statut).toBe('erreur');
      expect(fichier()).toBe(avant);
    }
    dossier.panne = null; dossier.reponse = null; await a.autoriser();
    expect(a.etat().statut).toBe('a_jour');
    expect((await ouvrir(fichier())).Eleve[0].nom).toBe('Changé');
  });

  it('n’active rien si la première écriture échoue ; arrêter garde les fichiers', async () => {
    const a = nouvelle(); dossier.panne = 'plein';
    await expect(a.activer(dossier, MDP)).rejects.toThrow(/impossible/);
    expect(reglages.size).toBe(0);
    dossier.panne = null; await a.activer(dossier, MDP); await a.arreter();
    expect(a.etat().active).toBe(false); expect(dossier.f.size).toBe(1);
  });

  it('sépare les comptes, et n’écrit rien si le compte change pendant la lecture', async () => {
    const a = nouvelle(); await a.activer(dossier, MDP);
    ctx = { cle: 'etablissement:u2', auteur: { id: 'u2' } }; await a.verifier();
    expect(a.etat().active).toBe(false);
    ctx = { cle: 'etablissement:u1', auteur: { id: 'u1' } }; donnees.Eleve = [];
    options.exporter = async () => { ctx = null; return donnees; };
    await nouvelle().verifier();
    expect(dossier.ecritures).toBe(1);
  });
});

describe('rappel de sauvegarde', () => {
  it('au bout de 7 jours si les données ont changé, reportable au lendemain, remis à zéro par une sauvegarde', async () => {
    const a = nouvelle(); await a.verifier();
    expect(a.etat().rappel).toBe(false);
    avancer(7); await a.verifier(); expect(a.etat().rappel).toBe(true);
    await a.reporter(); expect(a.etat().rappel).toBe(false);
    avancer(1); await a.verifier(); expect(a.etat().rappel).toBe(true);
    await a.noterManuelle(donnees); expect(a.etat().rappel).toBe(false);
    avancer(30); await a.verifier(); expect(a.etat().rappel).toBe(false); // rien n'a changé
    donnees.Eleve.pop(); await a.verifier(); expect(a.etat().rappel).toBe(true);
  });

  it('ne demande pas de sauvegarder les données fictives intactes, et tient compte d’une ancienne sauvegarde manuelle', async () => {
    ctx.demo = true; const a = nouvelle(); await a.verifier(); avancer(30); await a.verifier();
    expect(a.etat().rappel).toBe(false);
    ctx = { ...ctx, cle: 'etablissement:u9', demo: false }; options.derniereManuelle = () => new Date(2026, 9, 1).toISOString();
    const b = nouvelle(); await b.verifier(); expect(b.etat().rappel).toBe(true);
    expect(valeurs.get(CLE_REPERES)).not.toContain('Bellec');
  });

  it('empreinte : indifférente à l’ordre et au journal ; aucune classe, aucun rappel', async () => {
    const d = { Eleve: [{ id: 'b' }, { id: 'a' }], Journal: [] };
    expect(await empreinteDonnees(d)).toBe(await empreinteDonnees({ Journal: [{ id: 'x' }], Eleve: [{ id: 'a' }, { id: 'b' }] }));
    expect(doitRappeler({ change: true, classes: 0, repere: { vu: '2020-01-01' }, date: maintenant })).toBe(false);
  });
});
