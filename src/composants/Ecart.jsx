import { efficaciteCompetence, quotientCompetence, gardienCompetence, detailEcart, estCritereEcart, estNote, legendeEcart, pointsDepuisValeur, pointsMaxCritere } from '../../lib/bareme.js';
import Icone from './Icone.jsx';

const nombre = (x) => String(x).replace('.', ',');

/** Points d'un critère « écart » (ex. vitesse projetée), à afficher dans la case de saisie. */
export function suffixeEcart(critere, observations, criteresParId, sexe, baremesSexues) {
  if (!estCritereEcart(critere)) return null;
  const d = detailEcart(critere, observations, criteresParId, sexe, baremesSexues);
  return { texte: `${d.points === null ? '—' : nombre(d.points)} / ${nombre(d.pointsMax)} pts`, vert: d.points !== null };
}

/** Points d'une valeur saisie (ex. vitesse moyenne sur 10), à afficher dans la case : seulement si une valeur est saisie. */
export function suffixePoints(critere, valeur, sexe, baremesSexues) {
  if (estCritereEcart(critere) || !estNote(critere) || valeur === null || valeur === undefined || valeur === '') return null;
  const p = pointsDepuisValeur(critere, valeur, sexe, baremesSexues);
  if (p === null) return null;
  // Points par action (ex. but +2) : contribution de ce compteur au total de la compétence.
  if (critere.bareme?.mode === 'parAction') return { texte: `${p > 0 ? '+' : p < 0 ? '−' : ''}${nombre(Math.abs(p))} pt${Math.abs(p) > 1 ? 's' : ''}`, vert: p >= 0 };
  return { texte: `${nombre(p)} / ${nombre(pointsMaxCritere(critere))} pts`, vert: true };
}

/** Points à afficher dans la case de saisie : critère « écart » ou valeur notée. */
export function suffixeSaisie(critere, valeur, observations, criteresParId, sexe, baremesSexues) {
  return estCritereEcart(critere) ? suffixeEcart(critere, observations, criteresParId, sexe, baremesSexues) : suffixePoints(critere, valeur, sexe, baremesSexues);
}

/** Sous le champ : valeur réalisée, écart, et rappel du barème de l'écart. */
export function DetailEcart({ critere, observations, criteresParId, sexe, baremesSexues, points = true, legende: avecLegende = true }) {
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
          </p>
        )}
      {points && avecLegende && legende.length > 0 && (
        <p className="muet" style={{ margin: '4px 0 0' }}>
          Écart{unite ? ` (${unite.trim()})` : ''} : {legende.map((l) => `${l.libelle} → ${nombre(l.points)} pt${l.points > 1 ? 's' : ''}`).join(' · ')}
        </p>
      )}
    </div>
  );
}

/** Sous le titre d'une compétence « ratio » : tirs tentés, points obtenus sur points possibles, efficacité. */
export function LigneEfficacite({ competence, observations, points = true, gardienTitulaire = false }) {
  if (gardienTitulaire && competence?.exclueGardien) return <div className="message info petit" style={{ margin: '0 0 8px' }} data-exclue><Icone nom="gardien" /> Gardien tout le match : cette compétence ne compte pas dans sa note.</div>;
  if (competence?.gardien?.encaisses && competence?.gardien?.tentes) {
    const g = gardienCompetence(competence, observations);
    if (g.pourcentage === null && competence.ratio) return LigneEfficacite({ competence: { ...competence, gardien: null }, observations, points });
    if (g.pourcentage === null) return <div className="petit muet" style={{ margin: '0 0 8px' }}><Icone nom="gardien" /> Gardien : saisir les tirs adverses et les buts encaissés seulement s’il a été gardien (il n’est alors noté que là-dessus).</div>;
    return (
      <div className="carte ligne entre" style={{ margin: '0 0 8px', padding: '8px 12px', background: 'var(--bleu-clair)', borderColor: 'var(--bleu-clair)' }} data-efficacite>
        <span><Icone nom="gardien" /> Gardien : <strong>{g.encaisses}</strong> but(s) encaissé(s) sur {g.tentes} tir(s) adverse(s) cadré(s)</span>
        <strong style={{ fontSize: '1.2rem' }}>{`Efficacité ${nombre(g.pourcentage)} %`}</strong>
      </div>
    );
  }
  if (competence?.quotient?.num && competence?.quotient?.den) {
    const q = quotientCompetence(competence, observations);
    const nom = (id) => (competence.criteres || []).find((k) => k.id === id)?.libelle || '';
    return (
      <div className="carte ligne entre" style={{ margin: '0 0 8px', padding: '8px 12px', background: 'var(--bleu-clair)', borderColor: 'var(--bleu-clair)' }} data-efficacite>
        <span>{nom(competence.quotient.num)} : <strong>{q.num}</strong> sur {q.den} ({nom(competence.quotient.den).toLowerCase()})</span>
        <strong style={{ fontSize: '1.2rem' }}>{q.pourcentage === null ? 'Efficacité —' : `Efficacité ${nombre(q.pourcentage)} %`}</strong>
      </div>
    );
  }
  if (!competence?.ratio) return null;
  const e = efficaciteCompetence(competence, observations);
  // Aucun tir tenté, mais l'élève a des saisies : 0 % (comme dans la note).
  if (e.pourcentage === null && (observations || []).some((o) => o.valeur !== null && o.valeur !== undefined && o.valeur !== '')) e.pourcentage = 0;
  return (
    <div className="carte ligne entre" style={{ margin: '0 0 8px', padding: '8px 12px', background: 'var(--bleu-clair)', borderColor: 'var(--bleu-clair)' }} data-efficacite>
      <span>Tirs tentés : <strong>{e.tentes}</strong>{points && e.tentes > 0 ? <> · {nombre(e.points)} pts sur {nombre(e.max)}</> : null}</span>
      <strong style={{ fontSize: '1.2rem' }}>{e.pourcentage === null ? 'Efficacité —' : `Efficacité ${nombre(e.pourcentage)} %`}</strong>
    </div>
  );
}
