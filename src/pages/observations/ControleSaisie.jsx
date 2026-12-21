import { useEffect, useRef, useState } from 'react';
import { Mic, Pencil } from 'lucide-react';
import ChampTemps from '../../composants/ChampTemps.jsx';
import { ChronoIndividuel } from './Chronos.jsx';

const COULEURS_NIVEAUX = ['#f2f2f2', '#e8eef9', '#d6e3f8', '#bcd2f4', '#9dbdf0'];
const CLE_COMMENTAIRES = 'evaleps:commentairesRapides';
const COMMENTAIRES_DEFAUT = ['Très investi', 'Manque d’engagement', 'Bon esprit d’équipe', 'Progrès nets', 'Doit gérer son allure', 'Aide ses camarades'];

function lireCommentaires() {
  try { return JSON.parse(localStorage.getItem(CLE_COMMENTAIRES)) || COMMENTAIRES_DEFAUT; } catch { return COMMENTAIRES_DEFAUT; }
}

function ChampNombre({ valeur, changer, label, decimal }) {
  const [texte, setTexte] = useState(valeur ?? '');
  useEffect(() => setTexte(valeur ?? ''), [valeur]);
  const valider = () => {
    const t = String(texte).trim().replace(',', '.');
    if (t === '') { if (valeur !== null && valeur !== undefined) changer(null); return; }
    const n = Number(t);
    if (Number.isFinite(n) && n !== valeur) changer(n);
  };
  return (
    <input type="text" inputMode={decimal ? 'decimal' : 'numeric'} aria-label={label} value={texte}
      onChange={(e) => setTexte(e.target.value)} onBlur={valider} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      style={{ fontSize: '1.3rem', textAlign: 'center', fontWeight: 700 }} />
  );
}

function ZoneTexte({ valeur, changer, label }) {
  const [texte, setTexte] = useState(valeur ?? '');
  const [ecoute, setEcoute] = useState(false);
  const [rapides, setRapides] = useState(lireCommentaires);
  const [edition, setEdition] = useState(false);
  const reco = useRef(null);
  useEffect(() => setTexte(valeur ?? ''), [valeur]);
  const Reconnaissance = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  const enregistrer = (t) => { if ((t || '') !== (valeur || '')) changer(t.trim() ? t.trim() : null); };
  const ajouter = (morceau) => { const t = texte ? `${texte.replace(/[\s.]*$/, '')}. ${morceau}` : morceau; setTexte(t); enregistrer(t); };
  const dicter = () => {
    if (ecoute) { reco.current?.stop(); return; }
    const r = new Reconnaissance();
    r.lang = 'fr-FR';
    r.interimResults = false;
    r.onresult = (e) => ajouter(e.results[0][0].transcript);
    r.onend = () => setEcoute(false);
    r.onerror = () => setEcoute(false);
    reco.current = r;
    setEcoute(true);
    r.start();
  };

  return (
    <div>
      <textarea aria-label={label} value={texte} onChange={(e) => setTexte(e.target.value)} onBlur={() => enregistrer(texte)} />
      <div className="ligne" style={{ marginTop: 6, gap: 6 }}>
        {Reconnaissance && <button type="button" className={`btn ${ecoute ? 'orange' : ''}`} onClick={dicter}><Mic size={18} aria-hidden />{ecoute ? 'Arrêter' : 'Dicter'}</button>}
        {rapides.map((c) => <button key={c} type="button" className="btn" style={{ minHeight: 44, fontWeight: 600 }} onClick={() => ajouter(c)}>{c}</button>)}
        <button type="button" className="btn discret petit" onClick={() => setEdition(!edition)}><Pencil size={18} aria-hidden />Modifier la liste</button>
      </div>
      {edition && (
        <label className="champ" style={{ marginTop: 8 }}><span>Commentaires rapides (un par ligne)</span>
          <textarea defaultValue={rapides.join('\n')} onBlur={(e) => {
            const l = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean);
            localStorage.setItem(CLE_COMMENTAIRES, JSON.stringify(l)); setRapides(l);
          }} />
        </label>
      )}
    </div>
  );
}

/** Contrôle de saisie adapté au typeSaisie du critère. changer(valeur) enregistre aussitôt. */
export default function ControleSaisie({ critere, valeur, changer, cleChrono, compact = false }) {
  const label = critere.libelle;
  switch (critere.typeSaisie) {
    case 'case': {
      const oui = valeur === true || valeur === 'true';
      return (
        <button type="button" role="switch" aria-checked={oui} aria-label={label} onClick={() => changer(!oui)}
          className={`btn ${oui ? 'vert' : ''} ${compact ? '' : 'plein'}`} style={{ minHeight: 56, fontSize: '1.1rem', minWidth: 120 }}>
          {oui ? '✓ Oui' : valeur === false || valeur === 'false' ? '✗ Non' : 'Non saisi'}
        </button>
      );
    }
    case 'echelle': {
      const niveaux = critere.bareme?.niveaux || [];
      return (
        <div role="radiogroup" aria-label={label} style={{ display: 'grid', gridTemplateColumns: compact ? `repeat(${niveaux.length}, minmax(56px, 1fr))` : '1fr', gap: 6 }}>
          {niveaux.map((n, i) => {
            const choisi = Number(valeur) === i && valeur !== null && valeur !== undefined && valeur !== '';
            const fond = COULEURS_NIVEAUX[Math.round((i / Math.max(1, niveaux.length - 1)) * 4)];
            return (
              <button key={i} type="button" role="radio" aria-checked={choisi} onClick={() => changer(choisi ? null : i)} title={n.libelle}
                style={{ minHeight: compact ? 48 : 56, borderRadius: 10, border: choisi ? '3px solid var(--bleu)' : '2px solid var(--bord)', background: fond, fontWeight: choisi ? 800 : 600, cursor: 'pointer', boxShadow: choisi ? 'inset 0 0 0 2px #fff' : 'none' }}>
                {compact ? n.libelle.split(' ').map((m) => m[0]).join('').slice(0, 3) : n.libelle}{choisi ? ' ✓' : ''}
              </button>
            );
          })}
        </div>
      );
    }
    case 'score':
    case 'nombre': {
      const v = Number.isFinite(Number(valeur)) && valeur !== null && valeur !== '' ? Number(valeur) : null;
      return (
        <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr 64px', gap: 6, maxWidth: compact ? 260 : 'none' }}>
          <button type="button" className="btn" aria-label={`${label} : moins 1`} style={{ fontSize: '1.6rem', minHeight: 56 }} onClick={() => changer(Math.max(0, (v ?? 0) - 1))}>−</button>
          <ChampNombre valeur={v} changer={changer} label={label} decimal />
          <button type="button" className="btn" aria-label={`${label} : plus 1`} style={{ fontSize: '1.6rem', minHeight: 56 }} onClick={() => changer((v ?? 0) + 1)}>+</button>
        </div>
      );
    }
    case 'distance':
      return <div className="ligne" style={{ flexWrap: 'nowrap' }}><ChampNombre valeur={valeur} changer={changer} label={label} decimal /><span>{critere.unite || 'm'}</span></div>;
    case 'temps':
      return (
        <div>
          {!compact && <ChronoIndividuel cle={cleChrono} enregistrer={changer} />}
          <ChampTemps valeur={valeur} changer={changer} label={label} style={{ fontSize: '1.3rem', textAlign: 'center', fontWeight: 700 }} />
        </div>
      );
    case 'texte':
      return <ZoneTexte valeur={valeur} changer={changer} label={label} />;
    default:
      return null;
  }
}
