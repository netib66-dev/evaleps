import { useEffect, useState } from 'react';
import { formaterTemps, lireTemps } from '../../lib/temps.js';

/** Saisie d'un temps au format mm:ss,cc ; renvoie des secondes. */
export default function ChampTemps({ valeur, changer, label, ...props }) {
  const [texte, setTexte] = useState(formaterTemps(valeur));
  const [invalide, setInvalide] = useState(false);
  useEffect(() => { setTexte(formaterTemps(valeur)); }, [valeur]);
  return (
    <input
      {...props} type="text" inputMode="decimal" placeholder="m:ss,cc" aria-label={label} value={texte}
      style={{ ...(props.style || {}), borderColor: invalide ? 'var(--rouge)' : undefined }}
      onChange={(e) => { setTexte(e.target.value); setInvalide(false); }}
      onBlur={() => {
        if (!texte.trim()) { changer(null); return; }
        const s = lireTemps(texte);
        if (s === null) setInvalide(true); else { changer(s); setTexte(formaterTemps(s)); }
      }}
    />
  );
}
