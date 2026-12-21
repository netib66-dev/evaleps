import { useEffect, useState } from 'react';

/** Affiche un QR code net : chaque module fait un nombre entier de pixels, pour une lecture fiable à l'appareil photo. */
export default function CodeQr({ texte, tailleMax = 560 }) {
  const [rendu, setRendu] = useState(null);
  const [erreur, setErreur] = useState(null);
  useEffect(() => {
    let actif = true;
    setRendu(null);
    import('qrcode')
      .then((QRCode) => QRCode.toString(texte, { type: 'svg', errorCorrectionLevel: 'L', margin: 4, color: { dark: '#000000', light: '#ffffff' } }))
      .then((svg) => {
        if (!actif) return;
        const modules = Number(/viewBox="0 0 (\d+)/.exec(svg)?.[1]) || 1;
        const place = Math.min(tailleMax, window.innerWidth - 72, window.innerHeight * 0.62);
        setRendu({ svg, taille: modules * Math.max(2, Math.floor(place / modules)) });
      })
      .catch((e) => { if (actif) setErreur(e.message); });
    return () => { actif = false; };
  }, [texte, tailleMax]);
  if (erreur) return <div className="message erreur">{erreur}</div>;
  if (!rendu) return <div className="qr-image" aria-busy="true" />;
  return <div className="qr-image" data-qr={texte} style={{ width: rendu.taille, height: rendu.taille }} dangerouslySetInnerHTML={{ __html: rendu.svg }} />;
}
