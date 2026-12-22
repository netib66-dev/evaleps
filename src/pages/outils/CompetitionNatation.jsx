import { useEffect, useState } from 'react';
import { formatTemps, etatCouloir, classer } from '../../../lib/outils.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';
import ChoixEleves, { nomsCourts } from './ChoixEleves.jsx';

const CLE = 'evaleps:outil:competition:v1';
const NB = 6;
const DISTANCES = [25, 50, 100, 200, 400];
const NAGES = ['Nage libre', 'Dos', 'Brasse', 'Papillon', '4 nages'];
const MEDAILLES = { 1: '🥇', 2: '🥈', 3: '🥉' };
const couloirVide = () => ({ nom: '', eleveId: null, touches: [], statut: null });
const vide = () => ({ distance: 50, bassin: 25, nage: 'Nage libre', serie: 1, depart: null, fin: null, couloirs: Array.from({ length: NB }, couloirVide), resultats: [] });
const lire = () => { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch { return null; } };
const epreuve = (c) => `${c.distance} m ${c.nage.toLowerCase()}`;

export default function CompetitionNatation() {
  const [c, setC] = useState(() => lire() || vide());
  const [eleves, setEleves] = useState([]);
  const [, tic] = useState(0);
  const [copie, setCopie] = useState(false);
  useEffect(() => { try { sessionStorage.setItem(CLE, JSON.stringify(c)); } catch { /* sans stockage */ } }, [c]);
  const enCours = c.depart !== null && c.fin === null;
  useEcranAllume(c.depart !== null);
  useEffect(() => { if (!enCours) return undefined; const t = setInterval(() => tic((x) => x + 1), 100); return () => clearInterval(t); }, [enCours]);
  const ecoule = c.depart === null ? 0 : (c.fin ?? Date.now()) - c.depart;
  const noms = nomsCourts(eleves);
  const etats = c.couloirs.map((k) => etatCouloir(k, c.distance, c.bassin));
  const engages = c.couloirs.map((k, i) => ({ k, e: etats[i], i })).filter(({ k }) => k.nom);
  const classement = classer(engages.map(({ k, e, i }) => ({ couloir: i + 1, nom: k.nom, temps: e.temps, statut: k.statut })));
  const placeDe = (i) => classement.find((x) => x.couloir === i + 1)?.place;
  const tousFinis = engages.length > 0 && engages.every(({ k, e }) => e.arrive || k.statut);

  // Arrêt du chrono quand tout le monde est arrivé (ou disqualifié / abandon).
  useEffect(() => { if (enCours && tousFinis) { bip({ frequence: 660, duree: 0.6 }); setC((x) => ({ ...x, fin: Date.now() })); } }, [enCours, tousFinis]);

  const maj = (i, f) => setC((x) => ({ ...x, couloirs: x.couloirs.map((k, n) => (n === i ? { ...k, ...f(k) } : k)) }));
  const toucher = (i) => {
    if (!enCours || etats[i].arrive || c.couloirs[i].statut) return;
    const t = Date.now() - c.depart;
    const derniere = etats[i].longueurs + 1 === etats[i].nbLongueurs;
    vibrer(derniere ? 150 : 40); bip({ frequence: derniere ? 1400 : 1000, duree: derniere ? 0.15 : 0.05, volume: 0.25 });
    maj(i, (k) => ({ touches: [...k.touches, t] }));
  };
  const depart = () => { preparerSon(); bip({ frequence: 1200, duree: 0.6, volume: 0.5 }); vibrer(300); setC((x) => ({ ...x, depart: Date.now(), fin: null })); };
  const annulerDepart = () => setC((x) => ({ ...x, depart: null, fin: null, couloirs: x.couloirs.map((k) => ({ ...k, touches: [], statut: null })) }));
  const valider = () => {
    const lignes = engages.map(({ k, e, i }) => ({ serie: c.serie, epreuve: epreuve(c), couloir: i + 1, nom: k.nom, eleveId: k.eleveId, temps: e.temps, statut: k.statut || (e.arrive ? null : 'abandon'), intermediaires: e.intermediaires.map((x) => x.temps) }));
    setC((x) => ({ ...x, depart: null, fin: null, serie: x.serie + 1, resultats: [...x.resultats, ...lignes], couloirs: x.couloirs.map(couloirVide) }));
  };
  const pret = c.depart === null;
  const epreuves = [...new Set(c.resultats.map((r) => r.epreuve))];
  const copier = async (ep, liste) => {
    const texte = [`${ep}`, ...liste.map((r) => `${r.place ?? '-'}\t${r.nom}\tsérie ${r.serie}\t${r.statut ? r.statut.toUpperCase() : formatTemps(r.temps)}`)].join('\n');
    try { await navigator.clipboard.writeText(texte); setCopie(true); setTimeout(() => setCopie(false), 2000); } catch { /* presse-papiers refusé */ }
  };

  return (
    <div className="pile">
      <div className="carte ligne entre" style={{ position: 'sticky', top: 0, zIndex: 5, flexWrap: 'wrap', gap: 8 }}>
        <span>
          <span className="petit muet">Série {c.serie} · {epreuve(c)} · bassin {c.bassin} m</span><br />
          <span style={{ fontSize: '2.6rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }} data-chrono-competition>{formatTemps(ecoule)}</span>
        </span>
        <span className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          {pret && <button type="button" className="btn principal-btn" style={{ minHeight: 56, fontSize: '1.1rem' }} disabled={!engages.length} onClick={depart}>🔔 Départ</button>}
          {!pret && !c.couloirs.some((k) => k.touches.length) && <button type="button" className="btn" onClick={annulerDepart}>Faux départ (annuler)</button>}
          {enCours && <button type="button" className="btn danger" onClick={() => setC((x) => ({ ...x, fin: Date.now() }))}>■ Arrêter</button>}
          {!pret && !enCours && <button type="button" className="btn principal-btn" onClick={valider}>✓ Valider la série</button>}
        </span>
      </div>

      <div className="carte pile" style={pret ? undefined : { display: 'none' }}>
        <div className="ligne" style={{ gap: 10, flexWrap: 'wrap' }}>
          <label className="ligne" style={{ gap: 6 }}>Épreuve :
            <select aria-label="Distance" value={c.distance} onChange={(e) => setC({ ...c, distance: Number(e.target.value) })}>{DISTANCES.map((d) => <option key={d} value={d}>{d} m</option>)}</select>
            <select aria-label="Nage" value={c.nage} onChange={(e) => setC({ ...c, nage: e.target.value })}>{NAGES.map((n) => <option key={n}>{n}</option>)}</select>
          </label>
          <label className="ligne" style={{ gap: 6 }}>Bassin :
            <select aria-label="Bassin" value={c.bassin} onChange={(e) => setC({ ...c, bassin: Number(e.target.value) })}><option value={25}>25 m</option><option value={50}>50 m</option></select>
          </label>
          <span className="petit muet">{Math.max(1, Math.round(c.distance / c.bassin))} longueur(s)</span>
        </div>
        <ChoixEleves changer={setEleves} libelle="Classe (pour les noms)" />
      </div>

      <div className="pile" style={{ gap: 8 }}>
        {c.couloirs.map((k, i) => {
          const e = etats[i];
          const place = placeDe(i);
          return (
            <div key={i} className="carte" style={{ margin: 0, padding: 10, borderLeft: `8px solid ${k.statut ? 'var(--rouge)' : e.arrive ? 'var(--vert)' : 'var(--bleu)'}` }} data-couloir={i + 1}>
              <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ minWidth: 84 }}>Couloir {i + 1}</strong>
                {pret ? (eleves.length
                  ? <select aria-label={`Nageur couloir ${i + 1}`} value={k.eleveId || ''} onChange={(ev) => maj(i, () => ({ eleveId: ev.target.value || null, nom: noms[ev.target.value] || '' }))}>
                      <option value="">— vide —</option>{eleves.map((x) => <option key={x.id} value={x.id}>{noms[x.id]}</option>)}
                    </select>
                  : <input aria-label={`Nageur couloir ${i + 1}`} value={k.nom} placeholder="Nom du nageur" onChange={(ev) => maj(i, () => ({ nom: ev.target.value, eleveId: null }))} style={{ maxWidth: 220 }} />)
                  : <span style={{ flex: 1 }}>{k.nom || <span className="muet">vide</span>}</span>}
                {!pret && k.nom && (k.statut
                  ? <span className="badge rouge">{k.statut === 'dsq' ? 'Disqualifié' : 'Abandon'}</span>
                  : e.arrive ? <strong style={{ fontSize: '1.3rem' }} data-temps-couloir>{MEDAILLES[place] || ''} {place ? `${place === 1 ? '1er' : `${place}e`} · ` : ''}{formatTemps(e.temps)}</strong> : null)}
              </div>
              {!pret && k.nom && (
                <div className="ligne" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  {!e.arrive && !k.statut && (
                    <button type="button" className="btn principal-btn" style={{ flex: '1 1 220px', minHeight: 64, fontSize: '1.1rem' }} disabled={!enCours} onClick={() => toucher(i)} data-touche={i + 1}>
                      {e.longueurs + 1 === e.nbLongueurs ? '🏁 Arrivée' : `Virage ${e.longueurs + 1}/${e.nbLongueurs - 1}`}
                    </button>
                  )}
                  {e.intermediaires.length > 0 && e.nbLongueurs > 1 && (
                    <span className="petit muet" style={{ flex: '1 1 200px' }}>{e.intermediaires.map((x) => `${x.distance} m ${formatTemps(x.temps)}`).join(' · ')}</span>
                  )}
                  {(e.longueurs > 0 || k.statut) && <button type="button" className="btn discret" aria-label={`Annuler couloir ${i + 1}`} onClick={() => maj(i, (x) => (x.statut ? { statut: null } : { touches: x.touches.slice(0, -1) }))}>↩</button>}
                  {!k.statut && <button type="button" className="btn discret petit" onClick={() => maj(i, () => ({ statut: 'dsq' }))}>DSQ</button>}
                  {!k.statut && !e.arrive && <button type="button" className="btn discret petit" onClick={() => maj(i, () => ({ statut: 'abandon' }))}>Abandon</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {epreuves.map((ep) => {
        const liste = classer(c.resultats.filter((r) => r.epreuve === ep));
        return (
          <div key={ep} className="carte" data-classement={ep}>
            <div className="ligne entre"><strong>Classement · {ep}</strong>
              <button type="button" className="btn discret petit" onClick={() => copier(ep, liste)}>{copie ? '✓ Copié' : '📋 Copier'}</button>
            </div>
            <div className="scroll"><table>
              <thead><tr><th>Place</th><th>Nageur</th><th>Série</th><th>Temps</th><th>Écart</th></tr></thead>
              <tbody>{liste.map((r, n) => (
                <tr key={n}><td>{r.place ? `${MEDAILLES[r.place] || ''} ${r.place}` : '—'}</td><td>{r.nom}</td><td>{r.serie} (c. {r.couloir})</td>
                  <td>{r.statut ? (r.statut === 'dsq' ? 'Disqualifié' : 'Abandon') : formatTemps(r.temps)}</td><td>{r.ecart ? `+${formatTemps(r.ecart)}` : ''}</td></tr>
              ))}</tbody>
            </table></div>
          </div>
        );
      })}
      {c.resultats.length > 0 && pret && (
        <button type="button" className="btn discret" onClick={() => { if (window.confirm('Effacer toutes les séries et les classements ?')) setC((x) => ({ ...vide(), distance: x.distance, bassin: x.bassin, nage: x.nage })); }}>Effacer la compétition</button>
      )}
      <p className="petit muet" style={{ margin: 0 }}>Un bouton par couloir : il marque chaque virage, puis l’arrivée à la dernière longueur. Le chrono s’arrête quand tous les nageurs sont arrivés. Classement au dixième (ex aequo possibles), gardé le temps de la séance sur cet appareil.</p>
    </div>
  );
}
