import { useState } from 'react';
import { TYPES_NUMERIQUES, repartitionPoids } from '../../../lib/bareme.js';
import { modifierBaremeEvaluation } from '../../../lib/serviceReferentiel.js';
import { LIBELLES_TYPE } from '../../outils/format.js';
import EditeurBareme from './EditeurBareme.jsx';

const nb = (x) => (Math.round(x * 100) / 100).toLocaleString('fr-FR');

/**
 * Modifier le barème de CETTE évaluation (en brouillon) : poids des compétences et des critères,
 * barèmes, essais. L'activité (référentiel) n'est pas modifiée.
 */
export default function BaremeEvaluation({ evaluation: ev, fermer, executer, afficher }) {
  const [copie, setCopie] = useState(() => JSON.parse(JSON.stringify(ev.copieCriteres || { competences: [] })));
  const noteMax = Number(ev.noteMax) || 20;
  const pc = repartitionPoids(copie.competences);
  const tous = copie.competences.flatMap((c) => c.criteres);
  const majComp = (i, modifs) => setCopie((x) => ({ ...x, competences: x.competences.map((c, j) => (j === i ? { ...c, ...modifs } : c)) }));
  const majCrit = (i, k, modifs) => setCopie((x) => ({ ...x, competences: x.competences.map((c, j) => (j !== i ? c : { ...c, criteres: c.criteres.map((r, l) => (l === k ? { ...r, ...modifs } : r)) })) }));
  const enregistrer = () => executer(async () => { await modifierBaremeEvaluation(ev.id, copie); afficher('Barème de l’évaluation enregistré'); fermer(); });

  return (
    <div data-edition-bareme>
      <div className="message info petit">Ces réglages ne valent que pour <strong>cette évaluation</strong>. L’activité et ses autres évaluations ne changent pas.</div>
      {copie.competences.map((c, i) => (
        <div className="carte" key={c.id}>
          <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 8 }}>
            <strong>{c.nom}</strong>
            <label className="ligne" style={{ gap: 6 }}><span className="petit">Poids</span>
              <input type="number" min="0" step="any" value={c.poids} onChange={(e) => majComp(i, { poids: e.target.value === '' ? '' : Number(e.target.value) })} style={{ width: 90 }} aria-label={`Poids de ${c.nom}`} />
              <span className="badge vert">{nb((pc[i] / 100) * noteMax)} / {noteMax} pts</span>
            </label>
          </div>
          {c.criteres.map((k, j) => (
            <details key={k.id} className="carte" style={{ marginTop: 8 }} data-critere-edition={k.id}>
              <summary style={{ cursor: 'pointer' }}><strong>{k.libelle}</strong> <span className="muet petit">· {LIBELLES_TYPE[k.typeSaisie]}{k.unite ? ` (${k.unite})` : ''}</span></summary>
              <div className="grille" style={{ marginTop: 8 }}>
                <label className="champ"><span>Poids du critère</span><input type="number" min="0" step="any" value={k.poids} onChange={(e) => majCrit(i, j, { poids: e.target.value === '' ? '' : Number(e.target.value) })} /></label>
                {k.typeSaisie !== 'texte' && (
                  <>
                    <label className="champ"><span>Nombre d’essais</span><input type="number" min="1" max="10" value={k.nbEssais || 1} onChange={(e) => majCrit(i, j, { nbEssais: Number(e.target.value) })} /></label>
                    <label className="champ"><span>Essai retenu</span>
                      <select value={k.essaiRetenu || 'meilleur'} onChange={(e) => majCrit(i, j, { essaiRetenu: e.target.value })}><option value="meilleur">Meilleur</option><option value="dernier">Dernier</option><option value="moyenne">Moyenne</option></select>
                    </label>
                  </>
                )}
              </div>
              <EditeurBareme critere={k} autresCriteres={tous.filter((x) => x.id !== k.id && TYPES_NUMERIQUES.includes(x.typeSaisie))} changer={(bareme) => majCrit(i, j, { bareme })} />
            </details>
          ))}
        </div>
      ))}
      <div className="actions-bas">
        <button type="button" className="btn vert" onClick={enregistrer} data-enregistrer-bareme>Enregistrer le barème</button>
        <button type="button" className="btn discret" onClick={fermer}>Annuler</button>
      </div>
    </div>
  );
}
