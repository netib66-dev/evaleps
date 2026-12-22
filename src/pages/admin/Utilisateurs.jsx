import { useListe, useUtilisateur, useAction, useToast } from '../../outils/useDonnees.js';
import { modifier, journaliser } from '../../../lib/accesDonnees.js';
import { ROLES, LIBELLES_ROLES } from '../../../lib/droits.js';
import Toast from '../../composants/Toast.jsx';
import { TitrePage } from '../../composants/Icone.jsx';

export default function Utilisateurs() {
  const moi = useUtilisateur();
  const { donnees: utilisateurs } = useListe('Utilisateur');
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();
  const changer = (u, role) => executer(async () => {
    if (u.id === moi.id && !window.confirm('Vous allez perdre vos droits d’administrateur. Continuer ?')) return;
    await modifier('Utilisateur', u.id, { role });
    await journaliser('changement_role', 'Utilisateur', u.id, `${u.email} : ${u.role} → ${role}`);
    afficher('Rôle modifié');
  });
  return (
    <div>
      <TitrePage icone="utilisateurs" couleur="bleu">Utilisateurs</TitrePage>
      <p className="muet">Un nouveau compte reçoit le rôle Enseignant. Changez ici le rôle d’un utilisateur.</p>
      {erreur && <div className="message erreur">{erreur}</div>}
      <ul className="liste">
        {[...utilisateurs].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((u) => (
          <li key={u.id} className="element">
            <span style={{ flex: 1 }}><strong>{u.nom}</strong><br /><span className="muet petit">{u.email}</span></span>
            <select aria-label={`Rôle de ${u.nom}`} value={u.role} onChange={(e) => changer(u, e.target.value)} style={{ maxWidth: 200 }}>
              {ROLES.map((r) => <option key={r} value={r}>{LIBELLES_ROLES[r]}</option>)}
            </select>
          </li>
        ))}
      </ul>
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
