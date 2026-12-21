import { useState } from 'react';
import { ChartColumn, Timer } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useEnregistrement, useListe, useUtilisateur, useAction, useToast } from '../../outils/useDonnees.js';
import { modifier, supprimer } from '../../../lib/accesDonnees.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { changerStatut, dupliquerEvaluation, actualiserCopie, TRANSITIONS } from '../../../lib/serviceReferentiel.js';
import { recalculerEvaluation } from '../../../lib/serviceResultats.js';
import { repartitionPoids } from '../../../lib/bareme.js';
import { tauxCompletion } from '../../../lib/resultats.js';
import { LIBELLES_STATUT, COULEUR_STATUT, LIBELLES_TYPE, dateCourte } from '../../outils/format.js';
import Toast from '../../composants/Toast.jsx';

const LIBELLE_TRANSITION = { en_cours: 'Démarrer (en cours)', cloturee: 'Clôturer', brouillon: 'Repasser en brouillon' };

export default function FicheEvaluation() {
  const { id } = useParams();
  const navigate = useNavigate();
  const u = useUtilisateur();
  const { donnee: ev, chargement } = useEnregistrement('Evaluation', id);
  const { donnee: classe } = useEnregistrement('Classe', ev?.classeId);
  const { donnees: classes } = useListe('Classe', { archivee: false });
  const { donnees: eleves } = useListe('Eleve', { classeId: ev?.classeId || '-', actif: true });
  const { donnees: observations } = useListe('Observation', { evaluationId: id }, u.role !== 'consultation');
  const [cibleDuplication, setCible] = useState('');
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();
  if (chargement) return null;
  if (!ev) return <div className="vide">Évaluation introuvable.</div>;
  const ecriture = classe && peutEcrireClasse(u, classe);
  const brouillon = ev.statut === 'brouillon';
  const comp = tauxCompletion(eleves, observations);
  const maj = (champs) => executer(async () => { await modifier('Evaluation', ev.id, champs); if (!brouillon) await recalculerEvaluation(ev.id); afficher('Enregistré'); });
  const competences = ev.copieCriteres?.competences || [];
  const pc = repartitionPoids(competences);

  const passer = (statut) => executer(async () => {
    if (statut === 'en_cours' && ev.statut === 'cloturee' && !window.confirm('Rouvrir l’évaluation ? La réouverture est inscrite au Journal.')) return;
    await changerStatut(ev.id, statut);
    if (statut === 'cloturee') await recalculerEvaluation(ev.id);
    afficher(LIBELLES_STATUT[statut]);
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
        {ev.statut === 'en_cours' && ecriture && <Link className="btn vert geant" to={`/observations/${ev.id}`}><Timer size={22} aria-hidden />Observer</Link>}
        <Link className="btn geant" to={`/bilans/${ev.id}`}><ChartColumn size={22} aria-hidden />Bilan</Link>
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
            <button key={s} type="button" className={`btn ${s === 'cloturee' ? 'orange' : s === 'en_cours' ? 'principal-btn' : ''}`} onClick={() => passer(s)}>{LIBELLE_TRANSITION[s]}</button>
          ))}
        </div>
      )}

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

      <div className="ligne entre"><h2>Critères (copie figée)</h2>
        {brouillon && ecriture && <button type="button" className="btn" onClick={() => executer(async () => { await actualiserCopie(ev.id); afficher('Référentiel actualisé'); })}>Reprendre le référentiel actuel</button>}
      </div>
      <p className="muet petit">Copie du référentiel faite le {dateCourte(ev.copieCriteres?.figeLe)}. Modifier l’activité ne change pas cette évaluation.</p>
      {competences.map((c, i) => (
        <div className="carte" key={c.id}>
          <div className="ligne entre"><strong>{c.nom}</strong><span className="badge">{pc[i]} %</span></div>
          <ul className="petit" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {c.criteres.map((k) => <li key={k.id}>{k.libelle} <span className="muet">({LIBELLES_TYPE[k.typeSaisie]}{k.nbEssais > 1 ? `, ${k.nbEssais} essais` : ''}, poids {k.poids})</span></li>)}
          </ul>
        </div>
      ))}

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
      {ecriture && brouillon && observations.length === 0 && (
        <button type="button" className="btn danger" style={{ marginTop: 16 }} onClick={() => window.confirm('Supprimer cette évaluation ?') && executer(async () => { await supprimer('Evaluation', ev.id); navigate('/evaluations'); })}>Supprimer l’évaluation</button>
      )}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
