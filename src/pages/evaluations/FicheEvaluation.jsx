import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useEnregistrement, useListe, useUtilisateur, useAction, useToast } from '../../outils/useDonnees.js';
import { modifier } from '../../../lib/accesDonnees.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { changerStatut, dupliquerEvaluation, actualiserCopie, supprimerEvaluation, TRANSITIONS } from '../../../lib/serviceReferentiel.js';
import { fermerSeance } from '../../../lib/synchroDirect.js';
import { recalculerEvaluation } from '../../../lib/serviceResultats.js';
import { estEfficience } from '../../../lib/bareme.js';
import { tauxCompletion } from '../../../lib/resultats.js';
import { LIBELLES_STATUT, COULEUR_STATUT, dateCourte } from '../../outils/format.js';
import Toast from '../../composants/Toast.jsx';
import BaremeDetaille from '../../composants/BaremeDetaille.jsx';
import { OUTILS } from '../outils/Outils.jsx';
import { ReglagesEpreuve } from '../../composants/Efficience.jsx';
import { BalisesEpreuve } from '../../composants/CourseEvaluation.jsx';
import BaremeEvaluation from './BaremeEvaluation.jsx';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

const LIBELLE_TRANSITION = { en_cours: '▶ Démarrer (en cours)', cloturee: '■ Clôturer', brouillon: 'Repasser en brouillon' };

export default function FicheEvaluation() {
  const { id } = useParams();
  const navigate = useNavigate();
  const u = useUtilisateur();
  const { donnee: ev, chargement } = useEnregistrement('Evaluation', id);
  const { donnee: classe } = useEnregistrement('Classe', ev?.classeId);
  const { donnee: activiteSource, chargement: chargementActivite } = useEnregistrement('Activite', ev?.activiteId);
  const { donnees: classes } = useListe('Classe', { archivee: false });
  const { donnees: eleves } = useListe('Eleve', { classeId: ev?.classeId || '-', actif: true });
  const { donnees: observations } = useListe('Observation', { evaluationId: id }, u.role !== 'consultation');
  const { donnees: groupes } = useListe('Groupe', { classeId: ev?.classeId || '-' });
  const [cibleDuplication, setCible] = useState('');
  const [suppression, setSuppression] = useState(false);
  const [editionBareme, setEditionBareme] = useState(false);
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();
  if (chargement) return null;
  if (!ev) return <div className="vide">Évaluation introuvable.</div>;
  const ecriture = classe && peutEcrireClasse(u, classe);
  const outil = OUTILS.find((o) => o.id === ev.copieCriteres?.activite?.outil);
  // Course au score : les balises, les fiches et la course sont dans l'évaluation (section ci-dessous et Observer).
  const courseIntegree = (ev.copieCriteres?.competences || []).some(estEfficience);
  const brouillon = ev.statut === 'brouillon';
  const comp = tauxCompletion(eleves, observations);
  const maj = (champs) => executer(async () => { await modifier('Evaluation', ev.id, champs); if (!brouillon) await recalculerEvaluation(ev.id); afficher('Enregistré'); });

  const passer = (statut) => executer(async () => {
    if (statut === 'en_cours' && ev.statut === 'cloturee' && !window.confirm('Rouvrir l’évaluation ? La réouverture est inscrite au Journal.')) return;
    if (statut === 'cloturee' && !window.confirm('Clôturer l’évaluation ? Les notes finales seront calculées avec toutes les observations (tous les matchs joués).')) return;
    await changerStatut(ev.id, statut);
    if (statut === 'cloturee') await recalculerEvaluation(ev.id);
    afficher(statut === 'cloturee' ? 'Clôturée : notes finales calculées' : LIBELLES_STATUT[statut]);
  });

  return (
    <div>
      <p className="petit"><Link to="/evaluations">‹ Mes évaluations</Link></p>
      <div className="ligne entre">
        <h1 style={{ margin: 0 }}>{ev.nom}</h1>
        <span className={`badge ${COULEUR_STATUT[ev.statut]}`} style={{ fontSize: '1rem' }}>{LIBELLES_STATUT[ev.statut]}</span>
      </div>
      <p className="muet">{classe?.nom} · {ev.copieCriteres?.activite?.nom} · {dateCourte(ev.dateDebut)} → {dateCourte(ev.dateFin)}</p>
      {erreur && <div className="message erreur">{erreur}</div>}

      <div className="grille">
        {ev.statut === 'en_cours' && ecriture && <Link className="btn vert geant" to={`/observations/${ev.id}`}><Icone nom="chrono" /> Observer</Link>}
        {outil && !courseIntegree && ev.statut !== 'cloturee' && ecriture && <Link className="btn geant" to={`/outils/${outil.id}?evaluation=${ev.id}`} data-outil-evaluation><Icone nom={outil.ico} /> {outil.nom}</Link>}
        <Link className="btn geant" to={`/bilans/${ev.id}`}><Icone nom="bilans" /> Bilan</Link>
      </div>
      {u.role !== 'consultation' && (
        <div className="carte" style={{ marginTop: 12 }}>
          <div className="barre-progres"><div style={{ width: `${comp.taux}%` }} /></div>
          <span className="petit muet">{comp.observes}/{comp.effectif} élèves observés</span>
        </div>
      )}

      {ecriture && (
        <div className="ligne" style={{ margin: '12px 0' }}>
          {(TRANSITIONS[ev.statut] || []).map((s) => (
            <button key={s} type="button" className={`btn ${s === 'cloturee' ? 'orange' : s === 'en_cours' ? 'principal-btn' : ''}`} onClick={() => passer(s)}>{avecIcone(LIBELLE_TRANSITION[s])}</button>
          ))}
        </div>
      )}

      <ReglagesEpreuve evaluation={ev} groupes={groupes} ecriture={ecriture && u.role !== 'consultation'} afficher={afficher} />
      <BalisesEpreuve evaluation={ev} eleves={eleves} ecriture={ecriture && u.role !== 'consultation'} />

      <h2>Paramètres</h2>
      <fieldset className="carte" disabled={!ecriture} style={{ margin: 0 }}>
        <div className="grille">
          <label className="champ"><span>Nom</span><input defaultValue={ev.nom} key={`n${ev.nom}`} onBlur={(e) => e.target.value.trim() && e.target.value !== ev.nom && maj({ nom: e.target.value.trim() })} /></label>
          <label className="champ"><span>Début</span><input type="date" value={ev.dateDebut} onChange={(e) => maj({ dateDebut: e.target.value })} /></label>
          <label className="champ"><span>Fin</span><input type="date" value={ev.dateFin} onChange={(e) => maj({ dateFin: e.target.value })} /></label>
        </div>
        <fieldset disabled={!brouillon} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="grille">
            <label className="champ"><span>Mode</span>
              <select value={ev.mode} onChange={(e) => maj({ mode: e.target.value })}><option value="individuel">Individuel</option><option value="collectif">Collectif (par groupes)</option></select>
            </label>
            <label className="champ"><span>Note maximale</span><input type="number" min="1" defaultValue={ev.noteMax} key={`m${ev.noteMax}`} onBlur={(e) => Number(e.target.value) > 0 && maj({ noteMax: Number(e.target.value) })} /></label>
            <label className="champ"><span>Arrondi</span>
              <select value={ev.pasArrondi} onChange={(e) => maj({ pasArrondi: Number(e.target.value) })}>
                <option value={0.01}>Au centième</option><option value={0.1}>Au dixième</option><option value={0.25}>Au quart de point</option><option value={0.5}>Au demi-point</option><option value={1}>Au point</option>
              </select>
            </label>
          </div>
          <label className="case"><input type="checkbox" checked={!!ev.baremesSexues} onChange={(e) => maj({ baremesSexues: e.target.checked })} />Barèmes différenciés filles / garçons</label>
        </fieldset>
        {!brouillon && <p className="muet petit">Mode, note maximale, arrondi et barèmes sont figés depuis le démarrage de l’évaluation.</p>}
      </fieldset>

      <div className="ligne entre" style={{ flexWrap: 'wrap', gap: 8 }}><h2><Icone nom="bareme" /> Barème</h2>
        {brouillon && ecriture && !editionBareme && (
          <span className="ligne" style={{ gap: 8 }}>
            <button type="button" className="btn avec-icone" onClick={() => setEditionBareme(true)} data-modifier-bareme><Icone nom="modifier" /> Modifier le barème</button>
            {activiteSource && <button type="button" className="btn" data-reprendre-bareme onClick={() => (!ev.copieCriteres?.modifiee || window.confirm('Reprendre le barème de l’activité ? Les modifications faites pour cette évaluation seront remplacées.')) && executer(async () => { await actualiserCopie(ev.id); afficher('Barème de l’activité repris'); })}>Reprendre le barème de l’activité</button>}
          </span>
        )}
      </div>
      {brouillon && ecriture && !editionBareme && <p className="petit muet">En brouillon, gardez le barème de l’activité, reprenez sa version actuelle si vous l’avez modifiée depuis, ou adaptez le barème pour cette seule évaluation.</p>}
      {!activiteSource && !chargementActivite && ev.activiteId && <p className="petit muet" data-activite-supprimee>L’activité d’origine a été supprimée : cette évaluation garde son barème.</p>}
      {ev.copieCriteres?.modifiee && !editionBareme && <p><span className="badge orange" data-bareme-modifie>Barème adapté pour cette évaluation</span></p>}
      {editionBareme ? <BaremeEvaluation evaluation={ev} fermer={() => setEditionBareme(false)} executer={executer} afficher={afficher} /> : <BaremeDetaille evaluation={ev} />}

      {u.role === 'enseignant' && (
        <>
          <h2>Dupliquer pour une autre classe</h2>
          <div className="carte ligne">
            <select aria-label="Classe cible" value={cibleDuplication} onChange={(e) => setCible(e.target.value)} style={{ flex: 1, minWidth: 180 }}>
              <option value="">Choisir une classe…</option>
              {classes.filter((c) => peutEcrireClasse(u, c)).map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
            </select>
            <button type="button" className="btn" disabled={!cibleDuplication} onClick={() => executer(async () => { const n = await dupliquerEvaluation(ev.id, cibleDuplication); navigate(`/evaluations/${n.id}`); })}>Dupliquer</button>
          </div>
        </>
      )}
      {ecriture && u.role !== 'consultation' && (
        <button type="button" className="btn danger" style={{ marginTop: 16 }} onClick={() => setSuppression(true)} data-supprimer-evaluation><Icone nom="supprimer" /> Supprimer l’évaluation</button>
      )}
      {suppression && (
        <FenetreSuppression ev={ev} classe={classe} observations={observations.length} fermer={() => setSuppression(false)}
          confirmer={() => executer(async () => {
            try { await fermerSeance(ev.id); } catch { /* séance wifi déjà fermée ou serveur injoignable */ }
            await supprimerEvaluation(ev.id);
            setSuppression(false);
            navigate('/evaluations');
          })} />
      )}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}

/** Confirmation de suppression, au milieu de l'écran. Si des observations existent, une case à cocher est exigée. */
function FenetreSuppression({ ev, classe, observations, fermer, confirmer }) {
  const [compris, setCompris] = useState(false);
  const avecDonnees = observations > 0;
  return (
    <div className="fenetre-maj" role="dialog" aria-modal="true" aria-labelledby="titre-suppr" onClick={fermer}>
      <div className="carte-maj" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'left' }}>
        <div className="icone-maj" aria-hidden="true" style={{ background: 'linear-gradient(135deg,#b3261e,#e05a4f)' }}><Icone nom="supprimer" /></div>
        <h2 id="titre-suppr" style={{ textAlign: 'center', color: '#9b1c14' }}>Supprimer « {ev.nom} » ?</h2>
        <p style={{ textAlign: 'center' }}>{classe?.nom}{classe ? ' · ' : ''}{LIBELLES_STATUT[ev.statut]}</p>
        {avecDonnees ? (
          <>
            <div className="message alerte"><Icone nom="alerte" /> {observations} observation{observations > 1 ? 's' : ''} et toutes les notes de cette évaluation seront définitivement effacées de cet appareil.</div>
            <p className="petit">Pour garder une trace, exportez d’abord le bilan (Bilans → PDF ou Excel).</p>
            <label className="case"><input type="checkbox" checked={compris} onChange={(e) => setCompris(e.target.checked)} /> Je comprends que ces données ne pourront pas être récupérées.</label>
          </>
        ) : <p>Aucune observation n’a été saisie. L’évaluation sera retirée de vos listes.</p>}
        <button type="button" className="btn danger plein" disabled={avecDonnees && !compris} onClick={confirmer}>Supprimer définitivement</button>
        <button type="button" className="btn plein" onClick={fermer} autoFocus>Annuler</button>
      </div>
    </div>
  );
}
