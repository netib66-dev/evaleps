import { Link } from 'react-router-dom';
import { useListe, useAction, useToast } from '../../outils/useDonnees.js';
import { modifier, journaliser } from '../../../lib/accesDonnees.js';
import Toast from '../../composants/Toast.jsx';
import { TitrePage } from '../../composants/Icone.jsx';

export default function ClassesAdmin() {
  const { donnees: classes } = useListe('Classe');
  const { donnees: utilisateurs } = useListe('Utilisateur');
  const enseignants = utilisateurs.filter((u) => u.role === 'enseignant');
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();
  const nom = (id) => utilisateurs.find((u) => u.id === id)?.nom || '—';
  const reattribuer = (c, enseignantId) => executer(async () => {
    await modifier('Classe', c.id, { enseignantId, partageModificationIds: (c.partageModificationIds || []).filter((x) => x !== enseignantId), partageLectureIds: (c.partageLectureIds || []).filter((x) => x !== enseignantId) });
    await journaliser('reattribution', 'Classe', c.id, `${c.nom} : ${nom(c.enseignantId)} → ${nom(enseignantId)}`);
    afficher('Classe réattribuée');
  });
  return (
    <div>
      <TitrePage icone="etablissement" couleur="bleu">Toutes les classes</TitrePage>
      {erreur && <div className="message erreur">{erreur}</div>}
      <ul className="liste">
        {[...classes].sort((a, b) => `${b.anneeScolaire}${a.nom}`.localeCompare(`${a.anneeScolaire}${b.nom}`, 'fr', { numeric: true })).map((c) => (
          <li key={c.id} className="element">
            <span style={{ flex: 1 }}><Link to={`/classes/${c.id}`}><strong>{c.nom}</strong></Link> <span className="muet petit">{c.anneeScolaire}{c.archivee ? ' · archivée' : ''}</span></span>
            <label className="petit">Enseignant
              <select aria-label={`Enseignant de ${c.nom}`} value={c.enseignantId} onChange={(e) => reattribuer(c, e.target.value)} style={{ maxWidth: 220 }}>
                {!enseignants.some((u) => u.id === c.enseignantId) && <option value={c.enseignantId}>{nom(c.enseignantId)}</option>}
                {enseignants.map((u) => <option key={u.id} value={u.id}>{u.nom}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
