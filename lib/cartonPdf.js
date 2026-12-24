// PDF de la course d'orientation : fiches d'équipe et affiches des balises (jsPDF et qrcode chargés à la demande).
import { CARRE, CASE, HAUTEUR, LARGEUR, NUMERO, PAS_CARRE, QR, REPERE, REPERES, carresNoirs, casesCarton, texteCarton } from './cartonOrientation.js';
import { livrerPdf } from './livraison.js';

const nomFichier = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

function dessinerCarton(doc, qrcode, { parcours, equipe, nom, ox, oy }) {
  const { balises } = parcours;
  const modele = equipe === 0;
  doc.setFillColor(0, 0, 0);
  for (const [x, y] of REPERES) doc.rect(ox + x - REPERE / 2, oy + y - REPERE / 2, REPERE, REPERE, 'F');
  const { modules } = qrcode.create(texteCarton(balises, equipe), { version: QR.version, errorCorrectionLevel: 'M' });
  const m = QR.cote / modules.size;
  // Une bande par suite de modules noirs, sans joint blanc entre deux modules voisins.
  for (let l = 0; l < modules.size; l++) for (let c = 0; c < modules.size; c++) {
    if (!modules.get(l, c)) continue;
    let fin = c;
    while (fin + 1 < modules.size && modules.get(l, fin + 1)) fin++;
    doc.rect(ox + QR.x + c * m, oy + QR.y + l * m, (fin - c + 1) * m, m + 0.02, 'F');
    c = fin;
  }
  const tx = ox + QR.x + QR.cote + 6;
  doc.setTextColor(0).setFont('helvetica', 'bold').setFontSize(26).text(modele ? 'Carton modèle' : `Équipe ${equipe}`, tx, oy + 59);
  doc.setFontSize(11).text(doc.splitTextToSize(parcours.nom || 'Parcours', 80)[0], tx, oy + 65.5);
  doc.setFont('helvetica', 'normal').setFontSize(10);
  if (!modele) {
    doc.text('Élève(s) :', tx, oy + 74);
    doc.setDrawColor(120).setLineWidth(0.2).line(tx + 17, oy + 74.8, ox + 165, oy + 74.8);
    if (nom) {
      // Écrit plus petit si les deux prénoms sont longs, puis coupé s'il le faut.
      const place = ox + 165 - tx - 17;
      doc.setFont('helvetica', 'bold').setFontSize(14);
      for (let t = 14; t > 9 && doc.getTextWidth(nom) > place; t -= 1) doc.setFontSize(t - 1);
      doc.text(doc.splitTextToSize(nom, place)[0], tx + 17, oy + 73.6);
      doc.setFont('helvetica', 'normal').setFontSize(10); // les consignes gardent leur taille : plus grandes, elles couvriraient un motif
    }
  }
  const consignes = modele
    ? ['Enseignant : poinçonne chaque case avec la pince', 'de sa balise, bien au milieu, puis montre cette', 'fiche à ÉvalEPS.']
    : ['À chaque balise, à côté de son numéro :', '1. fais une croix dans les mêmes carrés', '    que ceux en noir sur l\'affiche ;', '2. poinçonne la case, bien au milieu.'];
  consignes.forEach((t, i) => doc.text(t, tx, oy + 81 + 4.6 * i));
  casesCarton(balises.length).forEach((c, i) => {
    const numero = String(balises[i].numero);
    doc.setDrawColor(130).setLineWidth(0.3).rect(ox + c.x, oy + c.y, CASE, CASE, 'S');
    doc.setFont('helvetica', 'bold').setFontSize(numero.length > 2 ? (numero.length > 3 ? 6 : 8) : 11).text(numero, ox + c.x + 0.8, oy + c.y + NUMERO.h - 0.5);
    if (modele) return;
    doc.setDrawColor(165).setLineWidth(0.2);
    for (let k = 0; k < 9; k++) doc.rect(ox + c.mx + PAS_CARRE * (k % 3), oy + c.my + PAS_CARRE * Math.floor(k / 3), CARRE, CARRE, 'S');
  });
}

function traitDecoupe(doc, x1, y1, x2, y2) {
  doc.setDrawColor(170).setLineWidth(0.2).setLineDashPattern([2, 2], 0).line(x1, y1, x2, y2).setLineDashPattern([], 0);
}

async function creerFiches(parcours, equipes, noms = {}) {
  const [{ jsPDF }, q] = await Promise.all([import('jspdf'), import('qrcode')]);
  const qrcode = q.create ? q : q.default;
  const doc = new jsPDF();
  equipes.forEach((equipe, i) => {
    if (i && i % 2 === 0) doc.addPage();
    if (i % 2 === 0) traitDecoupe(doc, 0, HAUTEUR, LARGEUR, HAUTEUR);
    dessinerCarton(doc, qrcode, { parcours, equipe, nom: noms[equipe], ox: 0, oy: i % 2 ? HAUTEUR : 0 });
  });
  return doc;
}
/**
 * Une fiche par équipe, chacune avec son QR code, deux par page A4. `equipes` : nombre (fiches 1 à n) ou liste de numéros.
 * `noms` : { [numero]: 'Zoé B. et Lucas C.' }, écrits sur la ligne « Élève(s) » ; jamais dans le QR code.
 */
export const creerPdfFiches = (parcours, equipes, noms) => creerFiches(parcours, Array.isArray(equipes) ? equipes : Array.from({ length: equipes }, (_, i) => i + 1), noms);
/** Carton modèle seul : utile uniquement pour faire contrôler les poinçons par la caméra. */
export const creerPdfModele = (parcours) => creerFiches(parcours, [0]);

/** Une affiche par balise (numéro et motif à recopier), deux par page A4 paysage. */
export async function creerPdfAffiches(parcours) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'landscape' });
  parcours.balises.forEach((b, i) => {
    if (i && i % 2 === 0) doc.addPage();
    if (i % 2 === 0) traitDecoupe(doc, HAUTEUR, 0, HAUTEUR, LARGEUR);
    const milieu = (i % 2 ? HAUTEUR : 0) + HAUTEUR / 2;
    const numero = String(b.numero);
    doc.setTextColor(0).setFont('helvetica', 'bold').setFontSize(numero.length > 3 ? 48 : 72).text(numero, milieu, 40, { align: 'center' });
    const pas = 38, cote = 34, x0 = milieu - (2 * pas + cote) / 2, y0 = 54;
    carresNoirs(b.signe).forEach((noir, k) => {
      doc.setDrawColor(60).setLineWidth(0.6).setFillColor(noir ? 0 : 255).rect(x0 + pas * (k % 3), y0 + pas * Math.floor(k / 3), cote, cote, 'FD');
    });
    doc.setFontSize(12.5).text('Fais une croix dans les mêmes carrés, puis poinçonne.', milieu, 180, { align: 'center' });
    doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90).text(doc.splitTextToSize(parcours.nom || 'Parcours', 120)[0], milieu, 190, { align: 'center' });
  });
  return doc;
}

const enregistrer = (doc, prefixe, parcours) => livrerPdf(doc, `${nomFichier(`${prefixe}_${parcours.nom || 'parcours'}`)}.pdf`);
export const telechargerFiches = async (parcours, equipes, noms) => enregistrer(await creerPdfFiches(parcours, equipes, noms), 'fiches', parcours);
export const telechargerModele = async (parcours) => enregistrer(await creerPdfModele(parcours), 'carton_modele', parcours);
export const telechargerAffiches = async (parcours) => enregistrer(await creerPdfAffiches(parcours), 'balises', parcours);
