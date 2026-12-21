import { describe, it, expect } from 'vitest';
import { pointsDepuisValeur, pointsCritere, scoreCompetence, noteFinale, niveauDepuisPourcentage, pointsMaxCritere, figerReferentiel, repartitionPoids } from '../bareme.js';
import { arrondirAuPas } from '../arrondi.js';

const temps = {
  id: 't', typeSaisie: 'temps', sens: 'plus_bas', poids: 1, nbEssais: 1, essaiRetenu: 'meilleur',
  bareme: {
    mode: 'paliers',
    paliers: [{ de: 0, a: 240, points: 8 }, { de: 240.01, a: 300, points: 4 }, { de: 300.01, a: 3600, points: 0 }],
    paliersF: [{ de: 0, a: 270, points: 8 }, { de: 270.01, a: 330, points: 4 }, { de: 330.01, a: 3600, points: 0 }],
  },
};
const lineaire = { id: 'l', typeSaisie: 'nombre', sens: 'plus_bas', poids: 1, nbEssais: 3, essaiRetenu: 'meilleur', bareme: { mode: 'lineaire', min: 30, max: 0, pointsMax: 4 } };
const echelle = { id: 'e', typeSaisie: 'echelle', poids: 1, bareme: { niveaux: [{ libelle: 'A', points: 0 }, { libelle: 'B', points: 1 }, { libelle: 'C', points: 2 }, { libelle: 'D', points: 3 }] } };
const caseC = { id: 'c', typeSaisie: 'case', poids: 1, bareme: { points: 2 } };
const texte = { id: 'x', typeSaisie: 'texte', poids: 1, bareme: {} };
const obs = (critereId, valeur, essai = 1, saisieLe = '2026-01-01T10:00:00Z') => ({ critereId, valeur, essai, saisieLe });

const evaluation = (extra = {}) => ({
  id: 'ev', noteMax: 20, pasArrondi: 0.5, baremesSexues: false,
  copieCriteres: { competences: [
    { id: 'c1', poids: 2, criteres: [temps, lineaire] },
    { id: 'c2', poids: 1, criteres: [echelle, caseC, texte] },
  ] },
  ...extra,
});

describe('pointsDepuisValeur', () => {
  it('temps « plus bas = mieux » : un temps plus court rapporte plus', () => {
    expect(pointsDepuisValeur(temps, 230, 'M')).toBe(8);
    expect(pointsDepuisValeur(temps, 260, 'M')).toBe(4);
    expect(pointsDepuisValeur(temps, 400, 'M')).toBe(0);
  });
  it('barème filles appliqué seulement si baremesSexues', () => {
    expect(pointsDepuisValeur(temps, 260, 'F', true)).toBe(8);
    expect(pointsDepuisValeur(temps, 260, 'F', false)).toBe(4);
  });
  it('valeur hors du tableau de paliers : palier le plus proche', () => {
    expect(pointsDepuisValeur(temps, 5000, 'M')).toBe(0);
  });
  it('linéaire inversé (0 point à 30 s, 4 points à 0 s), borné', () => {
    expect(pointsDepuisValeur(lineaire, 15)).toBe(2);
    expect(pointsDepuisValeur(lineaire, 0)).toBe(4);
    expect(pointsDepuisValeur(lineaire, 45)).toBe(0);
    expect(pointsDepuisValeur(lineaire, -5)).toBe(4);
  });
  it('case à cocher et échelle', () => {
    expect(pointsDepuisValeur(caseC, true)).toBe(2);
    expect(pointsDepuisValeur(caseC, false)).toBe(0);
    expect(pointsDepuisValeur(echelle, 2)).toBe(2);
    expect(pointsDepuisValeur(echelle, 9)).toBeNull();
  });
});

describe('pointsCritere et essais', () => {
  it('meilleur essai selon les points (plus bas = mieux)', () => {
    const r = pointsCritere(lineaire, [obs('l', 20, 1), obs('l', 6, 2), obs('l', 12, 3)]);
    expect(r.points).toBeCloseTo(3.2);
    expect(r.valeur).toBe(6);
  });
  it('dernier essai', () => {
    const r = pointsCritere({ ...lineaire, essaiRetenu: 'dernier' }, [obs('l', 6, 1), obs('l', 15, 2)]);
    expect(r.points).toBe(2);
  });
  it('moyenne des essais', () => {
    const r = pointsCritere({ ...lineaire, essaiRetenu: 'moyenne' }, [obs('l', 0, 1), obs('l', 30, 2)]);
    expect(r.points).toBe(2);
  });
  it('une ressaisie du même essai remplace la précédente', () => {
    const r = pointsCritere(caseC, [obs('c', false, 1, '2026-01-01T10:00:00Z'), obs('c', true, 1, '2026-01-01T10:05:00Z')]);
    expect(r.points).toBe(2);
  });
  it('critère texte ou non observé : null', () => {
    expect(pointsCritere(texte, [obs('x', 'très investi')])).toBeNull();
    expect(pointsCritere(caseC, [])).toBeNull();
  });
});

describe('scoreCompetence et niveaux', () => {
  it('seuils des niveaux', () => {
    expect(niveauDepuisPourcentage(10)).toBe('Non atteint');
    expect(niveauDepuisPourcentage(25)).toBe('Partiellement');
    expect(niveauDepuisPourcentage(74.9)).toBe('Atteint');
    expect(niveauDepuisPourcentage(75)).toBe('Dépassé');
  });
  it('critère non observé exclu, pas compté zéro', () => {
    const s = scoreCompetence({ id: 'c2', criteres: [echelle, caseC, texte] }, [obs('c', true)]);
    expect(s.pourcentage).toBe(100);
    expect(s.partObservee).toBe(0.5);
  });
});

describe('noteFinale', () => {
  it('tout observé au maximum : 20/20', () => {
    const o = [obs('t', 200), obs('l', 0), obs('e', 3), obs('c', true)];
    expect(noteFinale(evaluation(), o, { sexe: 'M', aptitude: 'apte' }).note).toBe(20);
  });
  it('moyenne pondérée des compétences et arrondi au demi-point', () => {
    // c1 : temps 4/8 (poids 1) et linéaire 4/4 (poids 1) -> 75 % ; c2 : échelle 1/3 et case 0/2 -> 16,7 %
    // note = (2 × 0,75 + 1 × 0,1667) / 3 × 20 = 11,11 -> 11
    const o = [obs('t', 260), obs('l', 0), obs('e', 1), obs('c', false)];
    const r = noteFinale(evaluation(), o, { sexe: 'M' });
    expect(r.note).toBe(11);
    expect(r.scoresCompetences.c1.niveau).toBe('Dépassé');
    expect(r.scoresCompetences.c2.niveau).toBe('Non atteint');
  });
  it('moins de 50 % du poids observé : Non évaluable', () => {
    const r = noteFinale(evaluation(), [obs('e', 3)], { sexe: 'M', aptitude: 'apte' });
    expect(r.nonEvaluable).toBe(true);
    expect(r.note).toBeNull();
  });
  it('aptitude partielle : note calculée sur les seuls critères observés', () => {
    const r = noteFinale(evaluation(), [obs('l', 0), obs('e', 3)], { sexe: 'F', aptitude: 'partielle' });
    expect(r.nonEvaluable).toBe(false);
    expect(r.note).toBe(20);
  });
  it('élève inapte : Non évaluable', () => {
    expect(noteFinale(evaluation(), [obs('l', 0)], { aptitude: 'inapte' }).motif).toBe('Élève inapte');
  });
  it('barème filles utilisé quand baremesSexues est activé', () => {
    const o = [obs('t', 260), obs('l', 0), obs('e', 3), obs('c', true)];
    expect(noteFinale(evaluation({ baremesSexues: true }), o, { sexe: 'F' }).note).toBe(20);
    expect(noteFinale(evaluation({ baremesSexues: true }), o, { sexe: 'M' }).note).toBeLessThan(20);
  });
  it('noteMax et pas d’arrondi personnalisés', () => {
    const o = [obs('t', 260), obs('l', 0), obs('e', 1), obs('c', false)];
    expect(noteFinale(evaluation({ noteMax: 10, pasArrondi: 1 }), o, { sexe: 'M' }).note).toBe(6);
  });
  it('utilise la copie figée, pas le référentiel actuel', () => {
    const ev = evaluation();
    const o = [obs('c', true), obs('e', 3), obs('t', 200), obs('l', 0)];
    const avant = noteFinale(ev, o, {}).note;
    caseC.bareme.points = 2; // le référentiel peut changer ensuite…
    const copie = figerReferentiel({ id: 'a', nom: 'A' }, [{ id: 'c', nom: 'C' }], [{ ...caseC, competenceId: 'c' }]);
    caseC.bareme.points = 99;
    expect(copie.competences[0].criteres[0].bareme.points).toBe(2);
    caseC.bareme.points = 2;
    expect(noteFinale(ev, o, {}).note).toBe(avant);
  });
});

describe('outils', () => {
  it('arrondi au pas', () => {
    expect(arrondirAuPas(11.24, 0.5)).toBe(11);
    expect(arrondirAuPas(11.25, 0.5)).toBe(11.5);
    expect(arrondirAuPas(13.37, 0.25)).toBe(13.25);
  });
  it('points max et répartition des poids', () => {
    expect(pointsMaxCritere(temps)).toBe(8);
    expect(pointsMaxCritere(echelle)).toBe(3);
    expect(repartitionPoids([{ poids: 2 }, { poids: 1 }, { poids: 1 }])).toEqual([50, 25, 25]);
  });
});
