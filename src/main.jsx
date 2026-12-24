import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import BandeauMiseAJour from './composants/BandeauMiseAJour.jsx';
import AvisNouveauLogo from './composants/AvisNouveauLogo.jsx';
import { estNatif } from './outils/natif.js';
import './styles.css';
import { demarrerSynchro } from '../lib/serviceResultats.js';
import * as modeEleve from '../lib/modeEleve.js';

// Arrivée par le QR code de séance : la tablette passe directement en mode élève.
async function ouvrirSeanceDepuisAdresse() {
  if (!window.location.hash.startsWith(modeEleve.PREFIXE_ADRESSE)) return;
  const donneesQr = window.location.hash.slice(modeEleve.PREFIXE_ADRESSE.length);
  history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
  try { modeEleve.proposerSeance(await modeEleve.decoderPaquet(donneesQr)); } catch (e) { sessionStorage.setItem('evaleps:erreurSeance', e.message); }
}

// Application déjà ouverte : un QR code de séance scanné ne change que la fin de l'adresse.
window.addEventListener('hashchange', () => {
  if (window.location.hash.startsWith(modeEleve.PREFIXE_ADRESSE)) ouvrirSeanceDepuisAdresse();
});

const racine = createRoot(document.getElementById('racine'));
const lancer = () => {
  demarrerSynchro();
  ouvrirSeanceDepuisAdresse().finally(() => racine.render(
    <React.StrictMode>
      <HashRouter>
        <App />
        {/* Dans l'application iOS, l'App Store s'occupe des mises à jour et de l'icône. */}
        {!estNatif() && <BandeauMiseAJour />}
        {!estNatif() && <AvisNouveauLogo />}
      </HashRouter>
    </React.StrictMode>,
  ));
};

// Application iOS : la copie de sécurité des données est relue avant tout affichage. Sur le site, rien n'est chargé ni attendu.
if (estNatif()) {
  import('./natif/demarrer.jsx').then((m) => m.demarrerNatif(racine, lancer))
    .catch(() => racine.render(<main className="contenu ecran-ouverture"><div className="message erreur" role="alert">ÉvalEPS n’a pas pu s’ouvrir. Vos données ne sont pas modifiées : fermez l’application, puis rouvrez-la.</div></main>));
} else lancer();
