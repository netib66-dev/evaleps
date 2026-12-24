import { NOMS_MAITRISE, estEfficience, estNote, estParAction, pointsMaxCritere, repartitionPoids } from '../../lib/bareme.js';
import { REFERENCES, reglagesEfficience } from '../../lib/efficience.js';
import { valeurObservation, LIBELLES_TYPE } from '../outils/format.js';
import Icone from './Icone.jsx';

const nb = (x, d = 2) => (Math.round(Number(x) * 10 ** d) / 10 ** d).toString().replace('.', ',');
const pts = (x) => `${nb(x)} pt${Math.abs(Number(x)) > 1 ? 's' : ''}`;
const LIBELLE_ESSAI = { meilleur: 'le meilleur essai', dernier: 'le dernier essai', moyenne: 'la moyenne des essais' };

/** Tableau de paliers : « de … à … → points » ; le dernier palier s'écrit « … et plus ». */
function TablePaliers({ critere, paliers, titre }) {
  if (!paliers?.length) return <p className="petit muet" style={{ margin: '4px 0' }}>{titre ? `${titre} : ` : ''}aucun palier (compté sans points).</p>;
  const tri = [...paliers].sort((a, b) => Number(a.de) - Number(b.de));
  const v = (x) => valeurObservation(critere, x);
  return (
    <div className="defile-x" style={{ margin: '4px 0' }}>
      {titre && <div className="petit" style={{ fontWeight: 700 }}>{titre}</div>}
      <table className="tableau petit" style={{ width: 'auto' }}>
        <thead><tr><th>{critere.typeSaisie === 'temps' ? 'Temps' : 'Valeur'}</th><th>Points</th></tr></thead>
        <tbody>{tri.map((p, i) => (
          <tr key={i}><td>{i === tri.length - 1 && tri.length > 1 ? `${v(p.de)} et plus` : Number(p.de) === Number(p.a) ? v(p.de) : `${v(p.de)} à ${v(p.a)}`}</td><td>{nb(p.points)}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

/** Filles et garçons côte à côte quand les deux jeux ont les mêmes points (ex. vitesses du demi-fond). */
function TableFG({ critere, f, m }) {
  const tf = [...f].sort((a, b) => Number(a.de) - Number(b.de));
  const tm = [...m].sort((a, b) => Number(a.de) - Number(b.de));
  const v = (x) => valeurObservation(critere, x);
  const cellule = (t, i) => (i === t.length - 1 ? `${v(t[i].de)} et plus` : Number(t[i].de) === Number(t[i].a) ? v(t[i].de) : `${v(t[i].de)} à ${v(t[i].a)}`);
  return (
    <div className="defile-x" style={{ margin: '4px 0' }}>
      <table className="tableau petit" style={{ width: 'auto' }}>
        <thead><tr><th>Points</th><th>Filles</th><th>Garçons</th></tr></thead>
        <tbody>{tf.map((p, i) => <tr key={i}><td>{nb(p.points)}</td><td>{cellule(tf, i)}</td><td>{cellule(tm, i)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** Long tableau (plus de 8 paliers) : replié, à déplier. */
function Repli({ n, children }) {
  if (n <= 8) return children;
  return <details style={{ margin: '4px 0' }}><summary className="petit" style={{ cursor: 'pointer', fontWeight: 700 }}>Voir les {n} paliers</summary>{children}</details>;
}

/** Barème d'un critère, en clair. */
function DetailCritere({ critere: k, tous, sexues }) {
  const b = k.bareme || {};
  const lignes = [];
  let bloc = null;
  if (k.typeSaisie === 'texte') lignes.push('Observation écrite, sans points.');
  else if (k.typeSaisie === 'case') lignes.push(`Oui → ${pts(b.points || 0)} ; Non → 0.`);
  else if (k.typeSaisie === 'echelle') {
    if (b.niveaux?.[0]?.maitrise) {
      const points = (n) => b.niveaux.filter((x) => x.maitrise === n).map((x) => Number(x.points));
      bloc = (
        <ul className="petit" style={{ margin: '4px 0', paddingLeft: 18 }}>
          {[1, 2, 3, 4].filter((n) => points(n).length).map((n) => { const p = points(n); return <li key={n}><strong>{NOMS_MAITRISE[n - 1]}, {p.length > 1 ? `${nb(Math.min(...p))} à ${pts(Math.max(...p))}` : pts(p[0])}</strong> : {b.maitrises?.[n - 1]}</li>; })}
        </ul>
      );
    } else bloc = <ul className="petit" style={{ margin: '4px 0', paddingLeft: 18 }}>{(b.niveaux || []).map((n, i) => <li key={i}>{n.libelle} → {pts(n.points)}</li>)}</ul>;
  } else if (b.mode === 'parAction') lignes.push(`${Number(b.points) > 0 ? '+' : '−'}${pts(Math.abs(b.points))} par action.`);
  else if (b.mode === 'quotient') lignes.push('Compté, sans points propres : sert au calcul de la compétence.');
  else if (b.mode === 'lineaire') {
    const ligne = (min, max, qui = '') => `${qui}${valeurObservation(k, min)} → 0 pt ; ${valeurObservation(k, max)} → ${pts(b.pointsMax)} ; proportionnel entre les deux.`;
    if (sexues && b.distinctsFM && b.minF !== undefined) { lignes.push(ligne(b.minF, b.maxF, 'Filles : ')); lignes.push(ligne(b.minM, b.maxM, 'Garçons : ')); } else lignes.push(ligne(b.min, b.max));
  } else {
    const fg = sexues && b.distinctsFM && (b.paliersF?.length || b.paliersM?.length);
    const memesPoints = fg && b.paliersF?.length === b.paliersM?.length
      && [...b.paliersF].sort((x, y) => x.de - y.de).every((p, i) => Number(p.points) === Number([...b.paliersM].sort((x, y) => x.de - y.de)[i].points));
    const n = fg ? Math.max(b.paliersF?.length || 0, b.paliersM?.length || 0) : (b.paliers?.length || 0);
    bloc = (
      <Repli n={n}>
        {memesPoints ? <TableFG critere={k} f={b.paliersF} m={b.paliersM} />
          : fg ? <>{b.paliersF?.length > 0 && <TablePaliers critere={k} paliers={b.paliersF} titre="Filles" />}{b.paliersM?.length > 0 && <TablePaliers critere={k} paliers={b.paliersM} titre="Garçons" />}</>
            : <TablePaliers critere={k} paliers={b.paliers} />}
      </Repli>
    );
  }
  if (Array.isArray(b.ecartAvec) && b.ecartAvec.length) {
    const ref = b.ecartAvec.map((id) => tous.find((x) => x.id === id)?.libelle).filter(Boolean).join(' ou ');
    lignes.unshift(`Barème appliqué à l’écart (en valeur absolue) entre la valeur saisie et ${ref || 'la valeur de référence'}.`);
  }
  if (b.pointsSur && Number(b.pointsSur) > pointsMaxCritere({ ...k, bareme: { ...b, pointsSur: 0 } })) lignes.push(`Noté sur ${nb(b.pointsSur)} (le meilleur palier ne donne pas le maximum).`);
  if (Number(k.nbEssais) > 1) lignes.push(`${k.nbEssais} essais : on retient ${LIBELLE_ESSAI[k.essaiRetenu] || LIBELLE_ESSAI.meilleur}.`);
  if (k.compteur) lignes.push(k.facultatif ? 'Compteur facultatif : vide, il ne compte pas.' : 'Compteur : non touché, il vaut 0 dès que l’élève a une saisie.');
  if (k.sens === 'plus_bas' && ['temps', 'distance', 'nombre', 'score'].includes(k.typeSaisie) && b.mode !== 'parAction') lignes.push('Plus bas = mieux.');
  return (
    <li style={{ marginBottom: 8 }} data-bareme-critere={k.id}>
      <strong>{k.libelle}</strong> <span className="muet petit">({LIBELLES_TYPE[k.typeSaisie]}{k.unite ? `, ${k.unite}` : ''})</span>
      {lignes.map((l, i) => <div key={i} className="petit">{l}</div>)}
      {bloc}
    </li>
  );
}

/** Explication du calcul d'une compétence et part de la note de chaque critère. */
function calculCompetence(c, pointsCompetence, tous = [], evaluation = null) {
  if (estEfficience(c)) {
    const r = reglagesEfficience(c, evaluation);
    const retard = r.limite > 0 ? (r.retard === 'plafond' ? ` Retard sur ${nb(r.limite)} min : note plafonnée à ${pts(r.plafond)}.` : ` Retard sur ${nb(r.limite)} min : ratio réduit en proportion.`) : '';
    const reference = r.reference === 'manuel' ? `${nb(r.ratioMax, 3)} balise par minute` : REFERENCES[r.reference].toLowerCase();
    return { texte: `Ratio = balises validées ÷ temps en minutes. Points = ratio ÷ référence × ${nb(pointsCompetence)}, au plus ${nb(pointsCompetence)}, arrondis au pas de ${nb(r.pas)}. Référence : ${reference}.${retard} Aucune balise : 0.`, parts: {} };
  }
  const notes = (c.criteres || []).filter(estNote);
  if (c.gardien?.encaisses && c.gardien?.tentes) {
    const nom = (id) => (tous.find((k) => k.id === id)?.libelle || id).replace(/^gardien\s*[–-]\s*/i, '').toLowerCase();
    const roles = [c.gardien.encaisses, c.gardien.tentes];
    const base = calculCompetence({ ...c, gardien: null, criteres: (c.criteres || []).filter((k) => !roles.includes(k.id) && !k.role) }, pointsCompetence, tous);
    const ratio = `1 − ${nom(c.gardien.encaisses)} ÷ ${nom(c.gardien.tentes)}`;
    return { texte: `Joueur de champ : ${base.texte.charAt(0).toLowerCase()}${base.texte.slice(1)} Gardien tout le match : seulement ${ratio} (ex. 3 buts encaissés sur 10 tirs cadrés → 70 %), × ${nb(pointsCompetence)} points. Joueur de champ passé gardien : moyenne des deux.`, parts: base.parts };
  }
  if (c.quotient?.num && c.quotient?.den) {
    const nom = (id) => c.criteres.find((k) => k.id === id)?.libelle || id;
    return { texte: `${nom(c.quotient.num)} ÷ ${nom(c.quotient.den)}, entre 0 et 100 %, × ${nb(pointsCompetence)} points. Aucun « ${nom(c.quotient.den).toLowerCase()} » : compétence non notée.`, parts: {} };
  }
  if (c.ratio) {
    const actions = notes.filter(estParAction);
    const meilleur = Math.max(0, ...actions.map((k) => Number(k.bareme.points)));
    return { texte: `Ratio d’efficacité : actions tentées = ${actions.map((k) => k.libelle.toLowerCase()).join(' + ')} ; efficacité = points obtenus ÷ (actions tentées × ${nb(meilleur)}), entre 0 et 100 %, × ${nb(pointsCompetence)} points. Aucune action tentée = 0.`, parts: {} };
  }
  if (Number(c.cumulMax) > 0) return { texte: `Les points des actions s’additionnent ; total entre 0 et ${nb(c.cumulMax)} (= 100 % de la compétence), × ${nb(pointsCompetence)} points.`, parts: {} };
  if (c.auChoix) return { texte: `Un seul critère au choix : son pourcentage (points ÷ maximum du critère) × ${nb(pointsCompetence)} points. Si plusieurs sont remplis, le meilleur compte.`, parts: {} };
  const pc = repartitionPoids(notes);
  const parts = Object.fromEntries(notes.map((k, i) => [k.id, (pc[i] / 100) * pointsCompetence]));
  const facultatif = notes.some((k) => k.facultatif) ? ' Un critère facultatif laissé vide ne compte pas : les autres se partagent ses points.' : '';
  return { texte: (notes.length > 1 ? 'Chaque critère compte selon son poids : (points obtenus ÷ maximum du critère) × sa part de la note.' : `(points obtenus ÷ maximum du critère) × ${nb(pointsCompetence)} points.`) + facultatif, parts };
}

/** Barème complet d'une évaluation, tel qu'il est appliqué (copie figée). */
export default function BaremeDetaille({ evaluation: ev }) {
  const copie = ev?.copieCriteres || { competences: [] };
  const noteMax = Number(ev?.noteMax) || 20;
  const competences = copie.competences || [];
  const pc = repartitionPoids(competences);
  const tous = competences.flatMap((c) => c.criteres || []);
  const ARRONDI = { 0.01: 'au centième', 0.1: 'au dixième', 0.25: 'au quart de point', 0.5: 'au demi-point', 1: 'au point' };
  return (
    <div data-bareme>
      <div className="defile-x"><table className="tableau">
        <thead><tr><th>Compétence</th><th>Points</th></tr></thead>
        <tbody>
          {competences.map((c, i) => <tr key={c.id}><td>{c.nom}</td><td><strong>{nb((pc[i] / 100) * noteMax)}</strong> / {noteMax}</td></tr>)}
          <tr><td><strong>Total</strong></td><td><strong>{noteMax}</strong></td></tr>
        </tbody>
      </table></div>
      {competences.map((c, i) => {
        const pointsC = (pc[i] / 100) * noteMax;
        const calc = calculCompetence(c, pointsC, tous, ev);
        return (
          <div className="carte" key={c.id} data-bareme-competence={c.id}>
            <div className="ligne entre"><strong>{c.nom}</strong><span className="badge vert">{nb(pointsC)} / {noteMax} pts</span></div>
            {c.description && <p className="petit muet" style={{ margin: '4px 0' }}>{c.description}</p>}
            <p className="petit" style={{ margin: '4px 0 8px' }}><strong>Calcul :</strong> {calc.texte}</p>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {(c.criteres || []).map((k) => (
                <div key={k.id}>
                  {calc.parts[k.id] !== undefined && <div className="petit badge" style={{ float: 'right' }}>{nb(calc.parts[k.id])} pts de la note</div>}
                  <DetailCritere critere={k} tous={tous} sexues={!!ev.baremesSexues} />
                </div>
              ))}
            </ul>
          </div>
        );
      })}
      <div className="carte petit">
        <strong>Règles générales</strong>
        <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
          <li>Note sur {noteMax}, arrondie {ARRONDI[ev.pasArrondi] || `au pas de ${nb(ev.pasArrondi)}`}.</li>
          <li>Un critère non observé n’est pas compté (il ne vaut pas zéro) : la note se calcule sur ce qui a été observé, ramenée sur {noteMax}.</li>
          <li>Moins de 50 % des points observés : « Non évaluable » (sauf aptitude partielle). Élève inapte : « Non évaluable ».</li>
          {competences.some((c) => c.exclueGardien) && (
            <li><Icone nom="gardien" /> Gardien tout le match (case cochée) : noté seulement sur {competences.filter((c) => !c.exclueGardien).map((c) => `${c.nom.toLowerCase()} (${nb((pc[competences.indexOf(c)] / 100) * noteMax)} pts)`).join(' et ')}, soit {nb(competences.filter((c) => !c.exclueGardien).reduce((t, c) => t + (pc[competences.indexOf(c)] / 100) * noteMax, 0))} points ramenés sur {noteMax}. Les autres élèves, y compris un joueur de champ passé gardien, ont le barème commun.</li>
          )}
          {ev.baremesSexues && <li>Barèmes différenciés filles / garçons quand le critère en a.</li>}
          <li>Barème figé le {copie.figeLe ? new Date(copie.figeLe).toLocaleDateString('fr-FR') : '—'} : modifier l’activité ne change pas cette évaluation.</li>
        </ul>
      </div>
    </div>
  );
}
