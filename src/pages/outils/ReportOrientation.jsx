import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useListe, useUtilisateur, useAction } from '../../outils/useDonnees.js';
import { valeurObservation } from '../../outils/format.js';
import { MESURES, criteresReportables, mesuresPour, mesureSuggeree, planReportOrientation } from '../../../lib/orientation.js';
import { saisirObservation } from '../../../lib/serviceResultats.js';
import { journaliser } from '../../../lib/accesDonnees.js';
import { nomsCourts } from './ChoixEleves.jsx';

/** Reporte la course d'orientation dans une évaluation en cours : chaque élève reçoit le résultat de son équipe, après aperçu. */
export default function ReportOrientation({ course, maintenant }) {
  const u = useUtilisateur();
  const { donnees: evaluations, chargement, erreur } = useListe('Evaluation', { statut: 'en_cours' });
  const { donnees: eleves, chargement: chargementEleves } = useListe('Eleve');
  const [choisie, setChoisie] = useState(null);
  const [choix, setChoix] = useState({});
  const [exclus, setExclus] = useState([]);
  const [message, setMessage] = useState(null);
  const { erreur: erreurAction, enCours, executer } = useAction();
  const ids = new Set(course.equipes.flatMap((e) => e.eleveIds));
  const classes = new Set(eleves.filter((e) => ids.has(e.id)).map((e) => e.classeId));
  const possibles = evaluations.filter((ev) => classes.has(ev.classeId) && criteresReportables(ev.copieCriteres).length);
  const evaluationId = choisie ?? course.evaluationId;
  const evaluation = possibles.find((ev) => ev.id === evaluationId);
  const { donnees: observations, chargement: chargementObs } = useListe('Observation', { evaluationId: evaluation?.id || '_' }, !!evaluation);

  if (u?.role === 'consultation') return null;
  if (!ids.size) return <p className="petit muet" style={{ margin: 0 }}>Pour reporter dans une évaluation, formez les équipes à partir de la liste de la classe.</p>;
  if (chargement || chargementEleves) return <p className="muet" role="status">Chargement…</p>;
  if (erreur) return <div className="message erreur" role="alert">{erreur}</div>;

  const criteres = evaluation ? criteresReportables(evaluation.copieCriteres) : [];
  const complet = Object.fromEntries(criteres.map((k) => [k.id, choix[k.id] ?? mesureSuggeree(k, course)]));
  const plan = evaluation && !chargementObs ? planReportOrientation(course, { evaluation, choix: complet }, eleves, observations, maintenant) : null;
  const noms = nomsCourts(eleves.filter((e) => ids.has(e.id)));
  const cle = (l) => `${l.eleveId}|${l.critereId}`;
  const retenus = plan ? plan.aReporter.filter((l) => !exclus.includes(cle(l))) : [];

  const reporter = () => executer(async () => {
    setMessage(null);
    for (const l of retenus) await saisirObservation({ evaluationId: evaluation.id, eleveId: l.eleveId, critereId: l.critereId, essai: 1, valeur: l.valeur }, l.actuelle);
    await journaliser('report_course_orientation', 'Evaluation', evaluation.id, `${retenus.length} résultat(s) reporté(s) depuis la course d’orientation`);
    setMessage(`${retenus.length} résultat(s) reporté(s) dans « ${evaluation.nom} ». Les notes sont recalculées.`);
    setExclus([]);
  });

  return (
    <div className="pile" data-report-co>
      <strong>Reporter dans une évaluation</strong>
      {!possibles.length ? (
        <p className="petit muet" style={{ margin: 0 }}>Aucune évaluation <strong>en cours</strong> avec des critères chiffrés pour la classe de ces élèves. Créez ou démarrez une évaluation Course d’orientation dans <Link to="/evaluations">Mes évaluations</Link> : vos résultats restent ici.</p>
      ) : (
        <select aria-label="Évaluation" value={evaluation?.id || ''} onChange={(e) => { setChoisie(e.target.value); setChoix({}); setExclus([]); setMessage(null); }}>
          <option value="">Choisir l’évaluation…</option>
          {possibles.map((ev) => <option key={ev.id} value={ev.id}>{ev.nom}</option>)}
        </select>
      )}
      {evaluation && (
        <div className="grille">
          {criteres.map((k) => (
            <label key={k.id} className="champ" style={{ margin: 0 }}><span>{k.libelle}{k.unite ? ` (${k.unite})` : ''}</span>
              <select value={complet[k.id]} onChange={(e) => { setChoix({ ...choix, [k.id]: e.target.value }); setMessage(null); }}>
                <option value="">Ne pas reporter</option>
                {mesuresPour(k, course).map((m) => <option key={m} value={m}>{MESURES[m].nom}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
      {plan && (
        <>
          {plan.aReporter.length > 0 ? (
            <details open>
              <summary className="co-resume">Aperçu : {retenus.length} résultat(s) à reporter</summary>
              <div className="defile-x"><table className="tableau">
                <thead><tr><th /><th>Élève</th><th>Critère</th><th>Actuel</th><th>Reporté</th></tr></thead>
                <tbody>{plan.aReporter.map((l) => (
                  <tr key={cle(l)}>
                    <td><input type="checkbox" aria-label={`Reporter ${l.libelle} pour ${noms[l.eleveId]}`} checked={!exclus.includes(cle(l))} onChange={(e) => setExclus((s) => (e.target.checked ? s.filter((c) => c !== cle(l)) : [...s, cle(l)]))} /></td>
                    <td>{noms[l.eleveId]}</td><td>{l.libelle}</td><td>{l.actuelle === null ? '—' : valeurObservation(l, l.actuelle)}</td><td><strong>{valeurObservation(l, l.valeur)}</strong></td>
                  </tr>
                ))}</tbody>
              </table></div>
            </details>
          ) : !message && <p className="petit muet" style={{ margin: 0 }}>{plan.dejaAJour ? 'Tous les résultats sont déjà dans l’évaluation.' : 'Rien à reporter pour le moment.'}</p>}
          {plan.nonRentrees.length > 0 && <p className="petit muet" style={{ margin: 0 }}>Équipes sans retour, non reportées : {plan.nonRentrees.join(', ')}.</p>}
          {plan.autreClasse > 0 && <p className="petit muet" style={{ margin: 0 }}>{plan.autreClasse} élève(s) d’une autre classe, non reporté(s).</p>}
          {plan.aReporter.length > 0 && (
            <>
              <p className="petit muet" style={{ margin: 0 }}>Chaque élève reçoit le résultat de son équipe. Une valeur déjà saisie est remplacée (décochez pour la garder). Les autres critères se remplissent dans Observations.</p>
              <button type="button" className="btn principal-btn" disabled={!retenus.length || enCours} onClick={reporter} data-reporter>Reporter {retenus.length} résultat(s)</button>
            </>
          )}
        </>
      )}
      {erreurAction && <div className="message erreur" role="alert">{erreurAction}</div>}
      {message && <div className="message ok" role="status">{message} <Link to={`/observations/${evaluation?.id}`}>Remplir les autres critères</Link></div>}
    </div>
  );
}
