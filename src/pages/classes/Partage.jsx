import { useState } from 'react';
import { useListe, useAction, useToast } from '../../outils/useDonnees.js';
import { modifier, journaliser, lister } from '../../../lib/accesDonnees.js';
import { LIBELLES_ROLES } from '../../../lib/droits.js';
import Toast from '../../composants/Toast.jsx';

export default function Partage({ classe }) {
  const { donnees: utilisateurs } = useListe('Utilisateur');
  const [email, setEmail] = useState('');
  const [mode, setMode] = useState('lecture');
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();
  const nom = (id) => utilisateurs.find((u) => u.id === id);

  const partager = (e) => {
    e.preventDefault();
    executer(async () => {
      const cible = (await lister('Utilisateur')).find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!cible) throw new Error('Aucun compte avec cette adresse. Le collègue doit d’abord se connecter une fois.');
      if (cible.id === classe.enseignantId) throw new Error('Cette personne est déjà l’enseignant de la classe.');
      const modif = mode === 'modification' && cible.role === 'consultation' ? 'lecture' : mode;
      const mod = (classe.partageModificationIds || []).filter((x) => x !== cible.id);
      const lec = (classe.partageLectureIds || []).filter((x) => x !== cible.id);
      if (modif === 'modification') mod.push(cible.id); else lec.push(cible.id);
      await modifier('Classe', classe.id, { partageModificationIds: mod, partageLectureIds: lec });
      await journaliser('partage', 'Classe', classe.id, `${cible.email} : ${modif}`);
      setEmail('');
      afficher(modif !== mode ? 'Partagé en lecture seule (profil Consultation)' : 'Classe partagée');
    });
  };

  const retirer = (id) => executer(async () => {
    await modifier('Classe', classe.id, {
      partageModificationIds: (classe.partageModificationIds || []).filter((x) => x !== id),
      partageLectureIds: (classe.partageLectureIds || []).filter((x) => x !== id),
    });
    await journaliser('fin_partage', 'Classe', classe.id, nom(id)?.email || id);
    afficher('Partage retiré');
  });

  const partages = [
    ...(classe.partageModificationIds || []).map((id) => ({ id, mode: 'Modification' })),
    ...(classe.partageLectureIds || []).map((id) => ({ id, mode: 'Lecture seule' })),
  ];

  return (
    <div>
      <form className="carte" onSubmit={partager}>
        <h2 style={{ marginTop: 0 }}>Partager la classe</h2>
        <label className="champ"><span>E-mail du collègue</span><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <div className="ligne">
          <label className="case"><input type="radio" name="mode" checked={mode === 'modification'} onChange={() => setMode('modification')} style={{ width: 24, height: 24 }} />Modification</label>
          <label className="case"><input type="radio" name="mode" checked={mode === 'lecture'} onChange={() => setMode('lecture')} style={{ width: 24, height: 24 }} />Lecture seule</label>
        </div>
        {erreur && <div className="message erreur">{erreur}</div>}
        <button className="btn vert" type="submit">Partager</button>
      </form>
      <h2>Partagée avec</h2>
      {!partages.length && <div className="vide">Cette classe n’est partagée avec personne.</div>}
      <ul className="liste">
        {partages.map((p) => (
          <li key={p.id} className="element">
            <span style={{ flex: 1 }}><strong>{nom(p.id)?.nom || 'Compte inconnu'}</strong><br /><span className="muet petit">{nom(p.id)?.email} · {LIBELLES_ROLES[nom(p.id)?.role] || ''}</span></span>
            <span className="badge">{p.mode}</span>
            <button type="button" className="btn danger discret" onClick={() => retirer(p.id)}>Retirer</button>
          </li>
        ))}
      </ul>
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
