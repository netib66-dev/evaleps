// Les images sont dans public/aide/ et mises en cache par la PWA : l'aide reste lisible hors connexion.
const BASE = `${import.meta.env.BASE_URL}aide/`;

/** Capture d'écran de l'Aide (données fictives), avec sa légende. */
export default function CaptureAide({ nom, alt, tablette }) {
  return (
    <figure className={`aide-capture${tablette ? ' tablette' : ''}`}>
      <img src={`${BASE}${nom}.webp`} alt={alt} loading="lazy" />
      <figcaption>{alt}</figcaption>
    </figure>
  );
}
