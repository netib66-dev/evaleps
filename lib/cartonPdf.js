// PDF des cartons à poinçonner de la course d'orientation (jsPDF et qrcode chargés à la demande).
import { CASE, HAUTEUR, LARGEUR, NUMERO, QR, REPERE, REPERES, casesCarton, texteCarton } from './cartonOrientation.js';

const nomFichier = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');

function dessinerCarton(doc, qrcode, { parcours, equipe, ox, oy }) {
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
  doc.setTextColor(0).setFont('helvetica', 'bold').setFontSize(24).text(modele ? 'Carton modèle' : `Équipe ${equipe}`, ox + 50, oy + 39);
  doc.setFontSize(11).text(doc.splitTextToSize(parcours.nom || 'Parcours', 80)[0], ox + 50, oy + 46);
  const consignes = modele
    ? ['Enseignant : poinçonne chaque case avec la pince de sa balise,', 'bien au milieu, puis montre ce carton à ÉvalEPS.']
    : ['À chaque balise, poinçonne la case de son numéro, bien au milieu.', 'Ne poinçonne ni les carrés noirs ni le QR code.'];
  doc.setFont('helvetica', 'normal').setFontSize(8.5);
  consignes.forEach((t, i) => doc.text(t, ox + 50, oy + 52 + 4 * i));
  casesCarton(balises.length).forEach((c, i) => {
    const numero = String(balises[i].numero);
    doc.setDrawColor(150).setLineWidth(0.25).rect(ox + c.x, oy + c.y, CASE, CASE, 'S');
    doc.setFont('helvetica', 'bold').setFontSize(numero.length > 2 ? (numero.length > 3 ? 4 : 5.5) : 7.5).text(numero, ox + c.x + 0.7, oy + c.y + NUMERO.h - 0.5);
  });
}

function traitsDecoupe(doc) {
  doc.setDrawColor(170).setLineWidth(0.2).setLineDashPattern([2, 2], 0);
  doc.line(LARGEUR, 0, LARGEUR, 2 * HAUTEUR).line(0, HAUTEUR, 2 * LARGEUR, HAUTEUR).setLineDashPattern([], 0);
}

/** Le carton modèle puis un carton par équipe (1 à `nombre`), quatre par page A4 paysage. */
export async function creerPdfCartons(parcours, nombre) {
  const [{ jsPDF }, q] = await Promise.all([import('jspdf'), import('qrcode')]);
  const qrcode = q.create ? q : q.default;
  const doc = new jsPDF({ orientation: 'landscape' });
  for (let i = 0; i <= nombre; i++) {
    if (i && i % 4 === 0) doc.addPage();
    if (i % 4 === 0) traitsDecoupe(doc);
    dessinerCarton(doc, qrcode, { parcours, equipe: i, ox: i % 2 ? LARGEUR : 0, oy: i % 4 > 1 ? HAUTEUR : 0 });
  }
  return doc;
}

export async function telechargerCartons(parcours, nombre) {
  (await creerPdfCartons(parcours, nombre)).save(`${nomFichier(`cartons_${parcours.nom || 'parcours'}`)}.pdf`);
}
