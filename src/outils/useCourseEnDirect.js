import { useEffect, useRef, useState } from 'react';
import { bilanCourse, etatEquipe } from '../../lib/orientation.js';
import { useEcranAllume } from './useEcranAllume.js';
import { bip, vibrer } from './bip.js';

/** Horloge d'une course d'orientation : une seconde quand quelqu'un est dehors, écran allumé, une alerte par retard. */
export function useCourseEnDirect(course) {
  const [maintenant, setMaintenant] = useState(Date.now);
  const alertes = useRef(new Set());
  const bilan = course ? bilanCourse(course, maintenant) : null;
  const dehors = bilan?.dehors || 0;
  useEcranAllume(dehors > 0);
  useEffect(() => {
    if (!dehors) return undefined;
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, [dehors]);
  // Délai de retour dépassé : une alerte par sortie.
  useEffect(() => {
    if (!course) return;
    let nouvelle = false;
    for (const e of course.equipes) {
      const cle = `${course.id}-${e.id}-${e.sorties.length}`;
      if (etatEquipe(course, e, maintenant).enRetard && !alertes.current.has(cle)) { alertes.current.add(cle); nouvelle = true; }
    }
    if (nouvelle) { bip({ frequence: 500, duree: 0.8 }); vibrer(600); }
  }, [course, maintenant]);
  return { maintenant, setMaintenant, bilan, dehors };
}
