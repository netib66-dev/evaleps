import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatTemps } from '../../../lib/outils.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

const CLE = 'evaleps:outil:sixchronos:v1';
export const NB_MAX = 12;
const COULEURS = ['#d64545', '#2f6fd6', '#2e9d5b', '#e0a100', '#8a4fd1', '#1f9aa8', '#d4682a', '#5a6b7d', '#c2418d', '#3d8b3d', '#2a4f9e', '#9a7b18'];
const vide = (n) => Array.from({ length: n }, (_, i) => ({ nom: `Chrono ${i + 1}`, depart: null, cumul: 0, tours: [] }));
const lire = () => { try { const x = JSON.parse(sessionStorage.getItem(CLE)); return Array.isArray(x) && x.length >= 1 && x.length <= NB_MAX ? x : null; } catch { return null; } };
const utilises = (l) => !!l && l.some((c) => c.depart !== null || c.cumul > 0 || c.tours.length);

/** Choix du nombre de chronos, à chaque ouverture de l’outil. */
function ChoixNombre({ enCours, choisir, reprendre }) {
  return (
    <div className="carte pile" data-choix-nombre>
      <strong>Combien de chronos ?</strong>
      <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: 8 }}>
        {Array.from({ length: NB_MAX }, (_, i) => (
          <button key={i} type="button" className="btn" data-nombre={i + 1} style={{ minHeight: 60, fontSize: '1.3rem', fontWeight: 800, borderTop: `5px solid ${COULEURS[i]}` }} onClick={() => choisir(i + 1)}>{i + 1}</button>
        ))}
      </div>
      {enCours && <button type="button" className="btn principal-btn" onClick={reprendre}><Icone nom="reprendre" /> Reprendre les {enCours.length} chronos en cours</button>}
    </div>
  );
}
const temps = (c, maintenant) => c.cumul + (c.depart !== null ? maintenant - c.depart : 0);

/** Chronomètres indépendants (1 à 12, nombre choisi à l’ouverture) : chacun son départ, son arrêt, ses temps intermédiaires. */
export default function SixChronos() {
  const [enCours] = useState(() => { const l = lire(); return utilises(l) ? l : null; });
  const [chronos, setChronos] = useState(null);
  if (!chronos) return <ChoixNombre enCours={enCours} reprendre={() => setChronos(enCours)} choisir={(n) => setChronos(vide(n))} />;
  return <Chronos chronos={chronos} setChronos={setChronos} changer={() => setChronos(null)} />;
}

/** Jusqu’à 6 chronos : la grille remplit la hauteur de l’écran, sans défilement, avec de gros boutons. */
const NB_PLEIN_ECRAN = 6;
function useHauteurDisponible(ref, actif) {
  const [h, setH] = useState(null);
  useLayoutEffect(() => {
    if (!actif) return undefined;
    const mesurer = () => {
      const el = ref.current; if (!el) return;
      const haut = el.getBoundingClientRect().top + window.scrollY;
      const nav = document.querySelector('.onglets-bas');
      const bas = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().height : 0;
      setH(Math.max(260, window.innerHeight - haut - bas - 12));
      requestAnimationFrame(() => { const trop = document.documentElement.scrollHeight - window.innerHeight; if (trop > 0) setH((x) => Math.max(260, x - trop)); });
    };
    mesurer(); window.addEventListener('resize', mesurer);
    return () => window.removeEventListener('resize', mesurer);
  }, [ref, actif]);
  return h;
}

function Chronos({ chronos, setChronos, changer }) {
  const grille = useRef(null);
  const plein = chronos.length <= NB_PLEIN_ECRAN;
  const hauteur = useHauteurDisponible(grille, plein);
  const [largeur, setLargeur] = useState(() => window.innerWidth);
  useEffect(() => { const f = () => setLargeur(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const n = chronos.length;
  const paysage = hauteur && largeur > hauteur;
  const colonnes = n === 1 ? 1 : n === 2 ? (paysage ? 2 : 1) : n <= 4 ? 2 : (paysage ? 3 : 2);
  const rangees = Math.ceil(n / colonnes);
  const hCase = plein && hauteur ? (hauteur - (rangees - 1) * 10) / rangees : null;
  const lCase = grille.current ? (grille.current.clientWidth - (colonnes - 1) * 10) / colonnes : largeur / colonnes;
  const etroit = plein && lCase < 260;
  const serre = plein && hCase && hCase < 180;
  const taillePolice = hCase ? Math.max(1.6, Math.min(5, hCase / 70, (lCase - 24) / 60)) : 2.6;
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
      <div className="ligne" style={plein ? { gap: 6, display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'max-content', overflowX: 'auto', fontSize: '0.9rem', whiteSpace: 'nowrap' } : { gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="btn principal-btn" onClick={() => { bip({ frequence: 1200, duree: 0.3 }); tous(lancer); }}><Icone nom="lecture" /> Tout démarrer</button>
        <button type="button" className="btn danger" disabled={!actifs} onClick={() => tous(stopper)}><Icone nom="stop" /> Tout arrêter</button>
        <button type="button" className="btn" disabled={actifs} onClick={() => { if (window.confirm(`Remettre les ${chronos.length} chronos à zéro ?`)) setChronos((l) => l.map((c) => ({ ...c, depart: null, cumul: 0, tours: [] }))); }}><Icone nom="zero" /> Tout à zéro</button>
        <button type="button" className="btn discret" disabled={actifs} onClick={() => { if (!utilises(chronos) || window.confirm('Changer le nombre de chronos ? Les temps affichés seront effacés.')) { try { sessionStorage.removeItem(CLE); } catch { /* sans stockage */ } changer(); } }}><Icone nom="nombre" /> Changer le nombre ({chronos.length})</button>
      </div>
      <div ref={grille} className="grille" data-plein-ecran={plein ? 'oui' : 'non'} style={plein ? { gridTemplateColumns: `repeat(${colonnes}, 1fr)`, gridTemplateRows: `repeat(${rangees}, 1fr)`, gap: 10, height: hauteur || undefined } : { gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 10 }}>
        {chronos.map((c, i) => {
          const t = temps(c, maintenant);
          const enCours = c.depart !== null;
          return (
            <div key={i} className={plein ? 'carte' : 'carte pile'} style={plein ? { margin: 0, borderTop: `8px solid ${COULEURS[i % COULEURS.length]}`, display: 'flex', flexDirection: 'column', gap: serre ? 3 : 6, minHeight: 0, overflow: 'hidden', padding: serre ? 6 : 10 } : { margin: 0, borderTop: `8px solid ${COULEURS[i % COULEURS.length]}`, gap: 6 }} data-six-chrono={i + 1}>
              <input aria-label={`Nom du chrono ${i + 1}`} value={c.nom} onChange={(e) => maj(i, () => ({ nom: e.target.value }))} style={{ fontWeight: 700, ...(plein ? { padding: serre ? '1px 6px' : '4px 8px', minHeight: 0, fontSize: serre ? '0.8rem' : etroit ? '0.85rem' : undefined, flexShrink: 0 } : {}) }} />
              <div style={{ fontSize: `${taillePolice}rem`, lineHeight: 1.05, fontWeight: 800, textAlign: 'center', fontVariantNumeric: 'tabular-nums', color: enCours ? COULEURS[i % COULEURS.length] : undefined }} data-temps>{formatTemps(t)}</div>
              <div className={plein ? undefined : 'ligne'} style={plein ? { flex: 1, minHeight: 70, display: 'grid', gridTemplateColumns: etroit ? '1fr 1fr' : '2fr 1fr', gridTemplateRows: etroit ? '2fr 1fr' : '1fr 1fr', gap: 6 } : { gap: 6 }}>
                <button type="button" className={`btn ${enCours ? 'danger' : 'principal-btn'}`} style={{ flex: 2, gridRow: plein && !etroit ? '1 / span 2' : undefined, gridColumn: etroit ? '1 / span 2' : undefined, minHeight: plein ? 0 : 64, whiteSpace: 'nowrap', fontSize: plein ? `${Math.max(1.2, taillePolice * 0.42)}rem` : '1.1rem', fontWeight: 800 }} onClick={() => basculer(i)}>{avecIcone(enCours ? '■ Stop' : t ? '▶ Reprendre' : '▶ Départ')}</button>
                <button type="button" className="btn" style={{ flex: 1, minHeight: plein ? 0 : 64, padding: plein ? 2 : undefined, whiteSpace: 'nowrap', fontSize: plein ? `${Math.max(0.95, taillePolice * 0.26)}rem` : undefined, fontWeight: 700 }} disabled={!enCours} onClick={() => { vibrer(30); maj(i, (x, n) => ({ tours: [...x.tours, temps(x, n)] })); }}><Icone nom="chrono" /> Tour</button>
                <button type="button" className="btn discret" style={{ minHeight: plein ? 0 : 64, padding: plein ? 2 : undefined, fontSize: plein ? '1.4rem' : undefined }} disabled={enCours || (!t && !c.tours.length)} aria-label={`Remettre le chrono ${i + 1} à zéro`} onClick={() => maj(i, () => ({ cumul: 0, tours: [] }))}><Icone nom="zero" /></button>
              </div>
              {c.tours.length > 0 && (
                <ol className="petit" start={plein ? Math.max(1, c.tours.length - (serre ? 0 : 1)) : undefined} style={{ margin: 0, paddingLeft: 22, maxHeight: plein ? (serre ? 20 : 44) : 110, overflow: 'auto', flexShrink: 0 }}>
                  {c.tours.map((x, k) => (plein && k < c.tours.length - (serre ? 1 : 2) ? null : <li key={k}>{formatTemps(x)}{k ? <span className="muet"> (+{formatTemps(x - c.tours[k - 1])})</span> : null}</li>))}
                </ol>
              )}
            </div>
          );
        })}
      </div>
      <p className="petit muet" style={{ margin: 0, display: plein ? 'none' : undefined }}>Chaque chrono part et s’arrête seul ; « Tour » note un temps intermédiaire sans l’arrêter. Les temps restent si la page se recharge : à la réouverture, « Reprendre les chronos en cours » les retrouve.</p>
    </div>
  );
}
