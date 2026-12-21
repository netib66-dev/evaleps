// Constitution de groupes aléatoires. Fonction pure : le générateur aléatoire est injectable.

function melanger(liste, aleatoire) {
  const t = [...liste];
  for (let i = t.length - 1; i > 0; i--) {
    const j = Math.floor(aleatoire() * (i + 1));
    [t[i], t[j]] = [t[j], t[i]];
  }
  return t;
}

/**
 * eleves : [{ id, sexe }]
 * options : { nbGroupes } ou { taille }, equilibrerSexe (booléen), aleatoire (fonction 0..1)
 * Renvoie un tableau de listes d'identifiants d'élèves.
 */
export function genererGroupesAleatoires(eleves, { nbGroupes, taille, equilibrerSexe = false, aleatoire = Math.random } = {}) {
  const n = eleves.length;
  if (!n) return [];
  let k = Number(nbGroupes) || 0;
  if (!k && Number(taille) > 0) k = Math.ceil(n / Number(taille));
  k = Math.max(1, Math.min(n, k || 1));
  const groupes = Array.from({ length: k }, () => []);
  let ordre;
  if (equilibrerSexe) {
    // Filles puis garçons puis non renseignés, chaque sous-liste mélangée : la distribution
    // tournante répartit chaque sexe au plus équitablement.
    ordre = ['F', 'M', 'non_renseigne'].flatMap((s) => melanger(eleves.filter((e) => (e.sexe || 'non_renseigne') === s), aleatoire));
  } else {
    ordre = melanger(eleves, aleatoire);
  }
  // Distribution tournante : les tailles de groupes diffèrent au plus de 1.
  ordre.forEach((e, i) => {
    groupes[i % k].push(e.id);
  });
  return groupes;
}

/**
 * Place un élève dans un groupe (ou dans aucun si groupeCibleId est null), en le retirant des
 * autres groupes du même usage. Renvoie uniquement les groupes modifiés : [{ id, eleveIds }].
 */
export function deplacerEleve(groupesDeLUsage, eleveId, groupeCibleId) {
  const modifies = [];
  for (const g of groupesDeLUsage) {
    const present = (g.eleveIds || []).includes(eleveId);
    const cible = g.id === groupeCibleId;
    if (present && !cible) modifies.push({ id: g.id, eleveIds: g.eleveIds.filter((id) => id !== eleveId) });
    if (!present && cible) modifies.push({ id: g.id, eleveIds: [...(g.eleveIds || []), eleveId] });
  }
  return modifies;
}
