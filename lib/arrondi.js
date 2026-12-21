/** Arrondit au pas donné (0.5 -> demi-point), sans erreurs de virgule flottante. */
export function arrondirAuPas(valeur, pas = 0.5) {
  if (!Number.isFinite(valeur)) return null;
  const p = Number(pas) > 0 ? Number(pas) : 0.01;
  const r = Math.round(valeur / p) * p;
  return Math.round(r * 1000) / 1000;
}
