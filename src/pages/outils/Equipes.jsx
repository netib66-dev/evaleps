import { useState } from 'react';
import { tirerEquipes } from '../../../lib/outils.js';
import ChoixEleves, { nomsCourts } from './ChoixEleves.jsx';
import Icone from '../../composants/Icone.jsx';

const COULEURS = ['#d64545', '#2f6fd6', '#2e9d5b', '#e0a100', '#8a4fd1', '#e0662b', '#1f9aa8', '#c2417f'];

export default function Equipes() {
  const [eleves, setEleves] = useState([]);
  const [nombre, setNombre] = useState(4);
  const [mixite, setMixite] = useState(true);
  const [equipes, setEquipes] = useState(null);
  const noms = nomsCourts(eleves);
  const tirer = () => setEquipes(tirerEquipes(eleves, Number(nombre), { mixite }));
  return (
    <div className="pile">
      <div className="carte pile" style={{ maxWidth: 560 }}>
        <ChoixEleves changer={(l) => { setEleves(l); setEquipes(null); }} />
        <div className="ligne" style={{ gap: 12, flexWrap: 'wrap' }}>
          <label className="ligne" style={{ gap: 6 }}>Équipes : <input type="number" min="2" max="12" value={nombre} onChange={(e) => setNombre(e.target.value)} style={{ width: 70 }} /></label>
          <label className="case"><input type="checkbox" checked={mixite} onChange={(e) => setMixite(e.target.checked)} />Mixité filles / garçons</label>
        </div>
        <button type="button" className="btn principal-btn" disabled={eleves.length < 2} onClick={tirer}><Icone nom="des" /> {equipes ? 'Retirer au sort' : 'Tirer au sort'}</button>
      </div>
      {equipes && (
        <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }} data-equipes>
          {equipes.map((q, i) => (
            <div key={i} className="carte" style={{ borderTop: `6px solid ${COULEURS[i % COULEURS.length]}` }}>
              <strong>Équipe {i + 1}</strong> <span className="muet petit">({q.length})</span>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{q.map((e) => <li key={e.id}>{noms[e.id]}</li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
