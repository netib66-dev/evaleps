import { useEffect, useState } from 'react';
import { useListe } from '../../outils/useDonnees.js';

/** Choisir une classe puis les élèves présents (inaptes décochés par défaut). Renvoie la sélection via `changer`. */
export default function ChoixEleves({ changer, libelle = 'Classe', classeInitiale = '' }) {
  const { donnees: classes } = useListe('Classe');
  const visibles = classes.filter((c) => !c.archivee).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const [classeId, setClasseId] = useState(classeInitiale);
  const { donnees: eleves } = useListe('Eleve', { classeId: classeId || '_' }, !!classeId);
  const actifs = eleves.filter((e) => e.actif !== false).sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  const [absents, setAbsents] = useState([]);
  useEffect(() => { setAbsents(eleves.filter((e) => e.aptitude === 'inapte').map((e) => e.id)); }, [eleves]);
  const presents = actifs.filter((e) => !absents.includes(e.id));
  useEffect(() => { changer(presents); }, [JSON.stringify(presents.map((e) => e.id))]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pile">
      <select aria-label={libelle} value={classeId} onChange={(e) => setClasseId(e.target.value)}>
        <option value="">{libelle} : choisir…</option>
        {visibles.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.anneeScolaire})</option>)}
      </select>
      {classeId && (
        <details>
          <summary style={{ cursor: 'pointer' }}>{presents.length} élève(s) présent(s) sur {actifs.length} — décocher les absents</summary>
          <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 4, marginTop: 8 }}>
            {actifs.map((e) => (
              <label key={e.id} className="case"><input type="checkbox" checked={!absents.includes(e.id)} onChange={(ev) => setAbsents((a) => (ev.target.checked ? a.filter((x) => x !== e.id) : [...a, e.id]))} />{e.prenom} {e.nom}{e.aptitude === 'inapte' ? ' (inapte)' : ''}</label>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

export const nomCourt = (e) => `${e.prenom} ${String(e.nom || '').charAt(0)}.`;

/** Noms courts d'une liste ; deux élèves qui auraient le même (« Zoé B. ») gardent leur nom complet. */
export function nomsCourts(liste) {
  const compte = {};
  liste.forEach((e) => { compte[nomCourt(e)] = (compte[nomCourt(e)] || 0) + 1; });
  return Object.fromEntries(liste.map((e) => [e.id, compte[nomCourt(e)] > 1 ? `${e.prenom} ${e.nom}` : nomCourt(e)]));
}
