// Sons courts pour les outils (minuteur, chronomètre), sans fichier audio : Web Audio API.
let contexte = null;

/** À appeler lors d'un toucher (bouton Démarrer) : les navigateurs n'autorisent le son qu'après un geste. */
export function preparerSon() {
  try {
    contexte = contexte || new (window.AudioContext || window.webkitAudioContext)();
    if (contexte.state === 'suspended') contexte.resume();
  } catch { contexte = null; }
}

/** Un bip : grave pour la récupération, aigu pour le travail, long pour la fin. */
export function bip({ frequence = 880, duree = 0.15, volume = 0.4 } = {}) {
  if (!contexte) return;
  try {
    const o = contexte.createOscillator();
    const g = contexte.createGain();
    o.frequency.value = frequence;
    o.type = 'square';
    g.gain.value = volume;
    o.connect(g).connect(contexte.destination);
    o.start();
    o.stop(contexte.currentTime + duree);
  } catch { /* son indisponible */ }
}

export const vibrer = (ms = 200) => { try { navigator.vibrate?.(ms); } catch { /* sans vibreur */ } };
