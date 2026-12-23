// Logo de l'application (même image que l'icône de l'écran d'accueil).
export default function Logo({ taille = 64 }) {
  return (
    <img className="logo-app" src={`${import.meta.env.BASE_URL}icone-192-v3.png`} alt="" aria-hidden="true"
      width={taille} height={taille} style={{ width: taille, height: taille }} />
  );
}

/** Titre « ÉvalEPS » précédé du logo, pour les écrans d'accueil. */
export function TitreAvecLogo() {
  return (
    <h1 className="titre-logo" style={{ fontSize: '2rem' }} data-logo-accueil>
      <Logo taille={72} /> ÉvalEPS
    </h1>
  );
}
