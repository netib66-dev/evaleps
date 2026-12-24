// Fiche d'équipe de course d'orientation lue par la caméra : disposition (en mm), lecture d'une image en niveaux
// de gris, report sur la course. Fonctions pures, testées dans lib/tests/cartonOrientation.test.js.
//
// La fiche (A5 paysage, deux par feuille A4) porte quatre carrés noirs dans les coins, un QR code (parcours et numéro d'équipe, sans nom)
// et, par balise, deux zones :
// - un motif de 3 × 3 carrés à cocher d'une croix, recopié de l'affiche de la balise : c'est lui qui remonte le résultat ;
// - une case à poinçonner avec la pince : elle prouve le passage. L'enseignant la contrôle d'un coup d'œil, ou la caméra
//   si les pinces ont été apprises sur un « carton modèle » (équipe 0) et si la fiche est posée sur un fond noir.
// L'image est analysée sur l'appareil, jamais gardée ni envoyée. Seules les positions des trous du modèle sont gardées.

import { estDehors, noterPoincon, rentrer } from './orientation.js';

const PREFIXE = 'EVCO4';

// ---------------------------------------------------------------- Disposition (partagée par le PDF et la lecture)
export const LARGEUR = 210;
export const HAUTEUR = 148.5;
export const REPERE = 7; // côté des carrés
export const REPERES = [[11, 11], [199, 11], [11, 137.5], [199, 137.5]]; // centres : haut gauche, haut droite, bas gauche, bas droite
export const QR = { x: 47, y: 59.25, cote: 30, version: 2, modules: 25 };
export const CASE = 20; // case à poinçonner
export const NB_MAX = 16;
/** Coin de la case réservé au numéro imprimé : ignoré par la lecture des trous. */
export const NUMERO = { l: 6, h: 4.2 };
export const CARRE = 4.2; // carré à cocher
export const PAS_CARRE = 5.2;
export const COTE_MOTIF = 2 * PAS_CARRE + CARRE;

const MARGE = 5.5; // du bord de la fiche à la case
const ECART = 2; // entre la case et son motif
// Seize places tout autour de la fiche, dans le sens des aiguilles d'une montre, à 29 ou 30 mm l'une de l'autre :
// six en haut, deux à droite, six en bas, deux à gauche. La case est au bord, à portée de la pince, le motif vers l'intérieur.
const PLACES = (() => {
  const cx = (i) => 32.5 + 29 * i;
  const cy = (i) => HAUTEUR / 2 + (i ? 15 : -15);
  const dedans = MARGE + CASE + ECART;
  const haut = (x) => ({ x: x - CASE / 2, y: MARGE, mx: x - COTE_MOTIF / 2, my: dedans });
  const bas = (x) => ({ x: x - CASE / 2, y: HAUTEUR - MARGE - CASE, mx: x - COTE_MOTIF / 2, my: HAUTEUR - dedans - COTE_MOTIF });
  const droite = (y) => ({ x: LARGEUR - MARGE - CASE, y: y - CASE / 2, mx: LARGEUR - dedans - COTE_MOTIF, my: y - COTE_MOTIF / 2 });
  const gauche = (y) => ({ x: MARGE, y: y - CASE / 2, mx: dedans, my: y - COTE_MOTIF / 2 });
  return [...[0, 1, 2, 3, 4, 5].map((i) => haut(cx(i))), droite(cy(0)), droite(cy(1)), ...[5, 4, 3, 2, 1, 0].map((i) => bas(cx(i))), gauche(cy(1)), gauche(cy(0))];
})();

/**
 * Par balise, dans l'ordre du parcours : coin haut gauche de la case à poinçonner (x, y) et du motif à cocher (mx, my).
 * Avec moins de seize balises, elles restent réparties sur tout le tour.
 */
export const casesCarton = (nb) => Array.from({ length: nb }, (_, i) => PLACES[Math.floor((i * PLACES.length) / nb)]);

// ---------------------------------------------------------------- Motifs des balises
// Neuf carrés, lus ligne par ligne (bit 0 = haut gauche). Tous ont quatre carrés noirs et diffèrent deux à deux d'au moins
// quatre cases : un carré oublié, en trop ou déplacé ne donne jamais le motif d'une autre balise.
export const SIGNES = [23, 58, 77, 102, 113, 153, 163, 172, 202, 212, 270, 297, 308, 323, 344, 389, 402, 480];
export const carresNoirs = (signe) => Array.from({ length: 9 }, (_, k) => ((signe >> k) & 1) === 1);

/** Donne un motif différent à chaque balise qui n'en a pas (au hasard, pour changer d'un parcours à l'autre). */
export function attribuerSignes(balises, alea = Math.random) {
  const pris = new Set();
  const gardes = balises.map((b) => { const ok = SIGNES.includes(b.signe) && !pris.has(b.signe); if (ok) pris.add(b.signe); return ok; });
  const libres = SIGNES.filter((x) => !pris.has(x)).map((x) => [alea(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  return balises.map((b, i) => (gardes[i] ? b : { ...b, signe: libres.shift() }));
}

// ---------------------------------------------------------------- Contenu du QR code
/** Message si le parcours ne peut pas servir avec des cartons, sinon null. */
export const problemeCarton = (balises = []) => (balises.length > NB_MAX ? `La fiche lue par la caméra compte ${NB_MAX} balises au plus.` : null);

/** Empreinte de la liste des balises : un carton sert à toutes les courses sur ce parcours. */
export function empreinteBalises(balises) {
  let h = 0x811c9dc5;
  for (const c of balises.map((b) => String(b.numero).trim()).join('|')) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(36).toUpperCase();
}

/** `equipe` 0 : carton modèle, à poinçonner par l'enseignant avec la bonne pince dans chaque case. */
export const texteCarton = (balises, equipe) => `${PREFIXE}:${empreinteBalises(balises)}:${equipe}:${balises.length}`;

/** null si ce QR code n'est pas celui d'un carton. */
export function lireTexteCarton(texte) {
  const m = new RegExp(`^${PREFIXE}:([0-9A-Z]{1,7}):(\\d{1,2}):(\\d{1,2})$`).exec(String(texte || ''));
  const nb = m ? Number(m[3]) : 0;
  return m && nb >= 1 && nb <= NB_MAX ? { empreinte: m[1], equipe: Number(m[2]), nb } : null;
}

// ---------------------------------------------------------------- Géométrie
/** Résout A·x = b (élimination de Gauss avec pivot) ; null si le système est dégénéré. */
function resoudre(A, b) {
  const n = b.length;
  const m = A.map((l, i) => [...l, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    if (Math.abs(m[p][c]) < 1e-9) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const f = m[i][c] / m[c][c];
      for (let k = c; k <= n; k++) m[i][k] -= f * m[c][k];
    }
  }
  return m.map((l, i) => l[n] / l[i]);
}

/** Transformation du plan du carton (mm) vers l'image (px), d'après quatre points. */
export function homographie(mm, px) {
  const A = [];
  const b = [];
  mm.forEach(([x, y], i) => {
    const [u, v] = px[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  });
  return resoudre(A, b);
}
export function projeter(h, x, y) {
  const d = h[6] * x + h[7] * y + 1;
  return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
}
/** Transformation affine au mieux (moindres carrés), sous la même forme que `homographie`. */
function affine(mm, px) {
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const bu = [0, 0, 0];
  const bv = [0, 0, 0];
  mm.forEach(([x, y], i) => {
    const l = [x, y, 1];
    for (let a = 0; a < 3; a++) { for (let c = 0; c < 3; c++) S[a][c] += l[a] * l[c]; bu[a] += l[a] * px[i][0]; bv[a] += l[a] * px[i][1]; }
  });
  const u = resoudre(S, bu);
  const v = resoudre(S, bv);
  return u && v ? [...u, ...v, 0, 0] : null;
}

const module = QR.cote / QR.modules;
/** Centres des trois grands carrés du QR code, en mm, dans l'ordre donné par le lecteur : bas gauche, haut gauche, haut droite. */
export const POINTS_QR = [[QR.x + 3.5 * module, QR.y + QR.cote - 3.5 * module], [QR.x + 3.5 * module, QR.y + 3.5 * module], [QR.x + QR.cote - 3.5 * module, QR.y + 3.5 * module]];

// ---------------------------------------------------------------- Lecture de l'image
function integrale(gris, w, h) {
  const s = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let ligne = 0;
    for (let x = 0; x < w; x++) { ligne += gris[y * w + x]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + ligne; }
  }
  return (x0, y0, x1, y1) => {
    const a = Math.max(0, x0), b = Math.max(0, y0), c = Math.min(w, x1), d = Math.min(h, y1);
    return (s[d * (w + 1) + c] - s[b * (w + 1) + c] - s[d * (w + 1) + a] + s[b * (w + 1) + a]) / Math.max(1, (c - a) * (d - b));
  };
}

/** Carrés noirs pleins de `cote` px environ, autour d'un point ; les plus proches d'abord. */
function chercherCarres(gris, w, h, moyenne, [cx, cy], cote, rayon) {
  const x0 = Math.max(0, Math.floor(cx - rayon)), x1 = Math.min(w, Math.ceil(cx + rayon));
  const y0 = Math.max(0, Math.floor(cy - rayon)), y1 = Math.min(h, Math.ceil(cy + rayon));
  const lw = x1 - x0, lh = y1 - y0;
  if (lw < cote || lh < cote) return [];
  const demi = Math.max(4, Math.round(cote * 1.5));
  const sombre = new Uint8Array(lw * lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const X = x + x0, Y = y + y0;
    if (gris[Y * w + X] < 0.68 * moyenne(X - demi, Y - demi, X + demi + 1, Y + demi + 1)) sombre[y * lw + x] = 1;
  }
  const trouves = [];
  const pile = [];
  for (let d = 0; d < sombre.length; d++) {
    if (sombre[d] !== 1) continue;
    let n = 0, sx = 0, sy = 0, a = lw, b = lh, c = 0, e = 0;
    sombre[d] = 2; pile.push(d);
    while (pile.length) {
      const p = pile.pop();
      const x = p % lw, y = (p - x) / lw;
      n++; sx += x; sy += y;
      if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y;
      if (x > 0 && sombre[p - 1] === 1) { sombre[p - 1] = 2; pile.push(p - 1); }
      if (x < lw - 1 && sombre[p + 1] === 1) { sombre[p + 1] = 2; pile.push(p + 1); }
      if (y > 0 && sombre[p - lw] === 1) { sombre[p - lw] = 2; pile.push(p - lw); }
      if (y < lh - 1 && sombre[p + lw] === 1) { sombre[p + lw] = 2; pile.push(p + lw); }
    }
    const bw = c - a + 1, bh = e - b + 1;
    const aire = n / (cote * cote);
    if (aire < 0.5 || aire > 1.8 || bw / bh > 1.9 || bh / bw > 1.9 || n / (bw * bh) < 0.46) continue;
    const X = sx / n + x0, Y = sy / n + y0;
    trouves.push({ p: [X, Y], distance: Math.hypot(X - cx, Y - cy) });
  }
  return trouves.sort((u, v) => u.distance - v.distance).slice(0, 3).map((t) => t.p);
}

const mmEnPx = (h, x, y) => { const [a, b] = projeter(h, x, y); const [c, d] = projeter(h, x + 1, y); const [e, f] = projeter(h, x, y + 1); return (Math.hypot(c - a, d - b) + Math.hypot(e - a, f - b)) / 2; };

/** Place des quatre carrés dans l'image, d'après le QR code. Renvoie l'homographie, ou null si le carton n'est pas entier dans l'image. */
export function trouverCarton(gris, w, h, pointsQr) {
  const moyenne = integrale(gris, w, h);
  const mm = [...POINTS_QR];
  const px = [...pointsQr];
  const candidats = [];
  // Du repère le plus proche du QR code au plus éloigné : chaque repère trouvé précise la position des suivants.
  for (const i of [0, 2, 1, 3]) {
    const t = affine(mm, px);
    if (!t) return null;
    const [x, y] = REPERES[i];
    const echelle = mmEnPx(t, x, y);
    const c = chercherCarres(gris, w, h, moyenne, projeter(t, x, y), REPERE * echelle, (i === 0 ? 20 : 34) * echelle);
    if (!c.length) return null;
    candidats[i] = c;
    mm.push(REPERES[i]); px.push(c[0]);
  }
  // Plusieurs carrés possibles : on garde l'ensemble qui replace le mieux le QR code.
  let meilleur = null;
  for (const a of candidats[0]) for (const b of candidats[1]) for (const c of candidats[2]) for (const d of candidats[3]) {
    const t = homographie(REPERES, [a, b, c, d]);
    if (!t) continue;
    const ecart = Math.max(...POINTS_QR.map(([x, y], i) => { const [u, v] = projeter(t, x, y); return Math.hypot(u - pointsQr[i][0], v - pointsQr[i][1]) / mmEnPx(t, x, y); }));
    if (!meilleur || ecart < meilleur.ecart) meilleur = { t, ecart };
  }
  return meilleur && meilleur.ecart < 2 ? meilleur.t : null;
}

// ---------------------------------------------------------------- Trous d'une case
const PAS = 0.15; // mm par point de la grille de lecture d'une case
const N = Math.round(CASE / PAS);
const BORD = 0.8; // mm ignorés près du trait de la case
export const ECHELLE_TROUS = 5; // px par mm : en dessous, les trous sont trop petits pour être vus
export const ECHELLE_CARRES = 2.6; // idem pour les carrés cochés

const UTILE = new Uint8Array(N * N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const X = (x + 0.5) * PAS, Y = (y + 0.5) * PAS;
  if (X > BORD && Y > BORD && X < CASE - BORD && Y < CASE - BORD && !(X < NUMERO.l && Y < NUMERO.h)) UTILE[y * N + x] = 1;
}

/** Écart de chaque point au papier qui l'entoure (moyenne sur 3,3 mm, zone utile seulement) : négatif = plus sombre. */
function ecartsAuPapier(v) {
  const L = N + 1;
  const s = new Float64Array(L * L), n = new Float64Array(L * L);
  for (let y = 0; y < N; y++) { let a = 0, b = 0; for (let x = 0; x < N; x++) { const k = y * N + x; if (UTILE[k]) { a += v[k]; b += 1; } s[(y + 1) * L + x + 1] = s[y * L + x + 1] + a; n[(y + 1) * L + x + 1] = n[y * L + x + 1] + b; } }
  const r = 11;
  const d = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x;
    if (!UTILE[k]) continue;
    const a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(N, x + r + 1), e = Math.min(N, y + r + 1);
    const aire = n[e * L + c] - n[b * L + c] - n[e * L + a] + n[b * L + a];
    const m = (s[e * L + c] - s[b * L + c] - s[e * L + a] + s[b * L + a]) / Math.max(1, aire);
    d[k] = v[k] / Math.max(1, m) - 1;
  }
  return d;
}

/** Taches d'un signe donné : centres (mm, depuis le coin de la case) et force. */
function taches(d, signe) {
  const abs = [];
  for (let k = 0; k < d.length; k += 3) if (UTILE[k]) abs.push(Math.abs(d[k]));
  abs.sort((a, b) => a - b);
  const seuil = Math.max(0.1, 6 * (abs[abs.length >> 1] || 0));
  const vu = new Uint8Array(d.length);
  const trous = [];
  const pile = [];
  for (let k0 = 0; k0 < d.length; k0++) {
    if (vu[k0] || signe * d[k0] < seuil) continue;
    let n = 0, sx = 0, sy = 0, p = 0, pic = 0, a = N, b = N, c = 0, e = 0;
    vu[k0] = 1; pile.push(k0);
    while (pile.length) {
      const k = pile.pop();
      const x = k % N, y = (k - x) / N, f = signe * d[k];
      n++; sx += x * f; sy += y * f; p += f; if (f > pic) pic = f;
      if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y;
      for (const q of [x > 0 ? k - 1 : -1, x < N - 1 ? k + 1 : -1, k - N, k + N]) if (q >= 0 && q < d.length && !vu[q] && signe * d[q] >= seuil) { vu[q] = 1; pile.push(q); }
    }
    const aire = n * PAS * PAS, l = (c - a + 1) * PAS, h = (e - b + 1) * PAS;
    // Un trou de picot est petit et rond : les traits de crayon, plis et salissures sont écartés.
    if (aire < 0.09 || aire > 3 || l > 2.2 || h > 2.2 || l / h > 2.6 || h / l > 2.6) continue;
    trous.push({ x: (sx / p + 0.5) * PAS, y: (sy / p + 0.5) * PAS, force: pic });
  }
  // Un trou nettement plus faible que les autres de la case est plutôt une saleté du papier.
  const fort = Math.max(0, ...trous.map((t) => t.force));
  return trous.filter((t) => t.force >= 0.3 * fort);
}

// Points mesurés dans un carré : zone centrale, sans le trait imprimé ni le débord d'une croix voisine.
const POINTS_CARRE = Array.from({ length: 169 }, (_, i) => [CARRE / 2 + ((i % 13) / 6 - 1) * 0.38 * CARRE, CARRE / 2 + (Math.floor(i / 13) / 6 - 1) * 0.38 * CARRE]);
const TOUR_MOTIF = Array.from({ length: 7 }, (_, i) => (i / 6) * COTE_MOTIF).flatMap((d) => [[d, -0.7], [d, COTE_MOTIF + 0.7], [-0.7, d], [COTE_MOTIF + 0.7, d]]);
// Contour imprimé des neuf carrés, et points blancs voisins (entre deux carrés) : sert à recaler le motif si le papier est courbé.
const CONTOUR = Array.from({ length: 9 }, (_, k) => [PAS_CARRE * (k % 3), PAS_CARRE * Math.floor(k / 3)]).flatMap(([x, y]) => [0.25, 0.75].flatMap((t) => {
  const d = t * CARRE, e = 0.5;
  return [[x + d, y, 0, -e], [x + d, y + CARRE, 0, e], [x, y + d, -e, 0], [x + CARRE, y + d, e, 0]];
}));
function recaler(lire, mx, my) {
  let mieux = { score: -Infinity, dx: 0, dy: 0 };
  for (let dx = -1.2; dx <= 1.21; dx += 0.2) for (let dy = -1.2; dy <= 1.21; dy += 0.2) {
    let score = -3 * CONTOUR.length * (dx * dx + dy * dy);
    for (const [x, y, ex, ey] of CONTOUR) score += lire(mx + dx + x + ex, my + dy + y + ey) - lire(mx + dx + x, my + dy + y);
    if (score > mieux.score) mieux = { score, dx, dy };
  }
  return [mx + mieux.dx, my + mieux.dy];
}

const TRAIT_MIN = 0.09; // noirceur (0 = papier, 1 = noir) à partir de laquelle il y a un trait

/**
 * Marques des motifs. Une croix couvre peu de surface : on mesure donc la part du carré couverte par le trait, et non sa
 * noirceur moyenne. Le seuil suit le crayon ou le stylo de la fiche, ce qui écarte aussi les traces de gomme.
 * Renvoie pour chaque balise { parts: [9 valeurs de 0 à 1], trace } ; `trace` : noirceur du carré le plus marqué, comparée
 * aux autres carrés du motif (l'ombre et le bruit de l'image touchent tous les carrés).
 */
function lireMarques(lire, cases) {
  const motifs = cases.map((c) => {
    const [mx, my] = recaler(lire, c.mx, c.my);
    const tour = TOUR_MOTIF.map(([a, b]) => lire(mx + a, my + b)).sort((a, b) => a - b);
    const papier = Math.max(1, tour[Math.floor(tour.length * 0.7)]);
    return Array.from({ length: 9 }, (_, k) => {
      const x = mx + PAS_CARRE * (k % 3), y = my + PAS_CARRE * Math.floor(k / 3);
      const v = POINTS_CARRE.map(([a, b]) => 1 - lire(x + a, y + b) / papier);
      return { v, force: [...v].sort((p, q) => p - q)[Math.floor(v.length * 0.9)] };
    });
  });
  const forces = motifs.flat().map((c) => c.force).filter((f) => f > TRAIT_MIN).sort((a, b) => a - b);
  const seuil = Math.max(TRAIT_MIN * 0.8, 0.45 * (forces[forces.length >> 1] || 0));
  return motifs.map((m) => ({
    parts: m.map(({ v }) => v.filter((x) => x > seuil).length / v.length),
    trace: Math.max(...m.map((c) => c.force)) - [...m].sort((a, b) => a.force - b.force)[4].force,
  }));
}

/**
 * Lit une fiche dans une image en niveaux de gris.
 * `pointsQr` : centres des carrés du QR code en px (bas gauche, haut gauche, haut droite) ; `nb` : nombre de balises ;
 * `avecTrous` : lire aussi les cases poinçonnées (demande une image plus fine et un fond noir).
 * Renvoie { marques (voir `lireMarques`), trous: [[ [x, y]… ]…] | null } (trous en mm), ou { probleme: 'cadrage' | 'loin' }.
 */
export function lireFiche(gris, w, h, pointsQr, nb, avecTrous = false) {
  const t = trouverCarton(gris, w, h, pointsQr);
  if (!t) return { probleme: 'cadrage' };
  if (mmEnPx(t, LARGEUR / 2, HAUTEUR / 2) < (avecTrous ? ECHELLE_TROUS : ECHELLE_CARRES)) return { probleme: 'loin' };
  const lire = (x, y) => {
    const [u, v] = projeter(t, x, y);
    const i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return 255;
    const a = u - i, b = v - j, k = j * w + i;
    return (gris[k] * (1 - a) + gris[k + 1] * a) * (1 - b) + (gris[k + w] * (1 - a) + gris[k + w + 1] * a) * b;
  };
  const cases = casesCarton(nb);
  const marques = lireMarques(lire, cases);
  if (!avecTrous) return { marques, trous: null };
  const parCase = cases.map((c) => {
    const v = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (UTILE[y * N + x]) v[y * N + x] = lire(c.x + (x + 0.5) * PAS, c.y + (y + 0.5) * PAS);
    const d = ecartsAuPapier(v);
    return { sombres: taches(d, -1), clairs: taches(d, 1) };
  });
  // Sur fond noir les trous sont sombres ; devant une lumière ils sont clairs. Le même sens vaut pour toute la fiche.
  const poids = (sens) => parCase.reduce((s, c) => s + c[sens].reduce((q, x) => q + x.force, 0), 0);
  const sens = poids('clairs') > 1.5 * poids('sombres') ? 'clairs' : 'sombres';
  return { marques, trous: parCase.map((c) => c[sens].map((x) => [Math.round(x.x * 100) / 100, Math.round(x.y * 100) / 100])) };
}

// ---------------------------------------------------------------- Motif coché
const COCHE = 0.15; // part du carré couverte à partir de laquelle il est coché
const VIERGE = 0.09; // en dessous : rien, ou une simple tache
/**
 * État d'un motif coché (croix ou carré noirci) : 'vide', 'juste', 'faux' (motif d'une autre balise du parcours) ou 'doute'
 * (incomplet, carré en trop, trait trop clair, gomme) : dans ce cas l'enseignant tranche.
 */
export function controlerSigne({ parts, trace }, i, signes) {
  let lu = 0;
  let incertain = false;
  parts.forEach((p, k) => { if (p >= COCHE) lu |= 1 << k; else if (p > VIERGE) incertain = true; });
  // Rien de net, mais un trait clair est visible : on ne compte pas la balise comme non trouvée sans le dire.
  if (!lu) return incertain || trace > 0.07 ? 'doute' : 'vide';
  if (incertain) return 'doute';
  if (lu === signes[i]) return 'juste';
  return signes.includes(lu) ? 'faux' : 'doute';
}

/**
 * Réunit le motif coché et la case poinçonnée. 'poincon' : bon motif, mais poinçon absent, différent ou illisible ;
 * le passage n'est pas prouvé, l'enseignant regarde la case.
 */
export function combinerPassage(signe, poincon, nbTrous) {
  if (signe === 'juste') return poincon === 'juste' ? 'juste' : 'poincon';
  if (signe === 'doute') return 'doute';
  // Rien ou un autre motif coché, mais la case porte bien des trous de pince : à regarder.
  if (poincon === 'juste') return 'doute';
  return signe === 'vide' && nbTrous >= 4 ? 'doute' : signe;
}

// ---------------------------------------------------------------- Comparaison des trous de pince
const TOLERANCE = 0.6; // mm
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * Ressemblance de deux motifs, de 0 à 1 (1 = tous les trous se superposent), quels que soient la position,
 * l'orientation de la pince et la face du carton poinçonnée (motif retourné).
 */
export function ressemblance(motif, trous) {
  if (motif.length < 2 || trous.length < 2) return 0;
  const paires = [];
  for (let i = 0; i < motif.length; i++) for (let j = i + 1; j < motif.length; j++) paires.push([motif[i], motif[j], dist(motif[i], motif[j])]);
  paires.sort((a, b) => b[2] - a[2]);
  let meilleur = 0;
  // Quelques grandes paires suffisent, même si un trou manque.
  for (const [a, b, l] of paires.slice(0, 6)) for (const p of trous) for (const q of trous) {
    if (p === q || Math.abs(dist(p, q) - l) > 0.8) continue;
    for (const miroir of [1, -1]) {
      const ax = a[0] * miroir, bx = b[0] * miroir;
      const angle = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(b[1] - a[1], bx - ax);
      const c = Math.cos(angle), s = Math.sin(angle);
      const mx = (ax + bx) / 2, my = (a[1] + b[1]) / 2, px = (p[0] + q[0]) / 2, py = (p[1] + q[1]) / 2;
      const pris = new Set();
      for (const m of motif) {
        const X = m[0] * miroir - mx, Y = m[1] - my;
        const x = c * X - s * Y + px, y = s * X + c * Y + py;
        let k = -1, d = TOLERANCE;
        trous.forEach((t, i) => { const e = Math.hypot(t[0] - x, t[1] - y); if (e < d && !pris.has(i)) { d = e; k = i; } });
        if (k >= 0) pris.add(k);
      }
      meilleur = Math.max(meilleur, (2 * pris.size) / (motif.length + trous.length));
    }
  }
  return meilleur;
}

const SUR = 0.84;
/** État d'une case : 'vide', 'juste', 'faux' (motif d'une autre balise) ou 'doute' (à vérifier par l'enseignant). */
export function controlerCase(trous, i, motifs) {
  if (trous.length < 2) return trous.length ? 'doute' : 'vide';
  if (!motifs[i]?.length) return 'doute'; // pince jamais apprise : la case est poinçonnée, sans pouvoir juger le motif
  const attendu = ressemblance(motifs[i], trous);
  const autres = Math.max(0, ...motifs.map((m, k) => (k === i || !m?.length ? 0 : ressemblance(m, trous))));
  // Quelques trous refermés : accepté si aucune autre pince ne s'en approche.
  if ((attendu >= SUR && attendu > autres + 0.08) || (attendu >= 0.76 && attendu > autres + 0.18)) return 'juste';
  if (autres >= SUR && autres > attendu + 0.15) return 'faux';
  return 'doute';
}

/**
 * Réunit les lectures successives d'un même carton. Renvoie les états quand ils sont sûrs, sinon null (continuer) :
 * deux lectures de suite identiques et sans doute, ou au bout de `max` lectures la majorité de chaque case.
 */
export function reunirLectures(lectures, max = 4) {
  const [a, b] = lectures.slice(-2);
  if (b && a.every((e, i) => e === b[i] && e !== 'doute' && e !== 'poincon')) return b;
  if (lectures.length < max) return null;
  return a.map((_, i) => {
    const compte = {};
    for (const l of lectures) compte[l[i]] = (compte[l[i]] || 0) + 1;
    const [etat, n] = Object.entries(compte).sort((x, y) => y[1] - x[1])[0];
    return n >= lectures.length * 0.7 ? etat : 'doute';
  });
}

/** Problèmes d'un carton modèle : cases sans motif lisible, pinces trop semblables. `trous` dans l'ordre des balises. */
export function controlerModele(trous, balises) {
  const numeros = balises.map((b) => b.numero);
  const semblables = [];
  for (let i = 0; i < trous.length; i++) for (let j = i + 1; j < trous.length; j++) if (ressemblance(trous[i], trous[j]) >= 0.76) semblables.push([numeros[i], numeros[j]]);
  return { illisibles: numeros.filter((_, i) => trous[i].length < 4), semblables };
}

/** Deux lectures du carton modèle donnent-elles les mêmes motifs ? (netteté suffisante pour apprendre) */
export const memesMotifs = (a, b) => a.every((t, i) => (!t.length && !b[i].length) || ressemblance(t, b[i]) >= 0.95);

/** Enregistre les motifs lus sur les balises (parcours ou course) ; une case illisible garde son motif précédent. */
export const apprendreMotifs = (balises, trous) => balises.map((b, i) => (trous[i].length >= 4 ? { ...b, motif: trous[i] } : b));

/** Prépare le lecteur de QR code (chargé à la demande). Renvoie (gris, w, h) => { texte, points } | null. */
export async function chargerLecteurQr() {
  const m = await import('@zxing/library');
  const z = m.QRCodeReader ? m : m.default;
  const lecteur = new z.QRCodeReader();
  return (gris, w, h) => {
    try {
      const r = lecteur.decode(new z.BinaryBitmap(new z.HybridBinarizer(new z.RGBLuminanceSource(gris, w, h))));
      return { texte: r.getText(), points: r.getResultPoints().slice(0, 3).map((p) => [p.getX(), p.getY()]) };
    } catch { return null; } finally { lecteur.reset(); } // aucun QR code dans cette image : cas normal, on attend la suivante
  };
}

/** Réduit une image d'un facteur entier (le QR code se lit plus vite sur une petite image). */
function reduire(gris, w, h, k) {
  const l = Math.floor(w / k), m = Math.floor(h / k);
  const r = new Uint8ClampedArray(l * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < l; x++) {
    let s = 0;
    for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) s += gris[(y * k + b) * w + x * k + a];
    r[y * l + x] = s / (k * k);
  }
  return [r, l, m];
}

/** QR code d'un carton dans l'image : { empreinte, equipe, nb, points } ou null (autre QR code compris). */
export function chercherCarton(lecteurQr, gris, w, h) {
  const k = Math.max(1, Math.round(w / 1000));
  const vu = lecteurQr(...(k > 1 ? reduire(gris, w, h, k) : [gris, w, h]));
  const carton = vu && lireTexteCarton(vu.texte);
  return carton ? { ...carton, points: vu.points.map(([x, y]) => [x * k, y * k]) } : null;
}

/** Image RVBA (canvas) → niveaux de gris. */
export function enGris(rvba) {
  const g = new Uint8ClampedArray(rvba.length / 4);
  for (let i = 0, k = 0; i < g.length; i++, k += 4) g[i] = (rvba[k] * 77 + rvba[k + 1] * 150 + rvba[k + 2] * 29) >> 8;
  return g;
}

// ---------------------------------------------------------------- Report sur la course
/** Retour enregistré dès que le QR code est vu. Les cases restent « à lire » : un carton retiré trop vite ne vaut pas zéro en silence. */
export function retourParCarton(course, equipeId, t) {
  const c = rentrer(course, equipeId, t);
  return c.equipes.some((e, i) => e !== course.equipes[i]) ? { ...c, equipes: c.equipes.map((e) => (e.id === equipeId ? { ...e, aLire: true } : e)) } : course;
}

/**
 * Applique un carton lu à la course : retour de l'équipe à l'instant `t` si elle est dehors, puis contrôle de ses balises.
 * `etats` : 'juste', 'faux', 'vide', 'doute' ou 'poincon' (voir `combinerPassage`) par balise ;
 * les deux derniers vont dans `equipe.aVerifier`, et 'poincon' aussi dans `equipe.sansPoincon`.
 * Un carton déjà lu n'est repris que si `forcer` est vrai, pour ne pas écraser une correction faite à la main.
 * En étoile, l'équipe garde le même carton : une case vide ne retire rien et une balise déjà juste le reste.
 * Renvoie { course, statut: 'lu' | 'deja' | 'pasPartie' | 'inconnue', justes, fausses, aVerifier }.
 */
export function appliquerCarton(course, numeroEquipe, etats, t, { forcer = false } = {}) {
  const avant = course.equipes.find((e) => e.numero === numeroEquipe);
  if (!avant) return { course, statut: 'inconnue' };
  if (!avant.sorties.length) return { course, statut: 'pasPartie' };
  if (avant.carton && !estDehors(avant) && !forcer) return { course, statut: 'deja' };
  const etoile = course.format === 'etoile';
  let c = rentrer(course, avant.id, t);
  const aVerifier = [];
  const sansPoincon = [];
  course.balises.forEach((b, i) => {
    if (etoile && (avant.poincons[b.numero] === 'juste' || etats[i] === 'vide')) return;
    if (['doute', 'poincon'].includes(etats[i])) aVerifier.push(b.numero);
    if (etats[i] === 'poincon') sansPoincon.push(b.numero);
    c = noterPoincon(c, avant.id, b.numero, ['juste', 'faux'].includes(etats[i]) ? etats[i] : null);
  });
  c = { ...c, equipes: c.equipes.map((e) => (e.id === avant.id ? { ...e, carton: true, aVerifier, sansPoincon, aLire: false } : e)) };
  const apres = c.equipes.find((e) => e.id === avant.id);
  const compter = (etat) => course.balises.filter((b) => apres.poincons[b.numero] === etat).length;
  return { course: c, statut: 'lu', justes: compter('juste'), fausses: compter('faux'), aVerifier, sansPoincon };
}

/** Balises à vérifier d'une équipe, avec la raison quand c'est le poinçon : « 33, 36 (poinçon) ». */
export const texteAVerifier = ({ aVerifier = [], sansPoincon = [] }) => aVerifier.map((n) => (sansPoincon.includes(n) ? `${n} (poinçon)` : n)).join(', ');
