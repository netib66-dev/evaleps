// Code de verrouillage du mode établissement : jamais stocké en clair.
// On garde une empreinte PBKDF2-SHA256 (sel aléatoire) dans le navigateur.

const ITERATIONS = 150000;
export const LONGUEUR_MIN = 6;
const enB64 = (o) => btoa(String.fromCharCode(...new Uint8Array(o)));
const deB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/** Message d'erreur si le code ne convient pas, sinon null. */
export function problemeCode(code) {
  const c = String(code || '');
  if (c.length < LONGUEUR_MIN) return `Le code doit faire au moins ${LONGUEUR_MIN} caractères.`;
  if (/^(\d)\1+$/.test(c) || ['123456', '1234567', '12345678', '654321', 'azerty', 'motdepasse'].includes(c.toLowerCase())) return 'Ce code est trop facile à deviner.';
  return null;
}

async function deriver(code, sel, iterations) {
  const s = globalThis.crypto.subtle;
  const cle = await s.importKey('raw', new TextEncoder().encode(String(code)), 'PBKDF2', false, ['deriveBits']);
  return s.deriveBits({ name: 'PBKDF2', salt: sel, iterations, hash: 'SHA-256' }, cle, 256);
}

export async function empreinteCode(code) {
  const sel = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return { sel: enB64(sel), iterations: ITERATIONS, hash: enB64(await deriver(code, sel, ITERATIONS)) };
}

export async function verifierCode(code, empreinte) {
  if (!empreinte) return false;
  const h = enB64(await deriver(code, deB64(empreinte.sel), empreinte.iterations));
  // comparaison à temps constant
  let diff = h.length ^ empreinte.hash.length;
  for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ (empreinte.hash.charCodeAt(i) || 0);
  return diff === 0;
}

/** Attente imposée après des erreurs : 5 essais libres, puis 30 s, 1 min, 2 min… (5 min au plus). */
export function attenteApresErreurs(n) {
  if (n < 5) return 0;
  return Math.min(30000 * 2 ** (n - 5), 300000);
}
