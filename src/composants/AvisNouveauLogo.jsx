import { useState } from 'react';

// iOS ne permet à aucune application web de changer l'icône déjà posée sur l'écran d'accueil :
// elle est figée au moment de l'ajout. On prévient donc une seule fois, sur iPad / iPhone,
// quand le logo a changé, avec la marche à suivre.
export const VERSION_LOGO = '3';
const CLE = 'evaleps.logoVu';

const estIosInstalle = () => {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installe = window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && installe;
};

export default function AvisNouveauLogo() {
  const [visible, setVisible] = useState(() => {
    try { return estIosInstalle() && localStorage.getItem(CLE) !== VERSION_LOGO; } catch { return false; }
  });
  const fermer = () => { try { localStorage.setItem(CLE, VERSION_LOGO); } catch { /* ignore */ } setVisible(false); };
  if (!visible) return null;
  return (
    <div className="fenetre-maj" role="dialog" aria-modal="true" aria-labelledby="titre-logo" onClick={fermer}>
      <div className="carte-maj" onClick={(e) => e.stopPropagation()} data-avis-logo>
        <img src="./apple-touch-icon-v3.png" alt="" width="72" height="72" style={{ borderRadius: 16, alignSelf: 'center' }} />
        <h2 id="titre-logo">ÉvalEPS a un nouveau logo</h2>
        <p>Sur iPad et iPhone, l'icône de l'écran d'accueil ne change pas toute seule. Pour l'afficher :</p>
        <ol style={{ textAlign: 'left', margin: 0, paddingLeft: 22 }}>
          <li>Mon compte → <b>Sauvegarder</b> mes données (par prudence) ;</li>
          <li>appui long sur l'icône → <b>Supprimer l'app</b> ;</li>
          <li>dans Safari, ouvrir ÉvalEPS → <b>Partager → Sur l'écran d'accueil</b>.</li>
        </ol>
        <p style={{ fontSize: '.9em', opacity: .8 }}>Vos données restent dans Safari. Vous pouvez aussi garder l'ancienne icône : l'application fonctionne de la même façon.</p>
        <button type="button" className="btn principal-btn plein" onClick={fermer} autoFocus>J'ai compris</button>
      </div>
    </div>
  );
}
