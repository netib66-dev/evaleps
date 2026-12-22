import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useListe, useUtilisateur } from '../../outils/useDonnees.js';
import { planReportNatation } from '../../../lib/outils.js';
import { saisirObservation } from '../../../lib/serviceResultats.js';
import { journaliser } from '../../../lib/accesDonnees.js';

/** Reporte les longueurs du chronomètre natation dans une évaluation en cours (critère du contrat de chaque élève). */
export default function ReportNatation({ resultats, marquer }) {
  const u = useUtilisateur();
  const { donnees: evaluations } = useListe('Evaluation', { statut: 'en_cours' });
  const { donnees: eleves } = useListe('Eleve');
  const [evaluationId, setEvaluationId] = useState('');
  const { donnees: observations } = useListe('Observation', { evaluationId: evaluationId || '_' }, !!evaluationId);
  const [exclus, setExclus] = useState([]);
  const [message, setMessage] = useState(null);
  const [occupe, setOccupe] = useState(false);
  // Évaluations en cours d'une classe des nageurs (les droits sont vérifiés à l'enregistrement).
  const nageurs = new Set(resultats.map((r) => r.eleveId).filter(Boolean));
  const classesNageurs = new Set(eleves.filter((e) => nageurs.has(e.id)).map((e) => e.classeId));
  const possibles = evaluations.filter((ev) => classesNageurs.has(ev.classeId));
  const evaluation = possibles.find((ev) => ev.id === evaluationId);
  const plan = evaluation ? planReportNatation(resultats.filter((r) => !r.reporte?.includes(evaluationId)), evaluation, eleves, observations) : null;
  const choisis = plan ? plan.aReporter.filter((l) => !exclus.includes(`${l.eleveId}|${l.critereId}`)) : [];

  const reporter = async () => {
    setOccupe(true); setMessage(null);
    try {
      for (const l of choisis) await saisirObservation({ evaluationId, eleveId: l.eleveId, critereId: l.critereId, essai: 1, valeur: l.valeur }, l.actuelle);
      await journaliser('report_chrono_natation', 'Evaluation', evaluationId, `${choisis.length} résultat(s) reporté(s) depuis le chronomètre natation`);
      marquer(choisis.map((l) => l.eleveId), evaluationId);
      setMessage({ ok: true, t: `${choisis.length} résultat(s) reporté(s) dans « ${evaluation.nom} ». Les notes sont recalculées.` });
      setExclus([]);
    } catch (e) { setMessage({ ok: false, t: e.message }); }
    setOccupe(false);
  };

  if (u?.role === 'consultation') return null;
  if (!nageurs.size) return <p className="petit muet">Pour reporter dans une évaluation, choisissez les nageurs dans la liste de la classe (pas en saisie libre).</p>;
  return (
    <div className="pile" data-report-natation>
      <strong>Reporter dans une évaluation</strong>
      {!possibles.length ? (
        <p className="petit muet" style={{ margin: 0 }}>Aucune évaluation <strong>en cours</strong> pour la classe de ces nageurs. Créez ou démarrez l’évaluation Natation dans <Link to="/evaluations">Mes évaluations</Link>.</p>
      ) : (
        <select aria-label="Évaluation" value={evaluationId} onChange={(e) => { setEvaluationId(e.target.value); setExclus([]); setMessage(null); }}>
          <option value="">Choisir l’évaluation…</option>
          {possibles.map((ev) => <option key={ev.id} value={ev.id}>{ev.nom}</option>)}
        </select>
      )}
      {plan && (
        <>
          {plan.aReporter.length > 0 ? (
            <div className="scroll"><table>
              <thead><tr><th /><th>Élève</th><th>Critère</th><th>Actuel</th><th>Reporté</th></tr></thead>
              <tbody>{plan.aReporter.map((l) => {
                const cle = `${l.eleveId}|${l.critereId}`;
                return (
                  <tr key={cle}>
                    <td><input type="checkbox" aria-label={`Reporter ${l.nom}`} checked={!exclus.includes(cle)} onChange={(e) => setExclus((x) => (e.target.checked ? x.filter((k) => k !== cle) : [...x, cle]))} /></td>
                    <td>{l.nom}</td><td>{l.critereLibelle}</td>
                    <td>{l.actuelle ?? '—'}</td>
                    <td><strong>{l.valeur}</strong>{l.actuelle !== null && Number(l.actuelle) > l.valeur ? <span className="badge" style={{ marginLeft: 6 }}>moins que l’actuel</span> : null}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          ) : <p className="petit muet" style={{ margin: 0 }}>Rien à reporter dans cette évaluation.</p>}
          {plan.ignores.length > 0 && <p className="petit muet" style={{ margin: 0 }}>Non reportés : {plan.ignores.map((i) => `${i.nom} (${i.raison})`).join(' ; ')}.</p>}
          <p className="petit muet" style={{ margin: 0 }}>Un élève nagé plusieurs fois sur le même contrat : sa meilleure course est retenue. Une valeur déjà saisie est remplacée (décochez pour la garder).</p>
          <button type="button" className="btn principal-btn" disabled={!choisis.length || occupe} onClick={reporter}>Reporter {choisis.length} résultat(s)</button>
        </>
      )}
      {message && <div className={`message ${message.ok ? 'ok' : 'erreur'}`} role="status">{message.t}</div>}
    </div>
  );
}
