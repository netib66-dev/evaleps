import { useState } from 'react';
import { NIVEAUX_ECHELLE_DEFAUT, NOMS_MAITRISE, pointsDepuisValeur, pointsMaxCritere, TYPES_NUMERIQUES } from '../../../lib/bareme.js';
import { lireTemps } from '../../../lib/temps.js';
import ChampTemps from '../../composants/ChampTemps.jsx';
import Icone from '../../composants/Icone.jsx';

const nombre = (v) => (v === '' || v === null || v === undefined ? '' : Number(String(v).replace(',', '.')));

function ChampValeur({ critere, valeur, changer, label }) {
  if (critere.typeSaisie === 'temps') return <ChampTemps valeur={valeur} changer={changer} label={label} />;
  return <input type="number" step="any" inputMode="decimal" aria-label={label} value={valeur ?? ''} onChange={(e) => changer(nombre(e.target.value))} />;
}

function Paliers({ critere, paliers, changer }) {
  const liste = paliers || [];
  const maj = (i, champ, v) => changer(liste.map((p, j) => (j === i ? { ...p, [champ]: v } : p)));
  return (
    <div>
      <div className="defile-x">
        <table className="tableau">
          <thead><tr><th>De</th><th>À</th><th>Points</th><th /></tr></thead>
          <tbody>
            {liste.map((p, i) => (
              <tr key={i}>
                <td><ChampValeur critere={critere} valeur={p.de} changer={(v) => maj(i, 'de', v)} label={`Palier ${i + 1}, de`} /></td>
                <td><ChampValeur critere={critere} valeur={p.a} changer={(v) => maj(i, 'a', v)} label={`Palier ${i + 1}, à`} /></td>
                <td><input type="number" step="any" aria-label={`Palier ${i + 1}, points`} value={p.points ?? ''} onChange={(e) => maj(i, 'points', nombre(e.target.value))} style={{ maxWidth: 100 }} /></td>
                <td><button type="button" className="btn discret danger" aria-label="Supprimer le palier" onClick={() => changer(liste.filter((_, j) => j !== i))}><Icone nom="fermer" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => changer([...liste, { de: liste.at(-1)?.a ?? 0, a: '', points: 0 }])}><Icone nom="ajouter" /> Ligne</button>
    </div>
  );
}

function Lineaire({ critere, b, sexe = '', changer }) {
  const suffixe = sexe ? ` (${sexe})` : '';
  return (
    <div className="grille">
      <label className="champ"><span>Valeur pour 0 point{suffixe}</span><ChampValeur critere={critere} valeur={b[`min${sexe}`]} changer={(v) => changer(`min${sexe}`, v)} label={`Valeur pour 0 point${suffixe}`} /></label>
      <label className="champ"><span>Valeur pour le maximum{suffixe}</span><ChampValeur critere={critere} valeur={b[`max${sexe}`]} changer={(v) => changer(`max${sexe}`, v)} label={`Valeur pour le maximum${suffixe}`} /></label>
    </div>
  );
}

/** Éditeur du champ bareme selon typeSaisie, avec la zone « Tester le barème ». */
/** Option « barème sur l'écart » : les points dépendent de l'écart avec la valeur d'un autre critère. */
function OptionEcart({ b, autresCriteres, maj }) {
  const liste = b.ecartAvec || [];
  const actif = liste.length > 0;
  const basculer = (id, oui) => maj({ ecartAvec: oui ? [...liste, id] : liste.filter((x) => x !== id) });
  return (
    <div className="carte" style={{ marginBottom: 10 }}>
      <label className="case"><input type="checkbox" checked={actif} disabled={!autresCriteres.length && !actif}
        onChange={(e) => maj({ ecartAvec: e.target.checked ? autresCriteres.slice(0, 1).map((x) => x.id) : undefined })} />
        Noter l’écart avec un autre critère (ex. vitesse projetée / vitesse réalisée)</label>
      {actif && (
        <>
          <p className="muet petit">Les paliers ci-dessous s’appliquent à l’écart (en valeur absolue) entre la valeur saisie et la valeur réalisée. Si plusieurs critères sont cochés, le premier rempli sert de référence.</p>
          {autresCriteres.map((x) => (
            <label key={x.id} className="case petit"><input type="checkbox" checked={liste.includes(x.id)} onChange={(e) => basculer(x.id, e.target.checked)} />{x.libelle}</label>
          ))}
        </>
      )}
      {!autresCriteres.length && !actif && <p className="muet petit">Ajoutez d’abord un critère numérique (la valeur réalisée) dans cette activité.</p>}
    </div>
  );
}

export default function EditeurBareme({ critere, changer, lectureSeule, autresCriteres = [] }) {
  const b = critere.bareme || {};
  const maj = (modifs) => changer({ ...b, ...modifs });
  const numerique = TYPES_NUMERIQUES.includes(critere.typeSaisie);
  const [jeu, setJeu] = useState('paliers');
  const [test, setTest] = useState({ valeur: '', sexe: 'M' });

  let resultatTest = null;
  if (test.valeur !== '' && test.valeur !== null) {
    let v = test.valeur;
    if (critere.typeSaisie === 'temps') v = lireTemps(test.valeur);
    else if (numerique) v = nombre(test.valeur);
    resultatTest = pointsDepuisValeur(critere, v, test.sexe, !!b.distinctsFM);
  }

  return (
    <fieldset disabled={lectureSeule} style={{ border: 0, padding: 0, margin: 0 }}>
      <h3>Barème</h3>
      {critere.typeSaisie === 'texte' && <p className="muet">Observation qualitative : pas de points, elle n’entre pas dans la note.</p>}
      {critere.typeSaisie === 'case' && (
        <label className="champ"><span>Points si la case est cochée</span><input type="number" step="any" value={b.points ?? ''} onChange={(e) => maj({ points: nombre(e.target.value) })} /></label>
      )}
      {critere.typeSaisie === 'echelle' && (
        <div>
          {b.maitrises?.map((d, i) => (
            <label className="champ" key={i}><span>{NOMS_MAITRISE[i]} : ce qu’on observe</span><textarea rows={2} value={d} onChange={(e) => maj({ maitrises: b.maitrises.map((x, j) => (j === i ? e.target.value : x)) })} /></label>
          ))}
          {b.maitrises && <p className="muet petit">Points possibles dans chaque niveau :</p>}
          {(b.niveaux || NIVEAUX_ECHELLE_DEFAUT).map((n, i, tous) => (
            <div className="ligne" key={i} style={{ marginBottom: 6 }}>
              <input aria-label={`Niveau ${i + 1}`} value={n.libelle} onChange={(e) => maj({ niveaux: tous.map((x, j) => (j === i ? { ...x, libelle: e.target.value } : x)) })} style={{ flex: 2, minWidth: 140 }} />
              <input aria-label={`Points du niveau ${i + 1}`} type="number" step="any" value={n.points} onChange={(e) => maj({ niveaux: tous.map((x, j) => (j === i ? { ...x, points: nombre(e.target.value) } : x)) })} style={{ flex: 1, maxWidth: 110 }} />
              <button type="button" className="btn discret danger" aria-label="Supprimer le niveau" onClick={() => maj({ niveaux: tous.filter((_, j) => j !== i) })}><Icone nom="fermer" /></button>
            </div>
          ))}
          <button type="button" className="btn" onClick={() => { const t = b.niveaux || NIVEAUX_ECHELLE_DEFAUT; maj({ niveaux: [...t, { libelle: `Niveau ${t.length + 1}`, points: (t.at(-1)?.points ?? 0) + 1, ...(t.at(-1)?.maitrise ? { maitrise: t.at(-1).maitrise } : {}) }] }); }}><Icone nom="ajouter" /> Niveau</button>
        </div>
      )}
      {numerique && (
        <div>
          <OptionEcart b={b} autresCriteres={autresCriteres} maj={maj} />
          <div className="ligne">
            <label className="case"><input type="radio" style={{ width: 24, height: 24 }} checked={!['lineaire', 'parAction'].includes(b.mode)} onChange={() => maj({ mode: 'paliers', paliers: b.paliers || [{ de: 0, a: '', points: 0 }] })} />Paliers</label>
            <label className="case"><input type="radio" style={{ width: 24, height: 24 }} checked={b.mode === 'parAction'} onChange={() => maj({ mode: 'parAction', points: b.points ?? 1 })} />Points par action</label>
            <label className="case"><input type="radio" style={{ width: 24, height: 24 }} checked={b.mode === 'lineaire'} onChange={() => maj({ mode: 'lineaire', pointsMax: b.pointsMax ?? 4 })} />Linéaire</label>
            <label className="case"><input type="checkbox" checked={!!b.distinctsFM} onChange={(e) => maj({ distinctsFM: e.target.checked })} />Barèmes distincts filles / garçons</label>
          </div>
          {b.mode === 'parAction' ? (
            <div>
              <label className="champ" style={{ maxWidth: 260 }}><span>Points pour chaque action (négatif possible)</span><input type="number" step="any" value={b.points ?? ''} onChange={(e) => maj({ points: nombre(e.target.value) })} /></label>
              <p className="muet petit">Ex. handball : tir cadré 1, but 2, tir non cadré −1. Sur la compétence, choisissez ensuite le calcul : « Ratio d’efficacité » (points obtenus ÷ points possibles sur les actions tentées) ou « Additionner » (total plafonné).</p>
            </div>
          ) : b.mode === 'lineaire' ? (
            <div>
              <label className="champ"><span>Points maximum</span><input type="number" step="any" value={b.pointsMax ?? ''} onChange={(e) => maj({ pointsMax: nombre(e.target.value) })} /></label>
              {b.distinctsFM ? (
                <>
                  <h4>Filles</h4><Lineaire critere={critere} b={b} sexe="F" changer={(k, v) => maj({ [k]: v })} />
                  <h4>Garçons</h4><Lineaire critere={critere} b={b} sexe="M" changer={(k, v) => maj({ [k]: v })} />
                  <h4>Mixte (si sexe non renseigné)</h4>
                </>
              ) : null}
              <Lineaire critere={critere} b={b} changer={(k, v) => maj({ [k]: v })} />
              <p className="muet petit">Entre les deux valeurs, les points sont proportionnels. {critere.sens === 'plus_bas' ? 'Plus bas = mieux : la valeur pour 0 point est la plus grande.' : ''}</p>
            </div>
          ) : (
            <div>
              {b.distinctsFM && (
                <div className="onglets" role="tablist">
                  {[['paliers', 'Mixte'], ['paliersF', 'Filles'], ['paliersM', 'Garçons']].map(([k, l]) => <button type="button" key={k} className={jeu === k ? 'actif' : ''} onClick={() => setJeu(k)}>{l}</button>)}
                </div>
              )}
              <Paliers critere={critere} paliers={b[b.distinctsFM ? jeu : 'paliers']} changer={(p) => maj({ [b.distinctsFM ? jeu : 'paliers']: p })} />
              <label className="champ" style={{ marginTop: 10, maxWidth: 260 }}><span>Noté sur (facultatif)</span><input type="number" step="any" min="0" value={b.pointsSur ?? ''} onChange={(e) => maj({ pointsSur: e.target.value === '' ? undefined : nombre(e.target.value) })} /></label>
              <p className="muet petit">Vide : le meilleur palier vaut le maximum. À remplir quand ce barème ne peut pas atteindre le maximum du critère (par exemple un contrat plus court, plafonné à 5 points sur 8).</p>
            </div>
          )}
          {b.distinctsFM && <p className="muet petit">Les barèmes filles / garçons ne s’appliquent que dans les évaluations où l’option « barèmes différenciés » est activée.</p>}
        </div>
      )}
      {critere.typeSaisie !== 'texte' && (
        <div className="carte" style={{ background: 'var(--bleu-clair)', marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>Tester le barème</h3>
          <div className="ligne">
            {critere.typeSaisie === 'case' && (
              <select aria-label="Valeur à tester" value={String(test.valeur)} onChange={(e) => setTest({ ...test, valeur: e.target.value === '' ? '' : e.target.value === 'true' })}>
                <option value="">Choisir…</option><option value="true">Cochée</option><option value="false">Non cochée</option>
              </select>
            )}
            {critere.typeSaisie === 'echelle' && (
              <select aria-label="Valeur à tester" value={test.valeur} onChange={(e) => setTest({ ...test, valeur: e.target.value })}>
                <option value="">Choisir…</option>{(b.niveaux || []).map((n, i) => <option key={i} value={i}>{n.libelle}</option>)}
              </select>
            )}
            {numerique && <input aria-label="Valeur à tester" placeholder={b.ecartAvec?.length ? 'Écart' : critere.typeSaisie === 'temps' ? 'm:ss,cc' : 'Valeur'} value={test.valeur} onChange={(e) => setTest({ ...test, valeur: e.target.value })} style={{ maxWidth: 180 }} />}
            {numerique && b.distinctsFM && (
              <select aria-label="Sexe" value={test.sexe} onChange={(e) => setTest({ ...test, sexe: e.target.value })} style={{ maxWidth: 140 }}>
                <option value="F">Fille</option><option value="M">Garçon</option><option value="non_renseigne">Non renseigné</option>
              </select>
            )}
            <strong style={{ fontSize: '1.2rem' }}>{resultatTest === null ? '—' : `${String(resultatTest).replace('.', ',')} / ${pointsMaxCritere(critere)} pts`}</strong>
          </div>
        </div>
      )}
    </fieldset>
  );
}
