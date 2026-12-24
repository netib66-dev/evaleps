import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useEnregistrement, useListe, useUtilisateur, useAction, useToast } from '../../outils/useDonnees.js';
import { peutEcrireClasse, peutExporter } from '../../../lib/droits.js';
import { recalculerEvaluation, verrouillerNotes, ajusterNote } from '../../../lib/serviceResultats.js';
import { resume, histogramme, tauxReussiteParCompetence, comparerPar } from '../../../lib/statistiques.js';
import { efficienceClasse, nomNiveau, pointsCompetences } from '../../../lib/bareme.js';
import { observationsValides } from '../../../lib/modeEleve.js';
import { BadgeRecord, ReferencesEfficience, texteRatio } from '../../composants/Efficience.jsx';
import { exporterCsv, niveauGlobal, exporterExcel, pdfIndividuels, pdfSynthese } from '../../../lib/exports.js';
import { classeNiveau, minSec, note as fNote, LIBELLES_STATUT, COULEUR_STATUT } from '../../outils/format.js';
import { Histogramme } from '../../composants/Graphiques.jsx';
import Onglets from '../../composants/Onglets.jsx';
import Toast from '../../composants/Toast.jsx';
import Icone from '../../composants/Icone.jsx';

function Ajustement({ resultat, noteMax, executer, afficher, fermer }) {
  const [n, setN] = useState(resultat?.note ?? '');
  const [motif, setMotif] = useState('');
  return (
    <form className="carte" style={{ background: 'var(--orange-clair)' }} onSubmit={(e) => { e.preventDefault(); executer(async () => { await ajusterNote(resultat.id, n, motif); afficher('Note ajustée'); fermer(); }); }}>
      <div className="grille">
        <label className="champ"><span>Note ajustée (/{noteMax}, vide = non évaluable)</span><input inputMode="decimal" value={n} onChange={(e) => setN(e.target.value)} /></label>
        <label className="champ"><span>Motif (obligatoire)</span><input required value={motif} onChange={(e) => setMotif(e.target.value)} /></label>
      </div>
      <p className="petit muet">La note ajustée est verrouillée et l’ajustement est inscrit au Journal.</p>
      <div className="ligne"><button className="btn orange" type="submit">Ajuster</button><button type="button" className="btn discret" onClick={fermer}>Annuler</button></div>
    </form>
  );
}

function Statistiques({ ev, eleves, resultats, groupes }) {
  const notes = resultats.filter((r) => r.note !== null && r.note !== undefined).map((r) => r.note);
  const s = resume(notes);
  const histo = histogramme(notes, ev.noteMax, 5);
  const taux = tauxReussiteParCompetence(resultats, ev.copieCriteres?.competences || []);
  const usages = [...new Set(groupes.map((g) => g.usage))];
  const [usage, setUsage] = useState(usages[0] || '');
  const parGroupe = comparerPar(resultats, (id) => groupes.find((g) => g.usage === usage && (g.eleveIds || []).includes(id))?.nom || null);
  const sexe = eleves.find((e) => e.sexe === 'F') && eleves.find((e) => e.sexe === 'M');
  const parSexe = sexe ? comparerPar(resultats, (id) => ({ F: 'Filles', M: 'Garçons' })[eleves.find((e) => e.id === id)?.sexe] || null) : [];
  const tableau = (lignes, titre) => (
    <div className="defile-x"><table className="tableau">
      <thead><tr><th>{titre}</th><th>Effectif</th><th>Moyenne</th><th>Médiane</th><th>Min</th><th>Max</th></tr></thead>
      <tbody>{lignes.map((l) => <tr key={l.cle}><td>{l.cle}</td><td>{l.effectif}</td>{[l.moyenne, l.mediane, l.min, l.max].map((v, i) => <td key={i}>{v === null ? '—' : String(v).replace('.', ',')}</td>)}</tr>)}</tbody>
    </table></div>
  );
  return (
    <div>
      <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
        {[['Moyenne', s.moyenne], ['Médiane', s.mediane], ['Écart-type', s.ecartType], ['Minimum', s.min], ['Maximum', s.max], ['Élèves notés', `${s.effectif}/${eleves.length}`]].map(([l, v]) => (
          <div key={l} className="carte stat"><div className="valeur">{v === null ? '—' : String(v).replace('.', ',')}</div><div className="muet petit">{l}</div></div>
        ))}
      </div>
      <h3>Répartition des notes</h3>
      <div className="carte">
        <Histogramme titre="Répartition des notes" donnees={histo.map((t) => ({ libelle: `${t.de}–${t.a}`, valeur: t.effectif }))} />
        <details><summary className="petit">Voir en tableau</summary>
          <table className="tableau"><thead><tr><th>Tranche</th><th>Effectif</th></tr></thead><tbody>{histo.map((t) => <tr key={t.de}><td>{t.de} – {t.a}</td><td>{t.effectif}</td></tr>)}</tbody></table>
        </details>
      </div>
      <h3>Réussite par compétence</h3>
      <p className="muet petit">Part des élèves au niveau « {nomNiveau(ev, 'Atteint')} » ou « {nomNiveau(ev, 'Dépassé')} ».</p>
      {taux.map((t) => (
        <div key={t.competenceId} className="carte">
          <div className="ligne entre"><strong>{t.nom}</strong><strong>{t.taux === null ? '—' : `${t.taux} %`}</strong></div>
          <div className="barre-progres" style={{ margin: '6px 0' }}><div style={{ width: `${t.taux || 0}%` }} /></div>
          <div className="ligne petit" style={{ gap: 6 }}>{Object.entries(t.repartition).map(([n, c]) => <span key={n} className={`badge ${classeNiveau(n)}`} style={{ color: 'var(--texte)' }}>{nomNiveau(ev, n)} : {c}</span>)}</div>
        </div>
      ))}
      {usages.length > 0 && (
        <>
          <h3>Comparaison entre groupes</h3>
          {usages.length > 1 && <select aria-label="Usage des groupes" value={usage} onChange={(e) => setUsage(e.target.value)} style={{ marginBottom: 8 }}>{usages.map((x) => <option key={x}>{x}</option>)}</select>}
          {tableau(parGroupe, 'Groupe')}
        </>
      )}
      {parSexe.length > 0 && <><h3>Filles et garçons</h3>{tableau(parSexe, 'Sexe')}</>}
    </div>
  );
}

export default function BilanEvaluation() {
  const { id } = useParams();
  const u = useUtilisateur();
  const { donnee: ev, chargement } = useEnregistrement('Evaluation', id);
  const { donnee: classe } = useEnregistrement('Classe', ev?.classeId);
  const classeId = ev?.classeId || '-';
  const { donnees: elevesTous } = useListe('Eleve', { classeId });
  const { donnees: resultats } = useListe('Resultat', { evaluationId: id });
  const { donnees: groupes } = useListe('Groupe', { classeId });
  const lecteur = u.role === 'consultation';
  const { donnees: observations } = useListe('Observation', { evaluationId: id }, !lecteur);
  const [onglet, setOnglet] = useState('tableau');
  const [tri, setTri] = useState({ col: 'nom', sens: 1 });
  const [ajuste, setAjuste] = useState(null);
  const { erreur, executer, enCours } = useAction();
  const { toast, afficher, fermer } = useToast();

  const eleves = useMemo(() => elevesTous.filter((e) => e.actif !== false || resultats.some((r) => r.eleveId === e.id)), [elevesTous, resultats]);
  const competences = ev?.copieCriteres?.competences || [];
  const efficience = useMemo(() => (ev && observations.length ? efficienceClasse(ev, eleves, observationsValides(observations), groupes) : null), [ev, eleves, observations, groupes]);
  const lignes = useMemo(() => {
    const l = eleves.map((e) => ({ e, r: resultats.find((x) => x.eleveId === e.id) }));
    const val = ({ e, r }) => {
      if (tri.col === 'nom') return `${e.nom} ${e.prenom}`;
      if (tri.col === 'note') return r?.note ?? -1;
      if (['balises', 'temps', 'ratio'].includes(tri.col)) return efficience?.parEleve[e.id]?.[tri.col] ?? -1;
      return r?.scoresCompetences?.[tri.col]?.pourcentage ?? -1;
    };
    return l.sort((a, b) => { const x = val(a); const y = val(b); return (typeof x === 'string' ? x.localeCompare(y, 'fr') : x - y) * tri.sens; });
  }, [eleves, resultats, tri, efficience]);

  if (chargement) return null;
  if (!ev) return <div className="vide">Évaluation introuvable.</div>;
  const ecriture = classe && peutEcrireClasse(u, classe);
  const exportable = classe && peutExporter(u, classe);
  const verrouillees = resultats.length > 0 && resultats.every((r) => r.verrouille);
  const donneesExport = { evaluation: ev, classe, eleves, resultats, observations, groupes };
  // Course au score : points par compétence au lieu des pourcentages, mesures de course et niveau global.
  const texteScore = (c, r) => { const p = pointsCompetences(ev, r)[c.id]; return p.points === null ? '' : `${String(p.points).replace('.', ',')}/${String(p.max).replace('.', ',')}`; };
  const trier = (col) => setTri({ col, sens: tri.col === col ? -tri.sens : col === 'nom' ? 1 : -1 });
  const fleche = (col) => (tri.col === col ? (tri.sens > 0 ? ' ▲' : ' ▼') : '');

  return (
    <div>
      <p className="petit"><Link to="/bilans">‹ Bilans</Link></p>
      <div className="ligne entre">
        <h1 style={{ margin: 0 }}>{ev.nom}</h1>
        <span className={`badge ${COULEUR_STATUT[ev.statut]}`}>{LIBELLES_STATUT[ev.statut]}</span>
      </div>
      <p className="muet">{classe?.nom} · {ev.copieCriteres?.activite?.nom} · notes sur {ev.noteMax}, arrondi {String(ev.pasArrondi).replace('.', ',')}</p>
      {erreur && <div className="message erreur">{erreur}</div>}
      {ev.statut === 'cloturee'
        ? <div className="message ok" data-statut-notes><Icone nom="valider" /> Notes finales : calculées à la clôture de l’évaluation.</div>
        : <div className="message info" data-statut-notes><Icone nom="attente" /> Notes provisoires : les observations s’actualisent à chaque saisie et à chaque match ; la note finale sera calculée à la clôture (<Icone nom="stop" /> Clôturer sur la fiche de l’évaluation).</div>}

      {ecriture && (
        <div className="ligne" style={{ marginBottom: 10 }}>
          <button type="button" className="btn" disabled={enCours} onClick={() => executer(async () => { await recalculerEvaluation(ev.id); afficher('Notes recalculées'); })}><Icone nom="reprendre" /> Recalculer</button>
          {ev.statut === 'cloturee' && !verrouillees && <button type="button" className="btn orange" onClick={() => window.confirm('Verrouiller toutes les notes ? Elles ne seront plus recalculées.') && executer(async () => { await verrouillerNotes(ev.id, true); afficher('Notes verrouillées'); })}><Icone nom="verrou" /> Verrouiller les notes</button>}
          {verrouillees && <button type="button" className="btn discret" onClick={() => window.confirm('Déverrouiller les notes ? Elles seront recalculées (ajustements manuels perdus).') && executer(async () => { await verrouillerNotes(ev.id, false); await recalculerEvaluation(ev.id); afficher('Notes déverrouillées'); })}><Icone nom="deverrou" /> Déverrouiller</button>}
          {ev.statut !== 'cloturee' && <span className="muet petit">Le verrouillage est proposé à la clôture.</span>}
        </div>
      )}
      {exportable && (
        <div className="ligne" style={{ marginBottom: 10 }}>
          <button type="button" className="btn" onClick={() => executer(() => pdfIndividuels(donneesExport))}><Icone nom="pdf" /> PDF individuels</button>
          <button type="button" className="btn" onClick={() => executer(() => pdfSynthese(donneesExport))}><Icone nom="pdf" /> PDF de synthèse</button>
          <button type="button" className="btn" onClick={() => executer(() => exporterExcel(donneesExport))}><Icone nom="bilans" /> Excel</button>
          {efficience && <button type="button" className="btn" onClick={() => executer(() => exporterCsv(donneesExport))} data-csv><Icone nom="tableur" /> CSV</button>}
        </div>
      )}

      <ReferencesEfficience efficience={efficience} eleves={eleves} groupes={groupes} />
      <Onglets onglets={[{ cle: 'tableau', libelle: 'Bilan' }, { cle: 'stats', libelle: 'Statistiques' }]} actif={onglet} changer={setOnglet} />
      {onglet === 'stats' && <Statistiques ev={ev} eleves={eleves} resultats={resultats} groupes={groupes} />}
      {onglet === 'tableau' && (
        <>
          {ajuste && <Ajustement key={ajuste} resultat={resultats.find((r) => r.id === ajuste)} noteMax={ev.noteMax} executer={executer} afficher={afficher} fermer={() => setAjuste(null)} />}
          <div className="defile-x cache-mobile">
            <table className="tableau">
              <thead><tr>
                <th><button type="button" onClick={() => trier('nom')}>Élève{fleche('nom')}</button></th>
                {efficience && [['balises', 'Balises'], ['temps', 'Temps'], ['ratio', 'Ratio']].map(([k, l]) => <th key={k}><button type="button" onClick={() => trier(k)}>{l}{fleche(k)}</button></th>)}
                {competences.map((c) => <th key={c.id}><button type="button" onClick={() => trier(c.id)}>{c.nom}{fleche(c.id)}</button></th>)}
                <th><button type="button" onClick={() => trier('note')}>{ev.statut === 'cloturee' ? 'Note finale' : 'Note provisoire'}{fleche('note')}</button></th>
                {ecriture && <th />}
              </tr></thead>
              <tbody>
                {lignes.map(({ e, r }) => (
                  <tr key={e.id}>
                    <td><Link to={`/eleves/${e.id}`}>{e.nom} {e.prenom}</Link></td>
                    {efficience && (() => { const m = efficience.parEleve[e.id]; return <><td>{m?.balises ?? '—'}</td><td>{m ? minSec(m.temps) : '—'}</td><td>{texteRatio(m?.ratio)}{efficience.detenteurs.has(e.id) && <> <BadgeRecord /></>}</td></>; })()}
                    {competences.map((c) => { const s = r?.scoresCompetences?.[c.id]; if (efficience) return <td key={c.id} className={classeNiveau(s?.niveau)}><strong>{texteScore(c, r) || '—'}</strong>{s?.niveau && <div className="petit">{nomNiveau(ev, s.niveau)}</div>}</td>; return <td key={c.id} className={classeNiveau(s?.niveau)}>{nomNiveau(ev, s?.niveau) || '—'}{s ? <span className="muet petit"> ({String(s.pourcentage).replace('.', ',')} %)</span> : ''}</td>; })}
                    <td><strong>{r ? fNote(r.note, ev.noteMax) : '—'}</strong>{r?.verrouille && <> <Icone nom="verrou" /></>}{efficience && <div className="petit">{niveauGlobal(ev, r)}</div>}{r?.ajusteManuellement && <div className="petit muet">ajustée : {r.motifAjustement}</div>}{r?.motif && !r.ajusteManuellement && <div className="petit muet">{r.motif}</div>}</td>
                    {ecriture && <td>{r && <button type="button" className="btn discret" onClick={() => { setAjuste(r.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Ajuster</button>}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="seul-mobile">
            <select aria-label="Trier par" value={`${tri.col}:${tri.sens}`} onChange={(x) => { const [col, sens] = x.target.value.split(':'); setTri({ col, sens: Number(sens) }); }} style={{ marginBottom: 8 }}>
              <option value="nom:1">Trier par nom</option><option value="note:-1">Note décroissante</option><option value="note:1">Note croissante</option>
              {competences.map((c) => <option key={c.id} value={`${c.id}:-1`}>{c.nom}</option>)}
            </select>
            {lignes.map(({ e, r }) => (
              <div key={e.id} className="carte">
                <div className="ligne entre"><Link to={`/eleves/${e.id}`}><strong>{e.nom} {e.prenom}</strong></Link><strong>{r ? fNote(r.note, ev.noteMax) : '—'}{r?.verrouille && <> <Icone nom="verrou" /></>}</strong></div>
                {efficience?.parEleve[e.id] && <div className="ligne" style={{ gap: 6, marginTop: 6 }}><span><strong>{texteRatio(efficience.parEleve[e.id].ratio)} bal/min</strong> · {efficience.parEleve[e.id].balises} balises en {minSec(efficience.parEleve[e.id].temps)}</span>{efficience.detenteurs.has(e.id) && <BadgeRecord />}</div>}
                <div className="ligne" style={{ gap: 6, marginTop: 6 }}>
                  {competences.map((c) => { const s = r?.scoresCompetences?.[c.id]; return <span key={c.id} className={`badge ${classeNiveau(s?.niveau)}`} style={{ color: 'var(--texte)' }}>{c.nom} : {efficience ? `${texteScore(c, r) || '—'}${s?.niveau ? ` · ${nomNiveau(ev, s.niveau).slice(0, 2)}` : ''}` : nomNiveau(ev, s?.niveau) || '—'}</span>; })}
                </div>
                {r?.motif && <div className="petit muet">{r.motif}</div>}
                {ecriture && r && <button type="button" className="btn discret" onClick={() => { setAjuste(r.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Ajuster la note</button>}
              </div>
            ))}
          </div>
        </>
      )}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
