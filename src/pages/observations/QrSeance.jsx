import { useEffect, useState } from 'react';

/** Grand QR code plein écran : les tablettes le scannent avec leur appareil photo. */
export default function QrSeance({ adresse, titre, fermer }) {
  const [svg, setSvg] = useState(null);
  const [taille, setTaille] = useState(null);
  const [erreur, setErreur] = useState(null);
  useEffect(() => {
    let actif = true;
    import('qrcode')
      .then((QRCode) => QRCode.toString(adresse, { type: 'svg', errorCorrectionLevel: 'L', margin: 4, color: { dark: '#000000', light: '#ffffff' } }))
      .then((s) => {
        if (!actif) return;
        // Chaque module du QR code doit faire un nombre entier de pixels, sinon il devient flou et difficile à lire.
        const modules = Number(/viewBox="0 0 (\d+)/.exec(s)?.[1]) || 1;
        const place = Math.min(560, window.innerWidth - 72, window.innerHeight * 0.68);
        setTaille(modules * Math.max(2, Math.floor(place / modules)));
        setSvg(s);
      })
      .catch((e) => { if (actif) setErreur(e.message); });
    const echap = (e) => { if (e.key === 'Escape') fermer(); };
    window.addEventListener('keydown', echap);
    return () => { actif = false; window.removeEventListener('keydown', echap); };
  }, [adresse, fermer]);

  return (
    <div className="qr-fond" role="dialog" aria-modal="true" aria-label="QR code de la séance">
      <div className="qr-boite">
        <h2 style={{ margin: 0 }}>Scannez avec l’appareil photo de la tablette</h2>
        <p className="muet" style={{ margin: '4px 0 12px' }}>{titre}</p>
        {erreur && <div className="message erreur">{erreur}</div>}
        {svg ? <div className="qr-image" data-adresse={adresse} style={{ width: taille, height: taille }} dangerouslySetInnerHTML={{ __html: svg }} /> : !erreur && <div className="qr-image" aria-busy="true" />}
        <p className="petit muet">Ouvrez le lien proposé : ÉvalEPS démarre directement en mode élève. Gardez votre code enseignant pour reprendre la main.</p>
        <button type="button" className="btn principal-btn plein" onClick={fermer}>Fermer</button>
      </div>
    </div>
  );
}
