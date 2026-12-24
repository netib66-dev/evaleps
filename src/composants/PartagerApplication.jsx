import { useState } from 'react';
import CodeQr from './CodeQr.jsx';
import Icone from './Icone.jsx';
import { adresseApplication } from '../outils/adresse.js';
import { estNatif } from '../outils/natif.js';

/**
 * QR code de connexion : à faire scanner par un collègue ou une tablette pour ouvrir ÉvalEPS.
 * Il ne contient que l'adresse de l'application : aucun code, aucune clé, aucune donnée.
 */
export default function PartagerApplication() {
  const [message, setMessage] = useState(null);
  const adresse = adresseApplication();
  const partager = async () => {
    try {
      if (estNatif()) { await (await import('../natif/partage.js')).partagerLienNatif({ title: 'ÉvalEPS', text: 'Ouvrir ÉvalEPS', url: adresse }); return; }
      if (navigator.share) { await navigator.share({ title: 'ÉvalEPS', text: 'Ouvrir ÉvalEPS', url: adresse }); return; }
      await navigator.clipboard.writeText(adresse);
      setMessage('Adresse copiée.');
    } catch (e) {
      if (e?.name !== 'AbortError') setMessage('Copie impossible : notez l’adresse ci-dessous.');
    }
  };
  return (
    <section className="carte pile" data-partager-app>
      <h2 style={{ margin: 0 }}><Icone nom="qr" /> QR code de connexion</h2>
      <p className="petit muet" style={{ margin: 0 }}>À scanner avec l’appareil photo d’une tablette ou du téléphone d’un collègue pour ouvrir ÉvalEPS. Il ne contient que l’adresse de l’application : aucun code, aucune clé, aucune donnée.</p>
      <a href={adresse} target="_blank" rel="noopener noreferrer" className="qr-connexion-app" aria-label="Ouvrir ÉvalEPS dans un nouvel onglet">
        <CodeQr texte={adresse} tailleMax={220} />
      </a>
      <p className="petit" style={{ margin: 0, textAlign: 'center', wordBreak: 'break-all' }}>{adresse}</p>
      <button type="button" className="btn plein" onClick={partager}><Icone nom="envoyer" /> Partager le lien</button>
      {message && <div className="message info petit" role="status">{message}</div>}
    </section>
  );
}
