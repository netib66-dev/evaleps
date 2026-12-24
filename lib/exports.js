// Génération des fichiers d'export côté navigateur (Excel avec SheetJS, PDF avec jsPDF).
// Les bibliothèques sont chargées à la demande.
import { NIVEAUX, criteresDeCopie, efficienceClasse, nomNiveau, niveauDepuisPourcentage, pointsCompetences, valeurRetenue } from './bareme.js';
import { observationsValides } from './modeEleve.js';
import { formaterTemps } from './temps.js';
import { livrerPdf, partageInstalle, partagerFichier } from './livraison.js';
import { resume, tauxReussiteParCompetence, histogramme } from './statistiques.js';

const nomFichier = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
const tri = (a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr');
const fmtNote = (r) => (r && r.note !== null && r.note !== undefined ? r.note : 'Non évaluable');

const minutesSecondes = (s) => { const t = Math.round(Number(s) || 0); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const virgule = (x) => (x === null || x === undefined ? '' : String(x).replace('.', ','));

export function texteValeur(critere, valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return '';
  if (critere.typeSaisie === 'case') return valeur === true || valeur === 'true' ? 'Oui' : 'Non';
  if (critere.typeSaisie === 'echelle') return critere.bareme?.niveaux?.[Number(valeur)]?.libelle ?? String(valeur);
  if (critere.typeSaisie === 'temps') return critere.bareme?.saisie === 'minutes' ? minutesSecondes(valeur) : formaterTemps(valeur);
  return String(valeur);
}

/** Niveau de maîtrise global : celui de la note finale (seuils de l'application : 25, 50 et 75 % de la note maximale). */
export const niveauGlobal = (evaluation, resultat) => (resultat?.note === null || resultat?.note === undefined ? '' : nomNiveau(evaluation, niveauDepuisPourcentage((resultat.note / (Number(evaluation.noteMax) || 20)) * 100)));

/**
 * Tableau d'une course au score (évaluation avec efficience) : une ligne par élève, points de chaque compétence. Fonction pure.
 * Les nombres restent des nombres (Excel) ; exporterCsv et le PDF les écrivent avec une virgule.
 */
export function lignesCourse(evaluation, eleves, resultats, observations, groupes = []) {
  const eff = efficienceClasse(evaluation, eleves, observationsValides(observations), groupes);
  if (!eff) return null;
  const competences = evaluation.copieCriteres.competences;
  const entetes = ['Nom', 'Prénom', 'Temps', 'Balises', 'Ratio (bal/min)', ...competences.map((c) => `${c.nom} /${virgule(pointsCompetences(evaluation, null)[c.id].max)}`), `Note /${evaluation.noteMax}`, 'Niveau global'];
  return [entetes, ...[...eleves].sort(tri).map((e) => {
    const r = resultats.find((x) => x.eleveId === e.id);
    const m = eff.parEleve[e.id];
    const p = pointsCompetences(evaluation, r);
    return [e.nom, e.prenom, m ? minutesSecondes(m.temps) : '', m?.balises ?? '', m ? Math.round(m.ratio * 1000) / 1000 : '', ...competences.map((c) => p[c.id].points ?? ''), fmtNote(r), niveauGlobal(evaluation, r)];
  })];
}

/** Texte CSV pour Excel et Pronote en français : point-virgule, virgule décimale, UTF-8 avec BOM. Fonction pure. */
export function texteCsv(lignes) {
  const cellule = (v) => {
    if (typeof v === 'number') return virgule(v);
    // Un nom commençant par = + - ou @ serait lu comme une formule par Excel.
    const t = String(v ?? '').replace(/^(?=[=+\-@\t])/, "'");
    return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return `\uFEFF${lignes.map((l) => l.map(cellule).join(';')).join('\r\n')}\r\n`;
}

export function exporterCsv({ evaluation, classe, eleves, resultats, observations, groupes }) {
  const lignes = lignesCourse(evaluation, eleves, resultats, observations, groupes) || lignesNotes(evaluation, eleves, resultats, observations);
  return telecharger(new Blob([texteCsv(lignes)], { type: 'text/csv;charset=utf-8' }), `${nomFichier(`${classe?.nom || ''}_${evaluation.nom}`)}.csv`);
}

/** Tableau de lignes pour l'onglet Notes (une ligne par élève). Fonction pure. */
export function lignesNotes(evaluation, eleves, resultats, observations) {
  const criteres = criteresDeCopie(evaluation.copieCriteres);
  const competences = evaluation.copieCriteres?.competences || [];
  const entetes = ['Nom', 'Prénom', ...criteres.map((k) => k.libelle), ...competences.map((c) => `${c.nom} (niveau)`), ...competences.map((c) => `${c.nom} (%)`), `Note /${evaluation.noteMax}`, 'Motif'];
  const lignes = [...eleves].sort(tri).map((e) => {
    const r = resultats.find((x) => x.eleveId === e.id);
    const obs = observations.filter((o) => o.eleveId === e.id);
    return [
      e.nom, e.prenom,
      ...criteres.map((k) => texteValeur(k, valeurRetenue(k, obs.filter((o) => o.critereId === k.id)))),
      ...competences.map((c) => nomNiveau(evaluation, r?.scoresCompetences?.[c.id]?.niveau)),
      ...competences.map((c) => r?.scoresCompetences?.[c.id]?.pourcentage ?? ''),
      fmtNote(r), r?.motifAjustement || r?.motif || '',
    ];
  });
  return [entetes, ...lignes];
}

export async function exporterExcel({ evaluation, classe, eleves, resultats, observations, groupes }) {
  const XLSX = await import('xlsx');
  const classeur = XLSX.utils.book_new();
  const course = lignesCourse(evaluation, eleves, resultats, observations, groupes);
  if (course) XLSX.utils.book_append_sheet(classeur, XLSX.utils.aoa_to_sheet(course), 'Course au score');
  XLSX.utils.book_append_sheet(classeur, XLSX.utils.aoa_to_sheet(lignesNotes(evaluation, eleves, resultats, observations)), 'Notes');

  const criteres = criteresDeCopie(evaluation.copieCriteres);
  const brutes = [['Nom', 'Prénom', 'Compétence', 'Critère', 'Essai', 'Valeur', 'Commentaire', 'Saisie le']];
  for (const o of observations) {
    const e = eleves.find((x) => x.id === o.eleveId);
    const k = criteres.find((x) => x.id === o.critereId);
    if (!e || !k) continue;
    brutes.push([e.nom, e.prenom, k.competenceNom, k.libelle, o.essai || 1, texteValeur(k, o.valeur), o.commentaire || '', o.saisieLe ? new Date(o.saisieLe).toLocaleString('fr-FR') : '']);
  }
  XLSX.utils.book_append_sheet(classeur, XLSX.utils.aoa_to_sheet(brutes), 'Observations');

  const notes = resultats.filter((r) => r.note !== null && r.note !== undefined).map((r) => r.note);
  const s = resume(notes);
  const stats = [
    ['Évaluation', evaluation.nom], ['Classe', classe?.nom || ''], ['Élèves notés', s.effectif],
    ['Moyenne', s.moyenne], ['Médiane', s.mediane], ['Écart-type', s.ecartType], ['Note minimale', s.min], ['Note maximale', s.max], [],
    ['Compétence', 'Taux de réussite (%)', 'Élèves évalués'],
    ...tauxReussiteParCompetence(resultats, evaluation.copieCriteres?.competences || []).map((t) => [t.nom, t.taux ?? '', t.evalues]), [],
    ['Tranche de notes', 'Effectif'],
    ...histogramme(notes, evaluation.noteMax).map((t) => [`${t.de} – ${t.a}`, t.effectif]),
  ];
  XLSX.utils.book_append_sheet(classeur, XLSX.utils.aoa_to_sheet(stats), 'Statistiques');
  const nom = `${nomFichier(`${classe?.nom || ''}_${evaluation.nom}`)}.xlsx`;
  if (partageInstalle()) { await partagerFichier(new Blob([XLSX.write(classeur, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nom); return; }
  XLSX.writeFile(classeur, nom);
}

async function jsPDF() {
  const { jsPDF: J } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  return { J, autoTable };
}

/** Un seul PDF, une page par élève : note, niveaux de compétence, observations qualitatives. */
export async function pdfIndividuels({ evaluation, classe, eleves, resultats, observations }) {
  const { J, autoTable } = await jsPDF();
  const doc = new J();
  const competences = evaluation.copieCriteres?.competences || [];
  const criteres = criteresDeCopie(evaluation.copieCriteres);
  [...eleves].sort(tri).forEach((e, i) => {
    if (i) doc.addPage();
    const r = resultats.find((x) => x.eleveId === e.id);
    const obs = observations.filter((o) => o.eleveId === e.id);
    doc.setFontSize(16); doc.text(`${e.nom} ${e.prenom}`, 14, 18);
    doc.setFontSize(11); doc.text(`${classe?.nom || ''} · ${evaluation.nom}`, 14, 26);
    doc.setFontSize(22); doc.text(r && r.note !== null && r.note !== undefined ? `${String(r.note).replace('.', ',')} / ${evaluation.noteMax}` : 'Non évaluable', 196, 22, { align: 'right' });
    autoTable(doc, {
      startY: 34, head: [['Compétence', 'Niveau', '%']], headStyles: { fillColor: [22, 50, 79] },
      body: competences.map((c) => [c.nom, nomNiveau(evaluation, r?.scoresCompetences?.[c.id]?.niveau) || '—', r?.scoresCompetences?.[c.id]?.pourcentage ?? '—']),
    });
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 6, head: [['Critère', 'Résultat']], headStyles: { fillColor: [36, 80, 122] },
      body: criteres.map((k) => [k.libelle, texteValeur(k, valeurRetenue(k, obs.filter((o) => o.critereId === k.id))) || '—']),
    });
    const commentaires = obs.map((o) => o.commentaire).filter(Boolean);
    if (r?.commentaire) commentaires.unshift(r.commentaire);
    if (commentaires.length) {
      doc.setFontSize(11);
      doc.text(doc.splitTextToSize(`Observations : ${commentaires.join(' · ')}`, 180), 14, doc.lastAutoTable.finalY + 10);
    }
  });
  await livrerPdf(doc, `${nomFichier(`${classe?.nom || ''}_${evaluation.nom}_individuel`)}.pdf`);
}

/** PDF de synthèse : tableau de classe et statistiques. */
export async function pdfSynthese({ evaluation, classe, eleves, resultats, observations, groupes }) {
  const { J, autoTable } = await jsPDF();
  const doc = new J({ orientation: 'landscape' });
  const competences = evaluation.copieCriteres?.competences || [];
  doc.setFontSize(16); doc.text(`${classe?.nom || ''} · ${evaluation.nom}`, 14, 16);
  const notes = resultats.filter((r) => r.note !== null && r.note !== undefined).map((r) => r.note);
  const s = resume(notes);
  doc.setFontSize(11);
  doc.text(`Moyenne ${s.moyenne ?? '—'} · médiane ${s.mediane ?? '—'} · écart-type ${s.ecartType ?? '—'} · min ${s.min ?? '—'} · max ${s.max ?? '—'} · ${s.effectif} élève(s) noté(s)`, 14, 24);
  const course = lignesCourse(evaluation, eleves, resultats, observations, groupes);
  const record = course && Object.values(efficienceClasse(evaluation, eleves, observationsValides(observations), groupes).parCle).sort((a, b) => b.ratio - a.ratio)[0];
  if (record) {
    const e = eleves.find((x) => x.id === record.eleveId);
    doc.text(`Meilleur ratio : ${virgule(record.ratio.toFixed(3))} balise par minute, ${e?.prenom || ''} ${e?.nom || ''}`, 14, 30);
  }
  autoTable(doc, course ? {
    startY: 34, headStyles: { fillColor: [22, 50, 79] }, styles: { fontSize: 9 },
    head: [course[0]], body: course.slice(1).map((l) => l.map((v, i) => (v === '' ? '—' : typeof v === 'number' ? virgule(i === 4 ? v.toFixed(3) : v) : v))),
  } : {
    startY: 30, headStyles: { fillColor: [22, 50, 79] },
    head: [['Élève', ...competences.map((c) => c.nom), `Note /${evaluation.noteMax}`]],
    body: [...eleves].sort(tri).map((e) => {
      const r = resultats.find((x) => x.eleveId === e.id);
      return [`${e.nom} ${e.prenom}`, ...competences.map((c) => r?.scoresCompetences?.[c.id]?.niveau || '—'), fmtNote(r)];
    }),
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 8, headStyles: { fillColor: [36, 80, 122] },
    head: [['Compétence', 'Taux de réussite', 'Élèves évalués', ...(course ? NIVEAUX.map((n) => nomNiveau(evaluation, n)) : [])]],
    body: tauxReussiteParCompetence(resultats, competences).map((t) => [t.nom, t.taux === null ? '—' : `${t.taux} %`, t.evalues, ...(course ? NIVEAUX.map((n) => t.repartition[n]) : [])]),
  });
  await livrerPdf(doc, `${nomFichier(`${classe?.nom || ''}_${evaluation.nom}_synthese`)}.pdf`);
}

/** Export complet des données d'un élève (droit d'accès), au format JSON. */
export function telechargerJson(nom, donnees) {
  return telecharger(new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' }), `${nomFichier(nom)}.json`);
}

function telecharger(blob, nom) {
  if (partageInstalle()) return partagerFichier(blob, nom);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return undefined;
}
