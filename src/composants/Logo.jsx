// Logo de l'application (même image que l'icône de l'écran d'accueil).
export default function Logo({ taille = 64 }) {
  return (
    <img className="logo-app" src={`${import.meta.env.BASE_URL}icone-192-v3.png`} alt="" aria-hidden="true"
      width={taille} height={taille} style={{ width: taille, height: taille }} />
  );
}

