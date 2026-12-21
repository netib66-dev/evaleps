import { Link } from 'react-router-dom';
import { useListe } from '../../outils/useDonnees.js';
import { dateCourte, LIBELLES_STATUT, COULEUR_STATUT } from '../../outils/format.js';

export default function OngletHistorique({ classe }) {
  const { donnees: seances } = useListe('Seance', { classeId: classe.id });
  const { donnees: evaluations } = useListe('Evaluation', { classeId: classe.id });
  const { donnees: presences } = useListe('Presence');
  const { donnees: activites } = useListe('Activite');
  const nomAct = (id) => activites.find((a) => a.id === id)?.nom || '';
  return (
    <div>
      <h2>Évaluations</h2>
      {!evaluations.length && <div className="vide">Aucune évaluation.</div>}
      <ul className="liste">
        {[...evaluations].sort((a, b) => String(b.dateDebut).localeCompare(String(a.dateDebut))).map((e) => (
          <li key={e.id}><Link className="element" to={`/evaluations/${e.id}`}>
            <span style={{ flex: 1 }}><strong>{e.nom}</strong><br /><span className="muet petit">{dateCourte(e.dateDebut)} → {dateCourte(e.dateFin)}</span></span>
            <span className={`badge ${COULEUR_STATUT[e.statut]}`}>{LIBELLES_STATUT[e.statut]}</span>
          </Link></li>
        ))}
      </ul>
      <h2>Séances</h2>
      {!seances.length && <div className="vide">Aucune séance.</div>}
      <ul className="liste">
        {[...seances].sort((a, b) => String(b.date).localeCompare(String(a.date))).map((s) => {
          const abs = presences.filter((p) => p.seanceId === s.id && p.statut === 'absent').length;
          return (
            <li key={s.id}><Link className="element" to={`/classes/${classe.id}?onglet=appel&seance=${s.id}`}>
              <span style={{ flex: 1 }}><strong>{dateCourte(s.date)}</strong>{s.activiteId && ` · ${nomAct(s.activiteId)}`}<br /><span className="muet petit">{s.notes}</span></span>
              <span className="badge">{abs} absent(s)</span>
            </Link></li>
          );
        })}
      </ul>
    </div>
  );
}
