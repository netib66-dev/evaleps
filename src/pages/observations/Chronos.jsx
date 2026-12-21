import { useEffect, useState } from 'react';
import { formaterTemps } from '../../../lib/temps.js';

/** Temps écoulé calculé depuis l'heure de départ (fiable écran verrouillé ou onglet changé). */
export function useTempsEcoule(depart) {
  const [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => {
    if (!depart) return undefined;
    const t = setInterval(() => setMaintenant(Date.now()), 50);
    const visible = () => setMaintenant(Date.now());
    document.addEventListener('visibilitychange', visible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', visible); };
  }, [depart]);
  return depart ? Math.max(0, (maintenant - depart) / 1000) : 0;
}

function useDepartPersistant(cle) {
  const [depart, setDepart] = useState(() => Number(localStorage.getItem(cle)) || null);
  const changer = (v) => { if (v) localStorage.setItem(cle, String(v)); else localStorage.removeItem(cle); setDepart(v); };
  return [depart, changer];
}

const arrondi = (s) => Math.round(s * 100) / 100;

/** Chronomètre individuel : Démarrer, Tour, Arrêt (l'arrêt enregistre le temps). */
export function ChronoIndividuel({ cle, enregistrer }) {
  const [depart, setDepart] = useDepartPersistant(`evaleps:chrono:${cle}`);
  const [tours, setTours] = useState([]);
  const ecoule = useTempsEcoule(depart);
  return (
    <div className="carte" style={{ background: 'var(--bleu-clair)', marginBottom: 8 }}>
      <div style={{ fontSize: '2rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums', textAlign: 'center' }} aria-live="off">{formaterTemps(ecoule)}</div>
      <div className="ligne" style={{ justifyContent: 'center' }}>
        {!depart && <button type="button" className="btn vert" onClick={() => { setTours([]); setDepart(Date.now()); }}>Démarrer</button>}
        {depart && <button type="button" className="btn" onClick={() => setTours([...tours, arrondi((Date.now() - depart) / 1000)])}>Tour</button>}
        {depart && <button type="button" className="btn orange" onClick={() => { const t = arrondi((Date.now() - depart) / 1000); setDepart(null); enregistrer(t); }}>Arrêt</button>}
      </div>
      {tours.length > 0 && <p className="petit muet" style={{ textAlign: 'center' }}>Tours : {tours.map((t, i) => `${i + 1}) ${formaterTemps(i ? t - tours[i - 1] : t)}`).join(' · ')}</p>}
    </div>
  );
}

/** Chronomètre de groupe : un départ, une touche par élève à l'arrivée. */
export function ChronoGroupe({ cle, eleves, dejaArrives, enregistrer }) {
  const [depart, setDepart] = useDepartPersistant(`evaleps:chronogroupe:${cle}`);
  const ecoule = useTempsEcoule(depart);
  return (
    <div className="carte" style={{ borderColor: 'var(--bleu)', borderWidth: 2 }}>
      <div className="ligne entre">
        <strong>Chronomètre de groupe</strong>
        <span style={{ fontSize: '1.8rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formaterTemps(ecoule)}</span>
      </div>
      <div className="ligne" style={{ margin: '8px 0' }}>
        {!depart
          ? <button type="button" className="btn vert plein" onClick={() => setDepart(Date.now())}>Départ</button>
          : <button type="button" className="btn orange plein" onClick={() => window.confirm('Arrêter le chronomètre de groupe ?') && setDepart(null)}>Arrêter</button>}
      </div>
      {depart && (
        <>
          <p className="muet petit">Touchez le nom de chaque élève à l’arrivée.</p>
          <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
            {eleves.map((e) => {
              const arrive = dejaArrives[e.id];
              return (
                <button key={e.id} type="button" className={`btn ${arrive !== undefined ? 'vert' : ''}`} style={{ minHeight: 64, flexDirection: 'column', gap: 0 }}
                  onClick={() => enregistrer(e, arrondi((Date.now() - depart) / 1000))}>
                  <span>{e.prenom} {e.nom.slice(0, 1)}.</span>
                  {arrive !== undefined && <small>{formaterTemps(arrive)}</small>}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
