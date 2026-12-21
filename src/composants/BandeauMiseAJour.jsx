import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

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
  return (
    <div className="bandeau-maj" role="status">
      <span>Nouvelle version disponible</span>
      <button type="button" className="maj" onClick={mettreAJour}>Mettre à jour</button>
      <button type="button" className="plus-tard" onClick={() => setMasque(true)}>Plus tard</button>
    </div>
  );
}
