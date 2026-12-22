import { avecIcone } from './Icone.jsx';
export default function Onglets({ onglets, actif, changer }) {
  return (
    <div className="onglets" role="tablist">
      {onglets.map((o) => (
        <button key={o.cle} type="button" role="tab" aria-selected={actif === o.cle} className={actif === o.cle ? 'actif' : ''} onClick={() => changer(o.cle)}>
          {avecIcone(o.libelle)}
        </button>
      ))}
    </div>
  );
}
