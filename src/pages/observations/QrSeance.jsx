import { useEffect } from 'react';
import CodeQr from '../../composants/CodeQr.jsx';

/** Grand QR code plein écran : les tablettes le scannent avec leur appareil photo. */
export default function QrSeance({ adresse, titre, fermer }) {
  useEffect(() => {
    const echap = (e) => { if (e.key === 'Escape') fermer(); };
    window.addEventListener('keydown', echap);
    return () => window.removeEventListener('keydown', echap);
  }, [fermer]);
  return (
    <div className="qr-fond" role="dialog" aria-modal="true" aria-label="QR code de la séance">
      <div className="qr-boite">
        <h2 style={{ margin: 0 }}>Scannez avec l’appareil photo de la tablette</h2>
        <p className="muet" style={{ margin: '4px 0 12px' }}>{titre}</p>
        <CodeQr texte={adresse} />
        <p className="petit muet">Ouvrez le lien proposé : ÉvalEPS démarre directement en mode élève. Gardez votre code enseignant pour reprendre la main.</p>
        <button type="button" className="btn principal-btn plein" onClick={fermer}>Fermer</button>
      </div>
    </div>
  );
}
