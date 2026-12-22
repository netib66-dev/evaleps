import { useState } from 'react';
import { useEcranAllume } from '../../outils/useEcranAllume.js';

const depart = [{ nom: 'Équipe A', points: 0, couleur: '#d64545' }, { nom: 'Équipe B', points: 0, couleur: '#2f6fd6' }];

export default function Score() {
  const [eq, setEq] = useState(depart);
  useEcranAllume(true);
  const ajouter = (i, n) => setEq((l) => l.map((e, k) => (k === i ? { ...e, points: Math.max(0, e.points + n) } : e)));
  return (
    <div className="pile">
      <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        {eq.map((e, i) => (
          <div key={i} className="carte pile" style={{ borderTop: `8px solid ${e.couleur}`, textAlign: 'center' }}>
            <input aria-label={`Nom de l’équipe ${i + 1}`} value={e.nom} onChange={(ev) => setEq((l) => l.map((x, k) => (k === i ? { ...x, nom: ev.target.value } : x)))} style={{ textAlign: 'center', fontWeight: 700 }} />
            <div style={{ fontSize: '6rem', fontWeight: 800, lineHeight: 1, color: e.couleur, fontVariantNumeric: 'tabular-nums' }} data-score={i}>{e.points}</div>
            <div className="ligne" style={{ gap: 6, justifyContent: 'center' }}>
              {[1, 2, 3].map((n) => <button key={n} type="button" className="btn principal-btn" style={{ minWidth: 64, minHeight: 56, fontSize: '1.2rem' }} onClick={() => ajouter(i, n)}>+{n}</button>)}
              <button type="button" className="btn" style={{ minHeight: 56 }} onClick={() => ajouter(i, -1)}>−1</button>
            </div>
          </div>
        ))}
      </div>
      <button type="button" className="btn" onClick={() => { if (window.confirm('Remettre les scores à 0 ?')) setEq((l) => l.map((e) => ({ ...e, points: 0 }))); }}>Remettre à 0</button>
    </div>
  );
}
