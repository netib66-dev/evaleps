import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useListe } from '../outils/useDonnees.js';
import { normaliser } from '../../lib/importCsv.js';

/** Recherche globale d'élève (2 lettres minimum) dans les classes accessibles. */
export default function Recherche() {
  const [texte, setTexte] = useState('');
  const [ouvert, setOuvert] = useState(false);
  const actif = texte.trim().length >= 2;
  const { donnees: eleves } = useListe('Eleve', { actif: true }, actif);
  const { donnees: classes } = useListe('Classe', {}, actif);
  const { donnees: groupes } = useListe('Groupe', {}, actif);
  const location = useLocation();
  const [cheminPrec, setCheminPrec] = useState(location.pathname);
  if (cheminPrec !== location.pathname) { setCheminPrec(location.pathname); setTexte(''); }

  const resultats = useMemo(() => {
    if (!actif) return [];
    const q = normaliser(texte);
    return eleves
      .filter((e) => normaliser(`${e.nom} ${e.prenom}`).includes(q) || normaliser(`${e.prenom} ${e.nom}`).includes(q))
      .slice(0, 12)
      .map((e) => ({
        ...e,
        classe: classes.find((c) => c.id === e.classeId)?.nom || '',
        groupes: groupes.filter((g) => (g.eleveIds || []).includes(e.id)).map((g) => g.nom).join(', '),
      }));
  }, [actif, texte, eleves, classes, groupes]);

  return (
    <div className="recherche">
      <input
        type="search" placeholder="Rechercher un élève…" aria-label="Rechercher un élève" value={texte}
        onChange={(e) => { setTexte(e.target.value); setOuvert(true); }} onFocus={() => setOuvert(true)}
        onBlur={() => setTimeout(() => setOuvert(false), 200)}
      />
      {ouvert && actif && (
        <div className="resultats" role="listbox">
          {resultats.length === 0 && <div style={{ padding: 14 }} className="muet">Aucun élève trouvé</div>}
          {resultats.map((e) => (
            <Link key={e.id} to={`/eleves/${e.id}`} onClick={() => setTexte('')}>
              <strong>{e.nom} {e.prenom}</strong>
              <small>{e.classe}{e.groupes ? ` · ${e.groupes}` : ''}</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
