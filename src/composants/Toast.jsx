import { Check } from 'lucide-react';
export default function Toast({ toast, fermer }) {
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="ligne" style={{ gap: 8, flexWrap: 'nowrap' }}><Check size={18} aria-hidden />{toast.texte}</span>
      {toast.action && <button type="button" onClick={() => { toast.action.faire(); fermer(); }}>{toast.action.libelle}</button>}
    </div>
  );
}
