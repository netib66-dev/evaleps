import { useEffect, useState } from 'react';
import * as modeEleve from '../../lib/modeEleve.js';

/** État du mode élève sur cet appareil (se met à jour à chaque saisie). */
export function useModeEleve() {
  const [etat, setEtat] = useState(() => modeEleve.lireEtat());
  useEffect(() => modeEleve.abonner(setEtat), []);
  return etat;
}
