// Conversion des temps : stockage en secondes, affichage au format mm:ss,cc.

/** 205.4 -> "3:25,40" */
export function formaterTemps(secondes) {
  if (secondes === null || secondes === undefined || secondes === '' || Number.isNaN(Number(secondes))) return '';
  const total = Math.round(Number(secondes) * 100);
  const minutes = Math.floor(total / 6000);
  const reste = total - minutes * 6000;
  const s = Math.floor(reste / 100);
  const cc = reste % 100;
  return `${minutes}:${String(s).padStart(2, '0')},${String(cc).padStart(2, '0')}`;
}

/**
 * Accepte "3:25,40", "3:25.4", "3'25", "03:25", "205,4" ou "205.4".
 * Renvoie un nombre de secondes, ou null si la saisie est illisible.
 */
export function lireTemps(texte) {
  if (texte === null || texte === undefined) return null;
  if (typeof texte === 'number') return Number.isFinite(texte) ? texte : null;
  const t = String(texte).trim().replace(/\s/g, '').replace(/[''′]/g, ':').replace(/["″]/g, '');
  if (!t) return null;
  const m = t.match(/^(\d+):(\d{1,2})(?:[.,](\d{1,3}))?$/);
  if (m) {
    const minutes = Number(m[1]);
    const secondes = Number(m[2]);
    if (secondes >= 60) return null;
    const fraction = m[3] ? Number(`0.${m[3]}`) : 0;
    return Math.round((minutes * 60 + secondes + fraction) * 100) / 100;
  }
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
