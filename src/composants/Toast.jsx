import Icone from './Icone.jsx';
export default function Toast({ toast, fermer }) {
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span><Icone nom="valider" /> {toast.texte}</span>
      {toast.action && <button type="button" onClick={() => { toast.action.faire(); fermer(); }}>{toast.action.libelle}</button>}
    </div>
  );
}
