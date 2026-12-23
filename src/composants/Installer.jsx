import { useEffect, useState } from 'react';
import Icone from './Icone.jsx';
import { estNatif } from '../outils/natif.js';

// Propose d'installer l'application (PWA) sur l'écran d'accueil.
// Android / Chrome / Edge : bouton d'installation natif. iPad / iPhone : marche à suivre (Safari n'a pas de bouton).
let invitation = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitation = e; window.dispatchEvent(new Event('evaleps:installable')); });
}

export const dejaInstallee = () => typeof window !== 'undefined'
  && (estNatif() || window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true);
const estApple = () => typeof navigator !== 'undefined'
  && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export default function Installer() {
  const [possible, setPossible] = useState(!!invitation);
  const [installee, setInstallee] = useState(dejaInstallee());
  const [aide, setAide] = useState(false);

  useEffect(() => {
    const surInstallable = () => setPossible(true);
    const surInstallee = () => { setInstallee(true); invitation = null; };
    window.addEventListener('evaleps:installable', surInstallable);
    window.addEventListener('appinstalled', surInstallee);
    return () => { window.removeEventListener('evaleps:installable', surInstallable); window.removeEventListener('appinstalled', surInstallee); };
  }, []);

  if (installee) return null;
  if (possible) {
    return (
      <button type="button" className="btn plein" onClick={async () => { await invitation?.prompt(); invitation = null; setPossible(false); }}>
        <Icone nom="installer" /> Installer l’application sur cet appareil
      </button>
    );
  }
  if (!estApple()) return null;
  return (
    <div>
      <button type="button" className="btn plein" onClick={() => setAide(!aide)}><Icone nom="installer" /> Installer l’application sur cet iPad / iPhone</button>
      {aide && (
        <ol className="message info petit" style={{ paddingLeft: 32 }}>
          <li>Ouvrez cette page dans <strong>Safari</strong>.</li>
          <li>Touchez le bouton <strong>Partager</strong> (carré avec une flèche vers le haut).</li>
          <li>Choisissez <strong>Sur l’écran d’accueil</strong>, puis <strong>Ajouter</strong>.</li>
        </ol>
      )}
    </div>
  );
}
