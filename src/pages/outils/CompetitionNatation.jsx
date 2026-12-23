import { useEffect, useState } from 'react';
import { formatTemps, classer } from '../../../lib/outils.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

const CLE = 'evaleps:outil:competition:v2';
const NB = 6;
const MEDAILLES = { 1: '🥇', 2: '🥈', 3: '🥉' };
const COULEURS = ['#d64545', '#2f6fd6', '#2e9d5b', '#e0a100', '#8a4fd1', '#1f9aa8'];
const vide = () => ({ serie: 1, depart: null, fin: null, arrivees: Array(NB).fill(null), resultats: [] });
const lire = () => { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch { return null; } };

/**
 * Chrono de compétition natation : un départ commun, puis un gros bouton par ligne d'eau
 * (Ligne 1 à 6) qui arrête le chrono de cette ligne. Place et temps s'affichent aussitôt.
 */
export default function CompetitionNatation() {
  const [c, setC] = useState(() => lire() || vide());
  const [, tic] = useState(0);
  const [copie, setCopie] = useState(false);
  useEffect(() => { try { sessionStorage.setItem(CLE, JSON.stringify(c)); } catch { /* sans stockage */ } }, [c]);
  const enCours = c.depart !== null && c.fin === null;
  useEcranAllume(c.depart !== null);
  useEffect(() => { if (!enCours) return undefined; const t = setInterval(() => tic((x) => x + 1), 100); return () => clearInterval(t); }, [enCours]);
  const ecoule = c.depart === null ? 0 : (c.fin ?? Date.now()) - c.depart;
  const classement = classer(c.arrivees.map((t, i) => ({ ligne: i + 1, temps: t, statut: null })).filter((x) => x.temps !== null));
  const placeDe = (i) => classement.find((x) => x.ligne === i + 1)?.place;

  const depart = () => { preparerSon(); bip({ frequence: 1200, duree: 0.6, volume: 0.5 }); vibrer(300); setC((x) => ({ ...x, depart: Date.now(), fin: null, arrivees: Array(NB).fill(null) })); };
  const arreter = (i) => {
    if (!enCours || c.arrivees[i] !== null) return;
    const t = Date.now() - c.depart;
    vibrer(120); bip({ frequence: 1400, duree: 0.12, volume: 0.3 });
    setC((x) => ({ ...x, arrivees: x.arrivees.map((a, n) => (n === i ? t : a)) }));
  };
  const annuler = (i) => setC((x) => ({ ...x, arrivees: x.arrivees.map((a, n) => (n === i ? null : a)) }));
  const valider = () => setC((x) => ({
    ...x, depart: null, fin: null, serie: x.serie + 1, arrivees: Array(NB).fill(null),
    resultats: [...x.resultats, ...x.arrivees.map((t, i) => ({ serie: x.serie, ligne: i + 1, temps: t })).filter((r) => r.temps !== null)],
  }));
  const pret = c.depart === null;
  const liste = classer(c.resultats.map((r) => ({ ...r, statut: null })));
  const copier = async () => {
    const texte = liste.map((r) => `${r.place}\tsérie ${r.serie}\tligne ${r.ligne}\t${formatTemps(r.temps)}`).join('\n');
    try { await navigator.clipboard.writeText(texte); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch { /* presse-papiers refusé */ }
  };

  return (
    <div className="pile">
      <div className="carte ligne entre" style={{ position: 'sticky', top: 'var(--sous-entete)', zIndex: 5, flexWrap: 'wrap', gap: 8 }}>
        <span>
          <span className="petit muet">Série {c.serie}</span><br />
          <span style={{ fontSize: '2.6rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }} data-chrono-competition>{formatTemps(ecoule)}</span>
        </span>
        <span className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          {pret && <button type="button" className="btn principal-btn" style={{ minHeight: 64, fontSize: '1.2rem' }} onClick={depart}><Icone nom="depart" /> Départ</button>}
          {!pret && c.arrivees.every((a) => a === null) && <button type="button" className="btn" onClick={() => setC((x) => ({ ...x, depart: null, fin: null }))}>Faux départ (annuler)</button>}
          {enCours && <button type="button" className="btn danger" onClick={() => setC((x) => ({ ...x, fin: Date.now() }))}><Icone nom="stop" /> Fin de la course</button>}
          {!pret && <button type="button" className="btn principal-btn" disabled={c.arrivees.every((a) => a === null)} onClick={valider}><Icone nom="valider" /> Valider la série</button>}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
        {c.arrivees.map((t, i) => {
          const place = placeDe(i);
          const arrivee = t !== null;
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: arrivee ? '1fr 56px' : '1fr', gap: 6 }} data-ligne={i + 1}>
              <button type="button" onClick={() => arreter(i)} disabled={!enCours || arrivee} data-touche={i + 1}
                style={{ minHeight: 120, borderRadius: 16, border: 0, background: arrivee ? '#fff' : COULEURS[i], color: arrivee ? COULEURS[i] : '#fff', outline: arrivee ? `4px solid ${COULEURS[i]}` : 'none', outlineOffset: -4, cursor: enCours && !arrivee ? 'pointer' : 'default', opacity: !enCours && !arrivee ? 0.55 : 1, boxShadow: '0 3px 0 rgba(0,0,0,.2)', touchAction: 'manipulation' }}>
                <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>Ligne {i + 1}</div>
                <div style={{ fontSize: '2rem', fontWeight: 900, fontVariantNumeric: 'tabular-nums' }} data-temps-ligne>
                  {arrivee ? `${MEDAILLES[place] || ''} ${formatTemps(t)}` : enCours ? avecIcone('■ Stop') : '—'}
                </div>
                {arrivee && <div style={{ fontWeight: 700 }}>{place === 1 ? '1er' : `${place}e`}</div>}
              </button>
              {arrivee && <button type="button" className="btn" aria-label={`Annuler l’arrivée de la ligne ${i + 1}`} onClick={() => annuler(i)} style={{ minHeight: 120 }}><Icone nom="annuler" /></button>}
            </div>
          );
        })}
      </div>

      {liste.length > 0 && (
        <div className="carte" data-classement>
          <div className="ligne entre"><strong>Classement de toutes les séries</strong>
            <button type="button" className="btn discret petit" onClick={copier}>{avecIcone(copie ? '✓ Copié' : '📋 Copier')}</button>
          </div>
          <div className="scroll"><table>
            <thead><tr><th>Place</th><th>Série</th><th>Ligne</th><th>Temps</th><th>Écart</th></tr></thead>
            <tbody>{liste.map((r, n) => (
              <tr key={n}><td>{MEDAILLES[r.place] || ''} {r.place}</td><td>{r.serie}</td><td>{r.ligne}</td><td>{formatTemps(r.temps)}</td><td>{r.ecart ? `+${formatTemps(r.ecart)}` : ''}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
      )}
      {c.resultats.length > 0 && pret && (
        <button type="button" className="btn discret" onClick={() => { if (window.confirm('Effacer toutes les séries et le classement ?')) setC(vide()); }}>Effacer la compétition</button>
      )}
      <p className="petit muet" style={{ margin: 0 }}><Icone nom="depart" /> Départ lance les 6 chronos ensemble ; chaque bouton « Ligne » arrête celui de sa ligne à l’arrivée du nageur. <Icone nom="annuler" /> annule une arrivée touchée par erreur. Classement au dixième (ex aequo possibles), gardé le temps de la séance sur cet appareil.</p>
    </div>
  );
}
