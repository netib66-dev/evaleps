import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import Icone from './Icone.jsx';

const INTERVALLE_VERIFICATION = 30 * 60 * 1000; // toutes les 30 minutes

// Signale qu'une nouvelle version de l'application est prête.
// Rien ne se recharge tout seul : l'enseignant choisit le moment (par exemple entre deux classes).
export default function BandeauMiseAJour() {
  const [masque, setMasque] = useState(false);
  const { needRefresh: [nouvelleVersion], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, enregistrement) {
      if (!enregistrement) return;
      setInterval(() => {
        if (navigator.onLine && !document.hidden) enregistrement.update().catch(() => {});
      }, INTERVALLE_VERIFICATION);
    },
  });

  const mettreAJour = () => {
    updateServiceWorker(true);
    // Secours : si la nouvelle version est déjà active (page ouverte avant son installation), on recharge directement.
    setTimeout(() => window.location.reload(), 2500);
  };

  if (!nouvelleVersion || masque) return null;
  // Fenêtre au milieu de l'écran : toujours visible et touchable, sans défilement, sur téléphone comme sur tablette.
  return (
    <div className="fenetre-maj" role="dialog" aria-modal="true" aria-labelledby="titre-maj" onClick={() => setMasque(true)}>
      <div className="carte-maj" onClick={(e) => e.stopPropagation()}>
        <div className="icone-maj" aria-hidden="true"><Icone nom="installer" /></div>
        <h2 id="titre-maj">Nouvelle version disponible</h2>
        <p>Mettez à jour quand vous le souhaitez, par exemple entre deux classes. Vos données restent sur cet appareil.</p>
        <button type="button" className="btn principal-btn plein" onClick={mettreAJour} autoFocus>Mettre à jour</button>
        <button type="button" className="btn plein" onClick={() => setMasque(true)}>Plus tard</button>
      </div>
    </div>
  );
}
