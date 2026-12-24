import { useListe } from '../../outils/useDonnees.js';
import { dateHeure } from '../../outils/format.js';
import { TitrePage } from '../../composants/Icone.jsx';

const LIBELLES = {
  suppression: 'Suppression', partage: 'Partage', fin_partage: 'Fin de partage', ajustement_note: 'Note ajustée',
  verrouillage_notes: 'Notes verrouillées', deverrouillage_notes: 'Notes déverrouillées', reouverture: 'Réouverture', cloture: 'Clôture',
  reattribution: 'Réattribution', changement_role: 'Changement de rôle', archivage_annee: 'Archivage', suppression_annee: 'Suppression d’année',
  export_donnees_eleve: 'Export des données d’un élève',
};

export default function Journal() {
  const { donnees } = useListe('Journal');
  const { donnees: utilisateurs } = useListe('Utilisateur');
  const nom = (id) => utilisateurs.find((u) => u.id === id)?.nom || id;
  const liste = [...donnees].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return (
    <div>
      <TitrePage icone="journal" couleur="bleu">Journal</TitrePage>
      <p className="muet">Suppressions, partages, ajustements de notes verrouillées et autres actions sensibles.</p>
      {!liste.length && <div className="vide">Journal vide.</div>}
      <ul className="liste">
        {liste.map((j) => (
          <li key={j.id} className="element" style={{ alignItems: 'flex-start' }}>
            <span style={{ flex: 1 }}>
              <strong>{LIBELLES[j.action] || j.action}</strong> · {j.entite === 'Eleve' ? 'Élève' : j.entite}{j.details ? ` · ${j.details}` : ''}<br />
              <span className="muet petit">{dateHeure(j.date)} · {nom(j.utilisateurId)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
