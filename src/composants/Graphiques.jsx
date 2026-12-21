// Graphiques SVG légers, une seule série, avec infobulle au survol (title + point actif).
import { useState } from 'react';

const BLEU = '#1863DC';
const ROSE = '#E62985';

/** Histogramme : barres [{ libelle, valeur }]. */
export function Histogramme({ donnees, titre, unite = 'élève(s)' }) {
  const [actif, setActif] = useState(null);
  const L = 600; const H = 220; const g = 36; const b = 28; const h = 10;
  const max = Math.max(1, ...donnees.map((d) => d.valeur));
  const largeur = (L - g - 10) / donnees.length;
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`0 0 ${L} ${H}`} width="100%" role="img" aria-label={titre}>
        {[0, 0.5, 1].map((p) => {
          const y = H - b - p * (H - b - h);
          return <g key={p}><line x1={g} x2={L - 10} y1={y} y2={y} stroke="#E8E8E8" /><text x={g - 6} y={y + 4} fontSize="12" textAnchor="end" fill="#666666">{Math.round(p * max)}</text></g>;
        })}
        {donnees.map((d, i) => {
          const hb = (d.valeur / max) * (H - b - h);
          const x = g + i * largeur + 1;
          return (
            <g key={d.libelle} onMouseEnter={() => setActif(i)} onMouseLeave={() => setActif(null)} onFocus={() => setActif(i)} tabIndex={0}>
              <rect x={x} y={h} width={largeur - 2} height={H - b - h} fill="transparent" />
              <path d={hb > 0 ? `M${x},${H - b} v${-(hb - 4)} q0,-4 4,-4 h${largeur - 10} q4,0 4,4 v${hb - 4} z` : ''} fill={BLEU} opacity={actif === null || actif === i ? 1 : 0.55} />
              <text x={x + (largeur - 2) / 2} y={H - 8} fontSize="12" textAnchor="middle" fill="#666666">{d.libelle}</text>
              {actif === i && <text x={x + (largeur - 2) / 2} y={Math.max(h + 12, H - b - hb - 6)} fontSize="13" fontWeight="700" textAnchor="middle" fill="#1D1D1D">{d.valeur} {unite}</text>}
              <title>{`${d.libelle} : ${d.valeur} ${unite}`}</title>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

/** Courbe : points [{ libelle, valeur, detail }] dans l'ordre chronologique. valeur null = trou. */
export function Courbe({ points, max = 20, titre }) {
  const [actif, setActif] = useState(null);
  const L = 600; const H = 220; const g = 36; const d = 20; const h = 14; const b = 30;
  if (!points.length) return <div className="vide">Pas encore de note.</div>;
  const x = (i) => (points.length === 1 ? (L + g - d) / 2 : g + 10 + (i * (L - g - d - 20)) / (points.length - 1));
  const y = (v) => H - b - (v / max) * (H - b - h);
  const segments = [];
  let courant = [];
  points.forEach((p, i) => {
    if (p.valeur === null || p.valeur === undefined) { if (courant.length) segments.push(courant); courant = []; } else courant.push([x(i), y(p.valeur)]);
  });
  if (courant.length) segments.push(courant);
  return (
    <svg viewBox={`0 0 ${L} ${H}`} width="100%" role="img" aria-label={titre}>
      {[0, max / 2, max].map((v) => (
        <g key={v}><line x1={g} x2={L - d} y1={y(v)} y2={y(v)} stroke="#E8E8E8" /><text x={g - 6} y={y(v) + 4} fontSize="12" textAnchor="end" fill="#666666">{v}</text></g>
      ))}
      {segments.map((s, i) => <polyline key={i} points={s.map((p) => p.join(',')).join(' ')} fill="none" stroke={BLEU} strokeWidth="2" />)}
      {actif !== null && <line x1={x(actif)} x2={x(actif)} y1={h} y2={H - b} stroke="#9aa8b8" strokeDasharray="3 3" />}
      {points.map((p, i) => (
        <g key={i} onMouseEnter={() => setActif(i)} onMouseLeave={() => setActif(null)} tabIndex={0} onFocus={() => setActif(i)}>
          <rect x={x(i) - 20} y={h} width="40" height={H - b - h} fill="transparent" />
          {p.valeur !== null && p.valeur !== undefined && <circle cx={x(i)} cy={y(p.valeur)} r={actif === i ? 6 : 4.5} fill={ROSE} stroke="#fff" strokeWidth="2" />}
          <text x={x(i)} y={H - 10} fontSize="11" textAnchor="middle" fill="#666666">{p.libelle}</text>
          {actif === i && <text x={Math.min(L - 60, Math.max(70, x(i)))} y={h + 4} fontSize="13" fontWeight="700" textAnchor="middle" fill="#1D1D1D">{p.valeur ?? 'Non évaluable'}{p.detail ? ` · ${p.detail}` : ''}</text>}
          <title>{`${p.libelle} : ${p.valeur ?? 'Non évaluable'}${p.detail ? ` (${p.detail})` : ''}`}</title>
        </g>
      ))}
    </svg>
  );
}
