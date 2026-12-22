import { describe, it, expect } from 'vitest';
import { lireEleves, abregerNoms, planifierImport } from '../importCsv.js';

const corr = { nom: 0, prenom: 1, classe: 2, sexe: 3, idExterne: -1 };
const lire = (lignes) => abregerNoms(lireEleves(lignes, corr).eleves);

describe('Import : ne garder que l’initiale du nom', () => {
  it('garde l’initiale seule quand elle suffit', () => {
    const e = lire([['Martin', 'Léa', '3e B', 'F'], ['Durand', 'Hugo', '3e B', 'M'], ['Moreau', 'Hugo', '3e A', 'M']]);
    expect(e.map((x) => `${x.prenom} ${x.nom}`)).toEqual(['Léa M.', 'Hugo D.', 'Hugo M.']);
  });

  it('ajoute des lettres pour deux élèves au même prénom et à la même initiale dans la classe', () => {
    const e = lire([['Martin', 'Léa', '3e B', 'F'], ['Moreau', 'Léa', '3e B', 'F'], ['Le Gall', 'Léa', '3e B', 'F'], ['Mars', 'Tom', '3e B', 'M']]);
    expect(e.map((x) => x.nom)).toEqual(['Ma.', 'Mo.', 'L.', 'M.']);
  });

  it('numérote de vrais homonymes (identifiants différents)', () => {
    const l = lireEleves([['Martin', 'Léa', '3e B', 'F', '1'], ['MARTIN', 'Léa', '3e B', 'F', '2']], { ...corr, idExterne: 4 });
    expect(abregerNoms(l.eleves).map((x) => x.nom)).toEqual(['M.1', 'M.2']);
  });

  it('n’enregistre jamais le nom complet', () => {
    const [e] = lire([['Martin', 'Léa', '3e B', 'F']]);
    const plan = planifierImport([e], [{ id: 'c1', nom: '3e B' }], []);
    expect(plan.aCreer[0]).toEqual({ nom: 'M.', prenom: 'Léa', sexe: 'F', classeId: 'c1' });
    expect(JSON.stringify(plan)).not.toContain('Martin');
  });

  it('reconnaît un élève déjà importé (nom complet ou autre abréviation) au lieu de le recréer', () => {
    const classes = [{ id: 'c1', nom: '3e B' }];
    const existants = [{ id: 'e1', nom: 'Martin', prenom: 'Léa', classeId: 'c1' }, { id: 'e2', nom: 'D.', prenom: 'Hugo', classeId: 'c1' }];
    const e = lire([['Martin', 'Léa', '3e B', 'F'], ['Moreau', 'Léa', '3e B', 'F'], ['Durand', 'Hugo', '3e B', 'M']]);
    const plan = planifierImport(e, classes, existants);
    expect(plan.aMettreAJour).toEqual([
      { id: 'e1', donnees: { nom: 'Ma.', prenom: 'Léa', sexe: 'F', classeId: 'c1' } },
      { id: 'e2', donnees: { nom: 'D.', prenom: 'Hugo', sexe: 'M', classeId: 'c1' } },
    ]);
    expect(plan.aCreer).toEqual([{ nom: 'Mo.', prenom: 'Léa', sexe: 'F', classeId: 'c1' }]);
  });
});
