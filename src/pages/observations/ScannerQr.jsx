import { useEffect, useRef, useState } from 'react';
import Icone from '../../composants/Icone.jsx';

/**
 * Lit des QR codes avec la caméra (ou à partir d'une photo).
 * Appelle lire(texte) à chaque QR code détecté ; les doublons rapprochés sont ignorés.
 */
export default function ScannerQr({ lire, actif = true }) {
  const video = useRef(null);
  const dernier = useRef({ texte: '', quand: 0 });
  const [etat, setEtat] = useState('demarrage');
  const [erreur, setErreur] = useState(null);
  const lireRef = useRef(lire);
  lireRef.current = lire;

  const transmettre = (texte) => {
    const maintenant = Date.now();
    if (texte === dernier.current.texte && maintenant - dernier.current.quand < 2500) return;
    dernier.current = { texte, quand: maintenant };
    if (navigator.vibrate) navigator.vibrate(60);
    lireRef.current(texte);
  };

  useEffect(() => {
    if (!actif) return undefined;
    let controles = null;
    let annule = false;
    (async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser');
        const lecteur = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
        controles = await lecteur.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, video.current, (resultat) => {
          if (resultat) transmettre(resultat.getText());
        });
        if (annule) controles.stop(); else setEtat('pret');
      } catch (e) {
        if (annule) return;
        setEtat('indisponible');
        setErreur(e?.name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorisez la caméra pour ÉvalEPS, ou utilisez une photo.' : 'Caméra indisponible sur cet appareil : utilisez une photo du QR code.');
      }
    })();
    return () => { annule = true; controles?.stop(); };
  }, [actif]);

  const depuisPhoto = async (fichier) => {
    setErreur(null);
    const url = URL.createObjectURL(fichier);
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      const r = await new BrowserQRCodeReader().decodeFromImageUrl(url);
      transmettre(r.getText());
    } catch { setErreur('Aucun QR code lisible sur cette photo. Rapprochez-vous et évitez les reflets.'); } finally { URL.revokeObjectURL(url); }
  };

  return (
    <div className="pile">
      <div className="scanner" hidden={etat === 'indisponible'}>
        <video ref={video} muted playsInline aria-label="Image de la caméra" />
        <div className="scanner-cadre" aria-hidden />
        {etat === 'demarrage' && <span className="scanner-info">Ouverture de la caméra…</span>}
      </div>
      {erreur && <div className="message alerte">{erreur}</div>}
      <label className="btn plein" style={{ cursor: 'pointer' }}>
        <Icone nom="photo" /> Lire le QR code sur une photo
        <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { if (e.target.files[0]) depuisPhoto(e.target.files[0]); e.target.value = ''; }} />
      </label>
    </div>
  );
}
