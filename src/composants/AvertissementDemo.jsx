import { modeDonnees, choisirMode } from '../../lib/accesDonnees.js';
import Icone from './Icone.jsx';

export const enDemo = () => modeDonnees() === 'demo';

/** En démonstration seulement : rappel de n'utiliser que des élèves inventés, avec un accès direct au mode établissement. */
export default function AvertissementDemo() {
  if (!enDemo()) return null;
  return (
    <div className="message alerte petit" role="note" data-avertissement-demo>
      <p style={{ margin: '0 0 8px' }}><Icone nom="demo" /> <strong>Démonstration</strong> : n’utilisez que des noms inventés. Ces données ne sont pas protégées par un code et peuvent être effacées. Pour vos vraies classes, passez au mode établissement.</p>
      <button type="button" className="btn avec-icone" onClick={() => choisirMode('etablissement')} data-vers-etablissement-demo><Icone nom="etablissement" /> Passer au mode établissement</button>
    </div>
  );
}
