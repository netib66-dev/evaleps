import { detailEcart, estCritereEcart, legendeEcart } from '../../lib/bareme.js';

const nombre = (x) => String(x).replace('.', ',');

/** Points d'un critère « écart » (ex. vitesse projetée), à afficher dans l'en-tête de sa carte. */
export function BadgeEcart({ critere, observations, criteresParId, sexe, baremesSexues }) {
  if (!estCritereEcart(critere)) return null;
  const d = detailEcart(critere, observations, criteresParId, sexe, baremesSexues);
  return <span className={`badge ${d.points !== null ? 'vert' : ''}`}>{d.points === null ? '—' : nombre(d.points)} / {nombre(d.pointsMax)} pts</span>;
}

/** Sous le champ : valeur réalisée, écart, et rappel du barème de l'écart. */
export function DetailEcart({ critere, observations, criteresParId, sexe, baremesSexues, points = true }) {
  if (!estCritereEcart(critere)) return null;
  const d = detailEcart(critere, observations, criteresParId, sexe, baremesSexues);
  const unite = critere.unite ? ` ${critere.unite}` : '';
  const legende = legendeEcart(critere);
  return (
    <div className="petit" style={{ marginTop: 8 }}>
      {d.reference === null
        ? <p className="muet" style={{ margin: 0 }}>L’écart s’affichera quand la valeur réalisée sera saisie.</p>
        : (
          <p className="ecart-calcule" style={{ margin: 0 }}>
            Réalisé : {nombre(d.reference)}{unite}{d.ecart !== null && <> · <strong>écart : {nombre(d.ecart)}{unite}</strong></>}
            {points && d.points !== null && <> → <strong>{nombre(d.points)} / {nombre(d.pointsMax)} pts</strong></>}
          </p>
        )}
      {points && legende.length > 0 && (
        <p className="muet" style={{ margin: '4px 0 0' }}>
          Écart{unite ? ` (${unite.trim()})` : ''} : {legende.map((l) => `${l.libelle} → ${nombre(l.points)} pt${l.points > 1 ? 's' : ''}`).join(' · ')}
        </p>
      )}
    </div>
  );
}
