import { useState } from 'react';
import { useAction } from '../outils/useDonnees.js';
import { reglerEpreuve } from '../../lib/serviceResultats.js';
import { REFERENCES, reglagesEfficience, usageDe } from '../../lib/efficience.js';
import { estEfficience } from '../../lib/bareme.js';
import { minSec } from '../outils/format.js';
import Icone from './Icone.jsx';

const nb = (x, d = 2) => Number(x).toFixed(d).replace(/\.?0+$/, '').replace('.', ',');
export const texteRatio = (r) => (r === null || r === undefined ? '—' : r.toFixed(3).replace('.', ','));
const texteLimite = (r) => (r.limite > 0 ? `${nb(r.limite)} min` : 'sans limite');

export const BadgeRecord = () => <span className="badge orange" data-record><Icone nom="score" /> Record ratio</span>;

/** Mesures d'un élève : ratio (3 décimales), temps en minutes, retard, points, record. */
export function MesuresEfficience({ mesure, record, reglages, points = true, compact = false }) {
  if (!mesure) return compact ? null : <p className="petit muet" style={{ margin: '0 0 8px' }}>Le ratio s’affichera quand les balises validées et le temps seront saisis.</p>;
  const retard = mesure.retardSec > 0 ? `Retard : ${minSec(mesure.retardSec)}` : null;
  if (compact) return <div className="ligne petit" style={{ gap: 6, marginTop: 6 }} data-ratio><strong>{texteRatio(mesure.ratio)} bal/min</strong>{points && mesure.points !== null && <span className="badge vert">{nb(mesure.points)} / {nb(reglages.points)} pts</span>}{retard && <span className="badge rouge">{retard}</span>}{record && <BadgeRecord />}</div>;
  return (
    <div className="carte efficience" data-efficience>
      <div className="ligne entre">
        <strong className="efficience-ratio">{texteRatio(mesure.ratio)} bal/min</strong>
        {points && <strong className="efficience-ratio" data-points-efficience>{mesure.points === null ? '—' : nb(mesure.points)} / {nb(reglages.points)}</strong>}
      </div>
      <div className="ligne" style={{ gap: 6 }}>
        {record && <BadgeRecord />}
        {retard ? <span className="badge rouge">{retard}</span> : reglages.limite > 0 && <span className="badge vert">Dans le temps</span>}
        <span>{nb(mesure.temps / 60)} min · référence {texteRatio(mesure.ratioMax)}</span>
      </div>
      {mesure.ratioRetenu !== mesure.ratio && <div className="petit">Ratio retenu après décote du retard : <strong>{texteRatio(mesure.ratioRetenu)}</strong></div>}
      {retard && reglages.retard === 'plafond' && <div className="petit">En retard : note plafonnée à {nb(reglages.plafond)}.</div>}
      {Number(reglages.nbBalises) > 0 && mesure.balises > Number(reglages.nbBalises) && <div className="petit" style={{ color: 'var(--rouge)', fontWeight: 700 }}>{nb(mesure.balises)} balises pour {nb(reglages.nbBalises)} posées : vérifiez la saisie.</div>}
    </div>
  );
}

/** Meilleur ratio (un par groupe comparé), et alerte s'il vient d'une course très courte. */
export function ReferencesEfficience({ efficience, eleves, groupes = [] }) {
  if (!efficience) return null;
  const { reglages, parCle, douteux } = efficience;
  const nom = (id) => { const e = eleves.find((x) => x.id === id); return e ? `${e.prenom} ${e.nom}` : '—'; };
  const titre = (cle) => ({ classe: 'Meilleur ratio', F: 'Filles', M: 'Garçons', non_renseigne: 'Sexe non renseigné', sans_groupe: 'Sans groupe' })[cle] || groupes.find((g) => g.id === cle)?.nom || 'Groupe';
  const records = Object.entries(parCle);
  return (
    <div data-references>
      {reglages.reference === 'manuel' && <div className="message info">Ratio de référence fixé : <strong>{texteRatio(reglages.ratioMax)} bal/min</strong></div>}
      {records.map(([cle, r]) => <div key={cle} className="message ok"><Icone nom="score" /> {reglages.reference === 'manuel' ? 'Meilleur ratio' : titre(cle)} : <strong>{texteRatio(r.ratio)} bal/min</strong>, {nom(r.eleveId)} ({nb(r.balises)} balise{r.balises > 1 ? 's' : ''})</div>)}
      {douteux.map((r) => <div key={r.eleveId} className="message alerte" data-record-douteux><Icone nom="alerte" /> Le record de {nom(r.eleveId)} vient d’une course très courte ({nb(r.balises)} balise{r.balises > 1 ? 's' : ''}) et fait baisser les autres notes d’efficience. Dans les réglages de l’épreuve, vous pouvez exiger un minimum de balises pour fixer la référence.</div>)}
    </div>
  );
}

/** Réglages de l'épreuve, modifiables tant que l'évaluation n'est pas clôturée : les notes sont aussitôt recalculées. */
export function ReglagesEpreuve({ evaluation: ev, groupes = [], ecriture, afficher }) {
  const competence = (ev.copieCriteres?.competences || []).find(estEfficience);
  const actuels = competence ? reglagesEfficience(competence, ev) : null;
  const [f, setF] = useState(null);
  const { erreur, enCours, executer } = useAction();
  if (!competence) return null;
  const x = f || actuels;
  const usages = [...new Set(groupes.map(usageDe))].sort();
  const maj = (champs) => setF({ ...x, ...champs });
  const nombre = (cle, props = {}) => ({ type: 'number', inputMode: 'decimal', min: 0, step: 'any', value: x[cle], onChange: (e) => maj({ [cle]: e.target.value }), ...props });
  const enregistrer = () => executer(async () => {
    if (!(Number(x.ratioMax) > 0) && x.reference === 'manuel') throw new Error('Indiquez un ratio de référence supérieur à 0, par exemple 0,6.');
    const num = (v, def) => (v === '' || !Number.isFinite(Number(v)) ? def : Math.max(0, Number(v)));
    await reglerEpreuve(ev.id, {
      lieu: String(x.lieu || '').trim(), limite: num(x.limite, 0), nbBalises: num(x.nbBalises, ''), reference: x.reference, usageGroupes: x.usageGroupes || (x.reference === 'groupe' ? usages[0] || '' : ''), ratioMax: num(x.ratioMax, actuels.ratioMax),
      retard: x.retard, plafond: num(x.plafond, actuels.plafond), pas: Number(x.pas), minBalises: Math.max(1, Math.round(num(x.minBalises, 1))),
    });
    setF(null);
    afficher(ev.statut === 'brouillon' ? 'Réglages enregistrés' : 'Réglages enregistrés, notes recalculées');
  });
  const modifiable = ecriture && ev.statut !== 'cloturee';
  return (
    <details className="carte" data-reglages-epreuve>
      <summary className="co-resume"><Icone nom="orientation" /> Réglages de l’épreuve · {texteLimite(actuels)}{actuels.lieu ? ` · ${actuels.lieu}` : ''}</summary>
      <fieldset disabled={!modifiable} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <div className="grille">
          <label className="champ"><span>Lieu</span><input value={x.lieu} maxLength={60} placeholder="ex. Forêt" onChange={(e) => maj({ lieu: e.target.value })} /></label>
          <label className="champ"><span>Temps limite (min)</span><input {...nombre('limite')} /></label>
          <label className="champ"><span>Balises posées</span><input {...nombre('nbBalises', { step: 1 })} /></label>
        </div>
        <label className="champ"><span>Ratio de référence (donne la note maximale d’efficience)</span>
          <select value={x.reference} onChange={(e) => maj({ reference: e.target.value })}>{Object.entries(REFERENCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        {x.reference === 'groupe' && (usages.length ? (
          <>
            <label className="champ"><span>Groupes à utiliser</span>
              <select value={x.usageGroupes || usages[0]} onChange={(e) => maj({ usageGroupes: e.target.value })}>{usages.map((v) => <option key={v}>{v}</option>)}</select>
            </label>
            <p className="petit muet">Les élèves sans groupe sont comparés entre eux. Si vous changez les groupes, touchez « Recalculer » dans le bilan.</p>
          </>
        ) : <div className="message alerte">Cette classe n’a pas de groupe : créez-les dans la fiche de la classe, sinon toute la classe est comparée ensemble.</div>)}
        <div className="grille">
          {x.reference === 'manuel'
            ? <label className="champ"><span>Ratio fixé (balises par minute)</span><input {...nombre('ratioMax')} /></label>
            : <label className="champ"><span>Balises au moins pour fixer la référence</span><input {...nombre('minBalises', { min: 1, step: 1 })} /></label>}
          <label className="champ"><span>En cas de retard</span>
            <select value={x.retard} onChange={(e) => maj({ retard: e.target.value })}><option value="decote">Ratio réduit en proportion du retard</option><option value="plafond">Note d’efficience plafonnée</option></select>
          </label>
          {x.retard === 'plafond' && <label className="champ"><span>Plafond (points sur {nb(actuels.points)})</span><input {...nombre('plafond')} /></label>}
          <label className="champ"><span>Arrondi de l’efficience</span>
            <select value={x.pas} onChange={(e) => maj({ pas: e.target.value })}><option value={0.25}>Au quart de point</option><option value={0.5}>Au demi-point</option></select>
          </label>
        </div>
        <p className="petit muet">{x.retard === 'plafond' ? 'Le ratio ne change pas, mais la note d’efficience d’un élève en retard ne dépasse pas le plafond.' : 'Exemple : 3 min de retard pour 30 min autorisées retirent 10 % du ratio.'}</p>
        {erreur && <div className="message erreur" role="alert">{erreur}</div>}
        {modifiable && <button type="button" className="btn vert" disabled={!f || enCours} onClick={enregistrer} data-enregistrer-epreuve>Enregistrer les réglages</button>}
      </fieldset>
      {ev.statut === 'cloturee' && <p className="petit muet">Évaluation clôturée : rouvrez-la pour changer ces réglages.</p>}
    </details>
  );
}
