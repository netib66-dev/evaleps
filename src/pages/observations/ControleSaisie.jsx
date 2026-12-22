import { useEffect, useState } from 'react';
import ChampTemps from '../../composants/ChampTemps.jsx';
import { ChronoIndividuel } from './Chronos.jsx';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

const COULEURS_NIVEAUX = ['#fdecea', '#ffe3c2', '#fff6cc', '#d8f0df', '#a8dcb9'];
const CLE_COMMENTAIRES = 'evaleps:commentairesRapides';
const COMMENTAIRES_DEFAUT = ['Très investi', 'Manque d’engagement', 'Bon esprit d’équipe', 'Progrès nets', 'Doit gérer son allure', 'Aide ses camarades'];

function lireCommentaires() {
  try { return JSON.parse(localStorage.getItem(CLE_COMMENTAIRES)) || COMMENTAIRES_DEFAUT; } catch { return COMMENTAIRES_DEFAUT; }
}

function ChampNombre({ valeur, changer, label, decimal, suffixe }) {
  const [texte, setTexte] = useState(valeur ?? '');
  useEffect(() => setTexte(valeur ?? ''), [valeur]);
  const valider = () => {
    const t = String(texte).trim().replace(',', '.');
    if (t === '') { if (valeur !== null && valeur !== undefined) changer(null); return; }
    const n = Number(t);
    if (Number.isFinite(n) && n !== valeur) changer(n);
  };
  const champ = (
    <input type="text" inputMode={decimal ? 'decimal' : 'numeric'} aria-label={label} value={texte}
      onChange={(e) => setTexte(e.target.value)} onBlur={valider} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      style={{ fontSize: '1.3rem', textAlign: 'center', fontWeight: 700, ...(suffixe ? { paddingRight: 100, paddingLeft: 12, width: '100%' } : {}) }} />
  );
  if (!suffixe) return champ;
  // Points affichés dans la case (ex. vitesse projetée : points de l'écart).
  return (
    <div style={{ position: 'relative', minWidth: 0 }}>
      {champ}
      <span className={`badge suffixe-champ ${suffixe.vert ? 'vert' : ''}`} aria-live="polite">{suffixe.texte}</span>
    </div>
  );
}

function ZoneTexte({ valeur, changer, label }) {
  const [texte, setTexte] = useState(valeur ?? '');
  const [rapides, setRapides] = useState(lireCommentaires);
  const [edition, setEdition] = useState(false);
  useEffect(() => setTexte(valeur ?? ''), [valeur]);

  const enregistrer = (t) => { if ((t || '') !== (valeur || '')) changer(t.trim() ? t.trim() : null); };
  // Pas de dictée vocale : la reconnaissance vocale des navigateurs peut envoyer la voix à leur éditeur (RGPD).
  const ajouter = (morceau) => { const t = texte ? `${texte.replace(/[\s.]*$/, '')}. ${morceau}` : morceau; setTexte(t); enregistrer(t); };
  return (
    <div>
      <textarea aria-label={label} value={texte} onChange={(e) => setTexte(e.target.value)} onBlur={() => enregistrer(texte)} />
      <div className="ligne" style={{ marginTop: 6, gap: 6 }}>
        {rapides.map((c) => <button key={c} type="button" className="btn" style={{ minHeight: 44, fontWeight: 600 }} onClick={() => ajouter(c)}>{c}</button>)}
        <button type="button" className="btn discret petit" onClick={() => setEdition(!edition)}><Icone nom="modifier" /> Modifier la liste</button>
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

/**
 * Compteur de match : un gros bouton « +1 » coloré (toute la largeur), le total bien visible,
 * et un petit « −1 » pour corriger une erreur. Vibration à chaque touche.
 */
function Compteur({ critere, valeur, changer, compact, suffixe }) {
  const couleur = critere.couleur || 'var(--bleu)';
  const ajouter = () => { try { navigator.vibrate?.(30); } catch { /* sans vibreur */ } changer((valeur ?? 0) + 1); };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: compact ? '1fr 56px' : '1fr 72px', gap: 8, alignItems: 'stretch', maxWidth: compact ? 360 : 'none' }} data-compteur={critere.id}>
      <button type="button" aria-label={`${critere.libelle} : plus 1`} onClick={ajouter}
        style={{ minHeight: compact ? 64 : 96, borderRadius: 16, border: 0, background: couleur, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 18px', boxShadow: '0 3px 0 rgba(0,0,0,.2)', touchAction: 'manipulation', userSelect: 'none' }}>
        <span style={{ fontSize: compact ? '1.3rem' : '1.7rem', fontWeight: 800 }}>+1</span>
        <span style={{ fontSize: compact ? '2rem' : '2.8rem', fontWeight: 900, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }} data-total>{valeur ?? 0}</span>
        <span style={{ fontSize: '.85rem', fontWeight: 700, background: 'rgba(255,255,255,.25)', borderRadius: 999, padding: '3px 10px', minWidth: 60, textAlign: 'center', visibility: suffixe?.texte ? 'visible' : 'hidden' }}>{suffixe?.texte || '–'}</span>
      </button>
      <button type="button" className="btn" aria-label={`${critere.libelle} : moins 1`} disabled={!valeur} onClick={() => changer(Math.max(0, (valeur ?? 0) - 1))}
        style={{ minHeight: compact ? 64 : 96, fontSize: '1.3rem', fontWeight: 800, borderColor: couleur, color: couleur }}>−1</button>
    </div>
  );
}

/** Contrôle de saisie adapté au typeSaisie du critère. changer(valeur) enregistre aussitôt. */
export default function ControleSaisie({ critere, valeur, changer, cleChrono, compact = false, suffixe = null }) {
  const label = critere.libelle;
  switch (critere.typeSaisie) {
    case 'case': {
      const oui = valeur === true || valeur === 'true';
      return (
        <button type="button" role="switch" aria-checked={oui} aria-label={label} onClick={() => changer(!oui)}
          className={`btn ${oui ? 'vert' : ''} ${compact ? '' : 'plein'}`} style={{ minHeight: 56, fontSize: '1.1rem', minWidth: 120 }}>
          {avecIcone(oui ? '✓ Oui' : valeur === false || valeur === 'false' ? '✗ Non' : 'Non saisi')}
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
      if (critere.compteur) return <Compteur critere={critere} valeur={v} changer={changer} compact={compact} suffixe={suffixe} />;
      return (
        <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr 64px', gap: 6, maxWidth: compact ? (suffixe ? 360 : 260) : 'none' }}>
          <button type="button" className="btn" aria-label={`${label} : moins 1`} style={{ fontSize: '1.6rem', minHeight: 56 }} onClick={() => changer(Math.max(0, (v ?? 0) - 1))}>−</button>
          <ChampNombre valeur={v} changer={changer} label={label} decimal suffixe={suffixe} />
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
