import { useState } from 'react';
import { vitesseEtAllure, tempsDePassage, distancePourDuree, lireDuree, formatTemps } from '../../../lib/outils.js';

const virgule = (x, n = 1) => x.toFixed(n).replace('.', ',');
const sec = (s) => formatTemps(s * 1000);

function Vitesse() {
  const [f, setF] = useState({ distance: '', temps: '' });
  const r = vitesseEtAllure(f.distance, lireDuree(f.temps));
  return (
    <div className="carte pile">
      <strong>Distance et temps → vitesse</strong>
      <div className="grille" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <label className="champ"><span>Distance (m)</span><input inputMode="decimal" value={f.distance} onChange={(e) => setF({ ...f, distance: e.target.value })} placeholder="ex. 1200" /></label>
        <label className="champ"><span>Temps (min:s)</span><input inputMode="decimal" value={f.temps} onChange={(e) => setF({ ...f, temps: e.target.value })} placeholder="ex. 6:00" /></label>
      </div>
      {r ? <div className="message info" data-resultat-vitesse>{virgule(r.vitesse, 2)} km/h · allure {formatTemps(r.allure * 1000, { dixiemes: false })} au km</div>
        : <p className="petit muet" style={{ margin: 0 }}>Saisissez une distance et un temps.</p>}
    </div>
  );
}

function Projet() {
  const [f, setF] = useState({ vma: '', pourcentage: '80', mode: 'distance', distance: '1000', duree: '6:00', pas: '50' });
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const v = Number(String(f.vma).replace(',', '.')) * (Number(f.pourcentage) / 100);
  const distance = f.mode === 'distance' ? f.distance : distancePourDuree(v, lireDuree(f.duree));
  const r = tempsDePassage({ vma: f.vma, pourcentage: f.pourcentage, distance, pas: f.pas });
  return (
    <div className="carte pile">
      <strong>Projet de course : VMA et % → temps à chaque plot</strong>
      <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))' }}>
        <label className="champ"><span>VMA (km/h)</span><input inputMode="decimal" value={f.vma} onChange={maj('vma')} placeholder="ex. 12" /></label>
        <label className="champ"><span>% de VMA</span><input inputMode="decimal" value={f.pourcentage} onChange={maj('pourcentage')} /></label>
        <label className="champ"><span>Plots tous les (m)</span><input inputMode="decimal" value={f.pas} onChange={maj('pas')} /></label>
        <label className="champ"><span>Projet en</span>
          <select value={f.mode} onChange={maj('mode')}><option value="distance">distance</option><option value="duree">durée</option></select>
        </label>
        {f.mode === 'distance'
          ? <label className="champ"><span>Distance (m)</span><input inputMode="decimal" value={f.distance} onChange={maj('distance')} /></label>
          : <label className="champ"><span>Durée (min:s)</span><input inputMode="decimal" value={f.duree} onChange={maj('duree')} /></label>}
      </div>
      {r ? (
        <>
          <div className="message info" data-resultat-projet>
            Vitesse visée {virgule(r.vitesse, 1)} km/h · {sec(r.parPlot)} entre deux plots ·{' '}
            {f.mode === 'distance' ? `temps total ${sec(r.tempsTotal)}` : `distance à parcourir ${distance} m`}
          </div>
          <div className="scroll" style={{ maxHeight: 320, overflow: 'auto' }}>
            <table><thead><tr><th>Plot</th><th>Temps de passage</th></tr></thead>
              <tbody>{r.passages.slice(0, 200).map((p) => <tr key={p.distance}><td>{p.distance} m</td><td>{sec(p.temps)}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      ) : <p className="petit muet" style={{ margin: 0 }}>Saisissez la VMA.</p>}
    </div>
  );
}

export default function Calculs() {
  return <div className="grille" style={{ alignItems: 'start' }}><Vitesse /><Projet /></div>;
}
