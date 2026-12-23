import { useEffect, useState } from 'react';
import { formatTemps } from '../../../lib/outils.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';
import ChoixEleves, { nomsCourts } from './ChoixEleves.jsx';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

const CLE = 'evaleps:outil:chrono:v1';
const lire = () => { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch { return null; } };
const vide = { depart: null, cumul: 0, coureurs: [], longueur: '' };

export default function Chronometre() {
  const [c, setC] = useState(() => lire() || vide);
  const [, tic] = useState(0);
  const [selection, setSelection] = useState([]);
  const [nombre, setNombre] = useState(6);
  useEffect(() => { try { sessionStorage.setItem(CLE, JSON.stringify(c)); } catch { /* sans stockage */ } }, [c]);
  const enCours = c.depart !== null;
  useEcranAllume(enCours);
  useEffect(() => { if (!enCours) return undefined; const t = setInterval(() => tic((x) => x + 1), 100); return () => clearInterval(t); }, [enCours]);
  const ecoule = c.cumul + (enCours ? Date.now() - c.depart : 0);
  const longueur = Number(String(c.longueur).replace(',', '.')) || 0;

  const demarrer = () => { preparerSon(); bip({ frequence: 1200, duree: 0.3 }); setC((x) => ({ ...x, depart: Date.now() })); };
  const arreter = () => setC((x) => ({ ...x, cumul: x.cumul + Date.now() - x.depart, depart: null }));
  const passage = (id) => { if (!enCours) return; vibrer(60); bip({ frequence: 1000, duree: 0.05, volume: 0.2 }); setC((x) => ({ ...x, coureurs: x.coureurs.map((r) => (r.id === id ? { ...r, passages: [...r.passages, ecoule] } : r)) })); };
  const annulerPassage = (id) => setC((x) => ({ ...x, coureurs: x.coureurs.map((r) => (r.id === id ? { ...r, passages: r.passages.slice(0, -1) } : r)) }));
  const ajouterCoureurs = (liste) => setC((x) => ({ ...x, coureurs: [...x.coureurs, ...liste.filter((n) => !x.coureurs.some((r) => r.id === n.id)).map((n) => ({ ...n, passages: [] }))] }));

  if (!c.coureurs.length) {
    return (
      <div className="carte pile" style={{ maxWidth: 560 }}>
        <strong>Qui court ?</strong>
        <ChoixEleves changer={setSelection} />
        <button type="button" className="btn principal-btn" disabled={!selection.length} onClick={() => { const noms = nomsCourts(selection); ajouterCoureurs(selection.map((e) => ({ id: e.id, nom: noms[e.id] }))); }}>Prendre ces {selection.length} élève(s)</button>
        <div className="ligne" style={{ gap: 8 }}>
          <span>ou des dossards :</span>
          <input type="number" min="1" max="60" value={nombre} onChange={(e) => setNombre(e.target.value)} style={{ width: 80 }} aria-label="Nombre de dossards" />
          <button type="button" className="btn" onClick={() => ajouterCoureurs(Array.from({ length: Math.min(60, Number(nombre) || 1) }, (_, i) => ({ id: `n${i + 1}`, nom: `N° ${i + 1}` })))}>Créer</button>
        </div>
      </div>
    );
  }

  return (
    <div className="pile">
      <div className="carte ligne entre" style={{ position: 'sticky', top: 'var(--sous-entete)', zIndex: 5, flexWrap: 'wrap', gap: 8 }}>
        <span style={{ fontSize: '2.6rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }} data-chrono>{formatTemps(ecoule)}</span>
        <span className="ligne" style={{ gap: 8 }}>
          {enCours ? <button type="button" className="btn danger" onClick={arreter}><Icone nom="stop" /> Arrêter</button>
            : <button type="button" className="btn principal-btn" onClick={demarrer}>{avecIcone(ecoule ? '▶ Reprendre' : '▶ Départ')}</button>}
          {!enCours && <button type="button" className="btn" onClick={() => { if (window.confirm('Effacer le chronomètre et les coureurs ?')) setC(vide); }}>Remettre à zéro</button>}
        </span>
      </div>
      <label className="ligne petit" style={{ gap: 8 }}>Longueur du tour (m), pour la vitesse :
        <input inputMode="decimal" value={c.longueur} onChange={(e) => setC((x) => ({ ...x, longueur: e.target.value }))} style={{ width: 90 }} placeholder="ex. 200" />
      </label>
      <p className="petit muet" style={{ margin: 0 }}>Touchez le coureur à chaque passage. <Icone nom="annuler" /> annule son dernier passage.</p>
      <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
        {c.coureurs.map((r) => {
          const n = r.passages.length;
          const dernier = n ? r.passages[n - 1] - (n > 1 ? r.passages[n - 2] : 0) : null;
          const vitesse = n && longueur ? ((n * longueur) / (r.passages[n - 1] / 1000)) * 3.6 : null;
          return (
            <div key={r.id} style={{ position: 'relative' }}>
              <button type="button" className="btn plein" style={{ minHeight: 96, flexDirection: 'column', alignItems: 'stretch', textAlign: 'left' }} disabled={!enCours} onClick={() => passage(r.id)} data-coureur={r.id}>
                <strong>{r.nom}</strong>
                <span className="petit">{n} tour{n > 1 ? 's' : ''}{n ? ` · ${formatTemps(r.passages[n - 1])}` : ''}</span>
                {dernier !== null && <span className="petit muet">dernier : {formatTemps(dernier)}{vitesse ? ` · ${vitesse.toFixed(1).replace('.', ',')} km/h` : ''}</span>}
              </button>
              {n > 0 && <button type="button" className="btn discret petit" aria-label={`Annuler le dernier passage de ${r.nom}`} style={{ position: 'absolute', top: 2, right: 2, minHeight: 32, padding: '0 8px' }} onClick={() => annulerPassage(r.id)}><Icone nom="annuler" /></button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
