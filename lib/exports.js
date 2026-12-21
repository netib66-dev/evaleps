// Génération des fichiers d'export côté navigateur (Excel avec SheetJS, PDF avec jsPDF).
// Les bibliothèques sont chargées à la demande.
import { criteresDeCopie, valeurRetenue } from './bareme.js';
import { formaterTemps } from './temps.js';
import { resume, tauxReussiteParCompetence, histogramme } from './statistiques.js';

const nomFichier = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
const tri = (a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr');
const fmtNote = (r) => (r && r.note !== null && r.note !== undefined ? r.note : 'Non évaluable');

export function texteValeur(critere, valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return '';
  if (critere.typeSaisie === 'case') return valeur === true || valeur === 'true' ? 'Oui' : 'Non';
  if (critere.typeSaisie === 'echelle') return critere.bareme?.niveaux?.[Number(valeur)]?.libelle ?? String(valeur);
  if (critere.typeSaisie === 'temps') return formaterTemps(valeur);
  return String(valeur);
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
      ...competences.map((c) => r?.scoresCompetences?.[c.id]?.niveau || ''),
      ...competences.map((c) => r?.scoresCompetences?.[c.id]?.pourcentage ?? ''),
      fmtNote(r), r?.motifAjustement || r?.motif || '',
    ];
  });
  return [entetes, ...lignes];
}

export async function exporterExcel({ evaluation, classe, eleves, resultats, observations }) {
  const XLSX = await import('xlsx');
  const classeur = XLSX.utils.book_new();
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
  XLSX.writeFile(classeur, `${nomFichier(`${classe?.nom || ''}_${evaluation.nom}`)}.xlsx`);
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
      body: competences.map((c) => [c.nom, r?.scoresCompetences?.[c.id]?.niveau || '—', r?.scoresCompetences?.[c.id]?.pourcentage ?? '—']),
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
  doc.save(`${nomFichier(`${classe?.nom || ''}_${evaluation.nom}_individuel`)}.pdf`);
}

/** PDF de synthèse : tableau de classe et statistiques. */
export async function pdfSynthese({ evaluation, classe, eleves, resultats, observations }) {
  const { J, autoTable } = await jsPDF();
  const doc = new J({ orientation: 'landscape' });
  const competences = evaluation.copieCriteres?.competences || [];
  doc.setFontSize(16); doc.text(`${classe?.nom || ''} · ${evaluation.nom}`, 14, 16);
  const notes = resultats.filter((r) => r.note !== null && r.note !== undefined).map((r) => r.note);
  const s = resume(notes);
  doc.setFontSize(11);
  doc.text(`Moyenne ${s.moyenne ?? '—'} · médiane ${s.mediane ?? '—'} · écart-type ${s.ecartType ?? '—'} · min ${s.min ?? '—'} · max ${s.max ?? '—'} · ${s.effectif} élève(s) noté(s)`, 14, 24);
  autoTable(doc, {
    startY: 30, headStyles: { fillColor: [22, 50, 79] },
    head: [['Élève', ...competences.map((c) => c.nom), `Note /${evaluation.noteMax}`]],
    body: [...eleves].sort(tri).map((e) => {
      const r = resultats.find((x) => x.eleveId === e.id);
      return [`${e.nom} ${e.prenom}`, ...competences.map((c) => r?.scoresCompetences?.[c.id]?.niveau || '—'), fmtNote(r)];
    }),
  });
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 8, headStyles: { fillColor: [36, 80, 122] },
    head: [['Compétence', 'Taux de réussite', 'Élèves évalués']],
    body: tauxReussiteParCompetence(resultats, competences).map((t) => [t.nom, t.taux === null ? '—' : `${t.taux} %`, t.evalues]),
  });
  doc.save(`${nomFichier(`${classe?.nom || ''}_${evaluation.nom}_synthese`)}.pdf`);
}

/** Export complet des données d'un élève (droit d'accès), au format JSON. */
export function telechargerJson(nom, donnees) {
  const blob = new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${nomFichier(nom)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
