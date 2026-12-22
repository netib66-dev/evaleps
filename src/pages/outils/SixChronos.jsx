import { useEffect, useState } from 'react';
import { formatTemps } from '../../../lib/outils.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';

const CLE = 'evaleps:outil:sixchronos:v1';
const NB = 6;
const COULEURS = ['#d64545', '#2f6fd6', '#2e9d5b', '#e0a100', '#8a4fd1', '#1f9aa8'];
const vide = () => Array.from({ length: NB }, (_, i) => ({ nom: `Chrono ${i + 1}`, depart: null, cumul: 0, tours: [] }));
const lire = () => { try { const x = JSON.parse(sessionStorage.getItem(CLE)); return Array.isArray(x) && x.length === NB ? x : null; } catch { return null; } };
const temps = (c, maintenant) => c.cumul + (c.depart !== null ? maintenant - c.depart : 0);

/** Six chronomètres indépendants : chacun son départ, son arrêt, ses temps intermédiaires. */
export default function SixChronos() {
  const [chronos, setChronos] = useState(() => lire() || vide());
  const [, tic] = useState(0);
  useEffect(() => { try { sessionStorage.setItem(CLE, JSON.stringify(chronos)); } catch { /* sans stockage */ } }, [chronos]);
  const actifs = chronos.some((c) => c.depart !== null);
  useEcranAllume(actifs);
  useEffect(() => { if (!actifs) return undefined; const t = setInterval(() => tic((x) => x + 1), 100); return () => clearInterval(t); }, [actifs]);
  const maintenant = Date.now();
  const maj = (i, f) => setChronos((l) => l.map((c, k) => (k === i ? { ...c, ...f(c, Date.now()) } : c)));
  const lancer = (c, t) => (c.depart === null ? { depart: t } : {});
  const stopper = (c, t) => (c.depart !== null ? { cumul: c.cumul + t - c.depart, depart: null } : {});
  const basculer = (i) => { preparerSon(); vibrer(40); bip({ frequence: chronos[i].depart === null ? 1200 : 600, duree: 0.08, volume: 0.25 }); maj(i, (c, t) => (c.depart === null ? lancer(c, t) : stopper(c, t))); };
  const tous = (f) => { preparerSon(); const t = Date.now(); setChronos((l) => l.map((c) => ({ ...c, ...f(c, t) }))); };

  return (
    <div className="pile">
      <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn principal-btn" onClick={() => { bip({ frequence: 1200, duree: 0.3 }); tous(lancer); }}>▶ Tout démarrer</button>
        <button type="button" className="btn danger" disabled={!actifs} onClick={() => tous(stopper)}>■ Tout arrêter</button>
        <button type="button" className="btn" disabled={actifs} onClick={() => { if (window.confirm('Remettre les 6 chronos à zéro ?')) setChronos((l) => l.map((c) => ({ ...c, depart: null, cumul: 0, tours: [] }))); }}>Tout remettre à zéro</button>
      </div>
      <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 10 }}>
        {chronos.map((c, i) => {
          const t = temps(c, maintenant);
          const enCours = c.depart !== null;
          return (
            <div key={i} className="carte pile" style={{ margin: 0, borderTop: `8px solid ${COULEURS[i]}`, gap: 6 }} data-six-chrono={i + 1}>
              <input aria-label={`Nom du chrono ${i + 1}`} value={c.nom} onChange={(e) => maj(i, () => ({ nom: e.target.value }))} style={{ fontWeight: 700 }} />
              <div style={{ fontSize: '2.6rem', fontWeight: 800, textAlign: 'center', fontVariantNumeric: 'tabular-nums', color: enCours ? COULEURS[i] : undefined }} data-temps>{formatTemps(t)}</div>
              <div className="ligne" style={{ gap: 6 }}>
                <button type="button" className={`btn ${enCours ? 'danger' : 'principal-btn'}`} style={{ flex: 2, minHeight: 64, fontSize: '1.1rem' }} onClick={() => basculer(i)}>{enCours ? '■ Stop' : t ? '▶ Reprendre' : '▶ Départ'}</button>
                <button type="button" className="btn" style={{ flex: 1, minHeight: 64 }} disabled={!enCours} onClick={() => { vibrer(30); maj(i, (x, n) => ({ tours: [...x.tours, temps(x, n)] })); }}>⏱ Tour</button>
                <button type="button" className="btn discret" style={{ minHeight: 64 }} disabled={enCours || (!t && !c.tours.length)} aria-label={`Remettre le chrono ${i + 1} à zéro`} onClick={() => maj(i, () => ({ cumul: 0, tours: [] }))}>↺</button>
              </div>
              {c.tours.length > 0 && (
                <ol className="petit" style={{ margin: 0, paddingLeft: 22, maxHeight: 110, overflow: 'auto' }}>
                  {c.tours.map((x, k) => <li key={k}>{formatTemps(x)}{k ? <span className="muet"> (+{formatTemps(x - c.tours[k - 1])})</span> : null}</li>)}
                </ol>
              )}
            </div>
          );
        })}
      </div>
      <p className="petit muet" style={{ margin: 0 }}>Chaque chrono part et s’arrête seul ; « Tour » note un temps intermédiaire sans l’arrêter. Les temps restent si la page se recharge.</p>
    </div>
  );
}
