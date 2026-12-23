import { Link } from 'react-router-dom';
import { useListe, useUtilisateur } from '../../outils/useDonnees.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { dateCourte } from '../../outils/format.js';
import Icone, { TitrePage } from '../../composants/Icone.jsx';

export default function ChoixObservation() {
  const u = useUtilisateur();
  const { donnees: evaluations } = useListe('Evaluation', { statut: 'en_cours' });
  const { donnees: classes } = useListe('Classe', { archivee: false });
  if (u.role === 'consultation') return <div className="vide">Le profil Consultation n’a pas accès aux observations.</div>;
  const liste = evaluations.filter((e) => peutEcrireClasse(u, classes.find((c) => c.id === e.classeId)));
  return (
    <div>
      <TitrePage icone="observer" couleur="vert">Observations</TitrePage>
      <p className="muet">Choisissez une évaluation en cours.</p>
      {u.role === 'enseignant' && <p><Link className="btn teinte-evaluations avec-icone" to="/evaluations/nouvelle" data-nouvelle-eval-obs><Icone nom="ajouter" /> Nouvelle évaluation</Link></p>}
      {!liste.length && <div className="vide">Aucune évaluation en cours. <Link to="/evaluations">Démarrer une évaluation</Link></div>}
      <ul className="liste">
        {liste.map((e) => (
          <li key={e.id}><Link className="element" to={`/observations/${e.id}`} style={{ minHeight: 72 }}>
            <span style={{ flex: 1 }}><strong style={{ fontSize: '1.15rem' }}>{classes.find((c) => c.id === e.classeId)?.nom}</strong> · {e.nom}<br /><span className="muet petit">{dateCourte(e.dateDebut)} → {dateCourte(e.dateFin)}</span></span>
            <span aria-hidden style={{ fontSize: '1.5rem' }}>›</span>
          </Link></li>
        ))}
      </ul>
    </div>
  );
}
