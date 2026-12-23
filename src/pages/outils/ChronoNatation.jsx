import { useEffect, useRef, useState } from 'react';
import { formatTemps, etatLigneEau } from '../../../lib/outils.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';
import ChoixEleves, { nomsCourts } from './ChoixEleves.jsx';
import ReportNatation from './ReportNatation.jsx';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

const CLE = 'evaleps:outil:natation:v1';
const NB_LIGNES = 6;
const CONTRATS = [0, 6, 9, 12];
const ligneVide = (i) => ({ nom: '', eleveId: null, contrat: 0, passages: [], arrivee: null, numero: i + 1 });
const vide = () => ({ depart: null, cumul: 0, bassin: 25, lignes: Array.from({ length: NB_LIGNES }, (_, i) => ligneVide(i)), historique: [] });
const lire = () => { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch { return null; } };
const km = (v) => `${v.toFixed(2).replace('.', ',')} km/h`;

export default function ChronoNatation() {
  const [c, setC] = useState(() => lire() || vide());
  const [eleves, setEleves] = useState([]);
  const [, tic] = useState(0);
  const sons = useRef({});
  useEffect(() => { try { sessionStorage.setItem(CLE, JSON.stringify(c)); } catch { /* sans stockage */ } }, [c]);
  const enCours = c.depart !== null;
  useEcranAllume(enCours);
  useEffect(() => { if (!enCours) return undefined; const t = setInterval(() => tic((x) => x + 1), 100); return () => clearInterval(t); }, [enCours]);
  const ecoule = c.cumul + (enCours ? Date.now() - c.depart : 0);
  const bassin = Number(c.bassin) || 25;
  const etats = c.lignes.map((l) => etatLigneEau(l, ecoule, bassin));
  const noms = nomsCourts(eleves);

  // Bips : 1 minute restante, puis fin de contrat, une seule fois par ligne.
  useEffect(() => {
    if (!enCours) return;
    etats.forEach((e, i) => {
      const k = `${c.depart}-${i}`;
      if (e.restant !== null && e.restant <= 60000 && e.restant > 0 && !sons.current[`${k}-1min`]) { sons.current[`${k}-1min`] = true; bip({ frequence: 700, duree: 0.25 }); }
      if (c.lignes[i].contrat && e.termine && !c.lignes[i].arrivee && !sons.current[`${k}-fin`]) { sons.current[`${k}-fin`] = true; bip({ frequence: 500, duree: 0.8 }); vibrer(500); }
    });
  });

  const majLigne = (i, f) => setC((x) => ({ ...x, lignes: x.lignes.map((l, k) => (k === i ? { ...l, ...f(l) } : l)) }));
  const longueur = (i) => {
    if (!enCours || etats[i].termine) return;
    vibrer(50); bip({ frequence: 1000, duree: 0.05, volume: 0.2 });
    majLigne(i, (l) => ({ passages: [...l.passages, ecoule] }));
  };
  const demarrer = () => { preparerSon(); bip({ frequence: 1200, duree: 0.4 }); setC((x) => ({ ...x, depart: Date.now() })); };
  const arreter = () => setC((x) => ({ ...x, cumul: x.cumul + Date.now() - x.depart, depart: null }));
  const nouvelleCourse = () => {
    const resultats = c.lignes.map((l, i) => ({ l, e: etats[i] })).filter(({ l, e }) => l.nom && e.longueurs)
      .map(({ l, e }) => ({ nom: l.nom, eleveId: l.eleveId || null, ligne: l.numero, contrat: l.contrat, longueurs: e.longueurs, distance: e.distance, temps: l.contrat || l.arrivee ? e.temps : e.dernierPassage, vitesse: e.vitesse }));
    setC((x) => ({ ...x, depart: null, cumul: 0, historique: [...resultats, ...x.historique], lignes: x.lignes.map((l) => ({ ...l, nom: '', eleveId: null, passages: [], arrivee: null })) }));
  };
  const pret = !enCours && ecoule === 0;

  return (
    <div className="pile">
      <div className="carte ligne entre" style={{ position: 'sticky', top: 'var(--sous-entete)', zIndex: 5, flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: '2.6rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }} data-chrono-natation>{formatTemps(ecoule)}</span>
        <span className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
          {enCours ? <button type="button" className="btn danger" onClick={arreter}><Icone nom="stop" /> Arrêter</button>
            : <button type="button" className="btn principal-btn" onClick={demarrer} disabled={!c.lignes.some((l) => l.nom)}>{avecIcone(ecoule ? '▶ Reprendre' : '▶ Départ')}</button>}
          {!enCours && ecoule > 0 && <button type="button" className="btn" onClick={nouvelleCourse}>Nouvelle course (garder les résultats)</button>}
        </span>
      </div>

      {(
        <div className="carte pile" style={pret ? undefined : { display: 'none' }}>
          <div className="ligne" style={{ gap: 12, flexWrap: 'wrap' }}>
            <label className="ligne" style={{ gap: 6 }}>Bassin :
              <select value={c.bassin} onChange={(e) => setC({ ...c, bassin: Number(e.target.value) })}><option value={25}>25 m</option><option value={50}>50 m</option><option value={33}>33 m</option><option value={20}>20 m</option></select>
            </label>
            <span className="petit muet">Pour le même contrat partout :</span>
            {CONTRATS.map((m) => <button key={m} type="button" className="btn petit" onClick={() => setC({ ...c, lignes: c.lignes.map((l) => ({ ...l, contrat: m })) })}>{m ? `${m} min` : 'Libre'}</button>)}
          </div>
          <ChoixEleves changer={setEleves} libelle="Classe (pour les noms)" />
        </div>
      )}

      <div className="pile" style={{ gap: 8 }}>
        {c.lignes.map((l, i) => {
          const e = etats[i];
          return (
            <div key={i} className="carte" style={{ margin: 0, padding: 10, borderLeft: `8px solid ${e.termine ? 'var(--vert)' : 'var(--bleu-2, #2f6fd6)'}` }} data-ligne-eau={i + 1}>
              <div className="ligne" style={{ gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ minWidth: 70 }}>Ligne {l.numero}</strong>
                {pret ? (
                  <>
                    {eleves.length > 0
                      ? <select aria-label={`Nageur ligne ${l.numero}`} value={l.eleveId || ''} onChange={(ev) => majLigne(i, () => ({ nom: noms[ev.target.value] || '', eleveId: ev.target.value || null }))}>
                          <option value="">— personne —</option>
                          {eleves.map((x) => <option key={x.id} value={x.id}>{noms[x.id]}</option>)}
                        </select>
                      : <input aria-label={`Nageur ligne ${l.numero}`} value={l.nom} placeholder="Nom du nageur" onChange={(ev) => majLigne(i, () => ({ nom: ev.target.value, eleveId: null }))} style={{ maxWidth: 200 }} />}
                    <select aria-label={`Contrat ligne ${l.numero}`} value={l.contrat} onChange={(ev) => majLigne(i, () => ({ contrat: Number(ev.target.value) }))}>
                      {CONTRATS.map((m) => <option key={m} value={m}>{m ? `Contrat ${m} min` : 'Temps libre'}</option>)}
                    </select>
                  </>
                ) : <span>{l.nom || <span className="muet">libre</span>}{l.contrat ? <span className="badge" style={{ marginLeft: 6 }}>{l.contrat} min</span> : null}</span>}
              </div>
              {!pret && l.nom && (
                <div className="ligne" style={{ gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn principal-btn" style={{ flex: '1 1 200px', minHeight: 64, fontSize: '1.1rem' }} disabled={!enCours || e.termine} onClick={() => longueur(i)} data-longueur={i + 1}>
                    + Longueur ({e.longueurs} · {e.distance} m)
                  </button>
                  <span className="petit" style={{ flex: '1 1 160px' }}>
                    {e.dernier !== null && <>dernière : {formatTemps(e.dernier)}<br /></>}
                    {e.restant !== null ? <>reste {formatTemps(e.restant, { dixiemes: false })}</> : e.termine ? <strong>Arrivée : {formatTemps(e.temps)}</strong> : null}
                    {e.termine && e.vitesse ? <> · {km(e.vitesse)}</> : null}
                  </span>
                  {!e.termine && <button type="button" className="btn" disabled={!enCours} onClick={() => majLigne(i, () => ({ arrivee: ecoule }))}><Icone nom="fin" /> Arrivée</button>}
                  {(e.longueurs > 0 || l.arrivee) && <button type="button" className="btn discret" aria-label={`Annuler ligne ${l.numero}`} onClick={() => majLigne(i, (x) => (x.arrivee ? { arrivee: null } : { passages: x.passages.slice(0, -1) }))}><Icone nom="annuler" /></button>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {c.historique.length > 0 && (
        <div className="carte">
          <div className="ligne entre"><strong>Résultats de la séance</strong>
            <button type="button" className="btn discret petit" onClick={() => { if (window.confirm('Effacer les résultats de la séance ?')) setC((x) => ({ ...x, historique: [] })); }}>Effacer</button>
          </div>
          <div className="scroll"><table data-resultats-natation>
            <thead><tr><th>Nageur</th><th>Ligne</th><th>Contrat</th><th>Longueurs</th><th>Distance</th><th>Temps</th><th>Vitesse</th><th /></tr></thead>
            <tbody>{c.historique.map((r, k) => <tr key={k}><td>{r.nom}</td><td>{r.ligne}</td><td>{r.contrat ? `${r.contrat} min` : 'libre'}</td><td>{r.longueurs}</td><td>{r.distance} m</td><td>{formatTemps(r.temps)}</td><td>{r.vitesse ? km(r.vitesse) : '—'}</td><td>{avecIcone(r.reporte?.length ? '✓ reporté' : '')}</td></tr>)}</tbody>
          </table></div>
          <p className="petit muet" style={{ margin: '6px 0 0' }}>Gardés le temps de la séance sur cet appareil (rien n’est envoyé). </p>
          <hr style={{ border: 0, borderTop: '1px solid var(--bord)', margin: '12px 0' }} />
          <ReportNatation resultats={c.historique} marquer={(ids, evId) => setC((x) => ({ ...x, historique: x.historique.map((r) => (ids.includes(r.eleveId) ? { ...r, reporte: [...(r.reporte || []), evId] } : r)) }))} />
        </div>
      )}
      {!pret && !enCours && <button type="button" className="btn discret" onClick={() => { if (window.confirm('Tout remettre à zéro (lignes et résultats) ?')) setC(vide()); }}>Tout remettre à zéro</button>}
    </div>
  );
}
