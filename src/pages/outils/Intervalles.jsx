import { useEffect, useRef, useState } from 'react';
import { programmeIntervalles, etapeA, formatTemps } from '../../../lib/outils.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

export default function Intervalles() {
  const [r, setR] = useState({ travail: 30, recup: 30, repetitions: 10 });
  const [depart, setDepart] = useState(null); // horodatage du départ (en tenant compte des pauses)
  const [pause, setPause] = useState(null); // secondes écoulées au moment de la pause
  const [, tic] = useState(0);
  const dernier = useRef({ index: -1, seconde: null });
  const programme = programmeIntervalles(r);
  const enCours = depart !== null;
  useEcranAllume(enCours && pause === null);
  useEffect(() => { if (!enCours || pause !== null) return undefined; const t = setInterval(() => tic((x) => x + 1), 100); return () => clearInterval(t); }, [enCours, pause]);
  const ecoule = enCours ? (pause ?? (Date.now() - depart) / 1000) : 0;
  const etape = enCours ? etapeA(programme, ecoule) : null;
  const fini = enCours && !etape;

  // Sons : changement d'étape, décompte 3-2-1, fin.
  useEffect(() => {
    if (!enCours || pause !== null) return;
    if (fini) { if (dernier.current.index !== 'fin') { bip({ frequence: 660, duree: 0.8 }); vibrer(600); dernier.current.index = 'fin'; } return; }
    if (etape.index !== dernier.current.index) {
      dernier.current = { index: etape.index, seconde: null };
      bip({ frequence: etape.type === 'travail' ? 1200 : 500, duree: 0.4 }); vibrer(300);
    }
    const s = Math.ceil(etape.restant);
    if (s <= 3 && s >= 1 && dernier.current.seconde !== s) { dernier.current.seconde = s; bip({ frequence: 900, duree: 0.08, volume: 0.25 }); }
  });

  const lancer = () => { preparerSon(); dernier.current = { index: -1, seconde: null }; setPause(null); setDepart(Date.now()); };
  const champ = (k, label) => (
    <label className="champ"><span>{label}</span><input type="number" min={k === 'recup' ? 0 : 1} value={r[k]} onChange={(e) => setR({ ...r, [k]: e.target.value })} /></label>
  );

  if (!enCours) {
    return (
      <div className="carte pile" style={{ maxWidth: 480 }}>
        <div className="grille" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          {champ('travail', 'Travail (s)')}{champ('recup', 'Récupération (s)')}{champ('repetitions', 'Répétitions')}
        </div>
        <div className="ligne" style={{ gap: 6, flexWrap: 'wrap' }}>
          {[[30, 30, 10, '30/30'], [15, 15, 12, '15/15'], [45, 15, 8, '45/15'], [60, 60, 6, '1 min / 1 min']].map(([t, rc, n, l]) => (
            <button key={l} type="button" className="btn petit" onClick={() => setR({ travail: t, recup: rc, repetitions: n })}>{l}</button>
          ))}
        </div>
        <p className="muet" style={{ margin: 0 }}>Durée totale : {formatTemps(programme.total * 1000, { dixiemes: false })}</p>
        <button type="button" className="btn principal-btn plein" onClick={lancer}><Icone nom="lecture" /> Démarrer</button>
      </div>
    );
  }

  const couleur = fini ? 'var(--texte-2)' : etape.type === 'travail' ? 'var(--vert)' : 'var(--bleu)';
  return (
    <div className="carte pile" style={{ textAlign: 'center', borderColor: couleur, borderWidth: 3 }} data-intervalle={fini ? 'fin' : etape.type}>
      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: couleur }}>{fini ? 'Terminé !' : etape.type === 'travail' ? 'TRAVAIL' : 'RÉCUPÉRATION'}</div>
      {!fini && <div style={{ fontSize: '6rem', fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: couleur }}>{Math.ceil(etape.restant)}</div>}
      {!fini && <div className="muet">Répétition {etape.repetition} / {programme.etapes.filter((e) => e.type === 'travail').length}</div>}
      <div className="ligne" style={{ gap: 8, justifyContent: 'center' }}>
        {!fini && (pause === null
          ? <button type="button" className="btn" onClick={() => setPause((Date.now() - depart) / 1000)}><Icone nom="pause" /> Pause</button>
          : <button type="button" className="btn principal-btn" onClick={() => { setDepart(Date.now() - pause * 1000); setPause(null); }}><Icone nom="lecture" /> Reprendre</button>)}
        <button type="button" className="btn" onClick={() => { setDepart(null); setPause(null); }}>{avecIcone(fini ? 'Recommencer' : '■ Arrêter')}</button>
      </div>
    </div>
  );
}
