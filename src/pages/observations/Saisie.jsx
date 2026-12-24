import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nomObservateur } from '../../../lib/modeEleve.js';
import { Link, useParams } from 'react-router-dom';
import { useEnregistrement, useListe, useUtilisateur, useToast } from '../../outils/useDonnees.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { noteFinale, estGardienTitulaire, criteresDeCopie, valeurRetenue, estCritereEcart, avancementSaisie, efficienceClasse, estEfficience } from '../../../lib/bareme.js';
import { DetailEcart, LigneEfficacite, suffixeEcart, suffixePoints } from '../../composants/Ecart.jsx';
import { MesuresEfficience, ReferencesEfficience, ReglagesEpreuve, BadgeRecord } from '../../composants/Efficience.jsx';
import { BalisesEpreuve, CourseEvaluation } from '../../composants/CourseEvaluation.jsx';
import { fusionnerEnAttente, tauxCompletion } from '../../../lib/resultats.js';
import { saisirObservation, annulerSaisie } from '../../../lib/serviceResultats.js';
import * as file from '../../../lib/fileSynchro.js';
import { aujourdhui, valeurObservation, LIBELLES_APTITUDE, LIBELLES_PRESENCE, note as formaterNote } from '../../outils/format.js';
import ControleSaisie from './ControleSaisie.jsx';
import { observationsValides } from '../../../lib/modeEleve.js';
import { ChronoGroupe } from './Chronos.jsx';
import Onglets from '../../composants/Onglets.jsx';
import Match from './Match.jsx';
import BaremeDetaille from '../../composants/BaremeDetaille.jsx';
import Toast from '../../composants/Toast.jsx';
import Icone from '../../composants/Icone.jsx';

function IndicateurSynchro() {
  const [etat, setEtat] = useState({ enAttente: 0, erreur: null });
  const [horsLigne, setHorsLigne] = useState(file.estHorsLigneForce());
  useEffect(() => file.abonner(setEtat), []);
  const couleur = etat.erreur ? 'rouge' : etat.enAttente ? 'orange' : 'vert';
  const texte = etat.erreur ? `Erreur : ${etat.erreur}` : etat.enAttente ? `${etat.enAttente} en attente` : 'Enregistré';
  return (
    <details style={{ position: 'relative' }}>
      <summary className={`badge ${couleur}`} style={{ listStyle: 'none', cursor: 'pointer', padding: '6px 12px' }} aria-label={`Synchronisation : ${texte}`}>● {texte}</summary>
      <div className="carte" style={{ position: 'absolute', right: 0, top: 40, width: 260, zIndex: 40, color: 'var(--texte)' }}>
        <p className="petit">Chaque saisie est d’abord gardée dans ce navigateur, puis envoyée. Hors réseau, elle part automatiquement au retour de la connexion.</p>
        <label className="case petit"><input type="checkbox" checked={horsLigne} onChange={(e) => { file.forcerHorsLigne(e.target.checked); setHorsLigne(e.target.checked); }} />Simuler le mode hors ligne</label>
        <button type="button" className="btn plein" onClick={() => file.envoyerTout()}>Renvoyer maintenant</button>
      </div>
    </details>
  );
}

export default function Saisie() {
  const { id } = useParams();
  const u = useUtilisateur();
  const { donnee: ev, chargement } = useEnregistrement('Evaluation', id);
  const { donnee: classe } = useEnregistrement('Classe', ev?.classeId);
  const classeId = ev?.classeId || '-';
  const { donnees: elevesBruts } = useListe('Eleve', { classeId, actif: true });
  const { donnees: groupes } = useListe('Groupe', { classeId });
  const { donnees: obsServeur } = useListe('Observation', { evaluationId: id });
  const { donnees: seancesJour } = useListe('Seance', { classeId, date: aujourdhui() });
  const { donnees: presences } = useListe('Presence', { seanceId: seancesJour.map((s) => s.id) }, seancesJour.length > 0);
  const [operations, setOperations] = useState([]);
  const [mode, setMode] = useState(null);
  const [eleveId, setEleveId] = useState(null);
  const [critereId, setCritereId] = useState(null);
  const [essaiCritere, setEssaiCritere] = useState(1);
  const [usage, setUsage] = useState('');
  const [groupeId, setGroupeId] = useState(null);
  const [ajuster, setAjuster] = useState(false);
  const [notesVisibles, setNotesVisibles] = useState(() => localStorage.getItem('evaleps:notesVisibles') !== 'non');
  const { toast, afficher, fermer } = useToast();
  const toucher = useRef(null);

  useEffect(() => file.abonner(async () => setOperations(await file.operationsEnAttente())), []);

  const eleves = useMemo(() => [...elevesBruts].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr')), [elevesBruts]);
  const observations = useMemo(() => (ev ? fusionnerEnAttente(obsServeur, operations, ev.id) : []), [obsServeur, operations, ev]);
  const criteres = useMemo(() => criteresDeCopie(ev?.copieCriteres), [ev]);
  const statutDuJour = useCallback((eid) => presences.find((p) => p.eleveId === eid)?.statut || 'present', [presences]);
  // Efficience (course d'orientation) : le record de la classe se recalcule à chaque saisie, avec toutes les notes.
  const efficience = useMemo(() => (ev ? efficienceClasse(ev, eleves, observationsValides(observations), groupes) : null), [ev, eleves, observations, groupes]);
  const notes = useMemo(() => {
    if (!ev) return {};
    return Object.fromEntries(eleves.map((e) => [e.id, noteFinale(ev, observationsValides(observations.filter((o) => o.eleveId === e.id)), e, efficience)]));
  }, [ev, eleves, observations, efficience]);

  if (chargement) return null;
  if (!ev) return <div className="vide">Évaluation introuvable.</div>;
  const ecriture = classe && peutEcrireClasse(u, classe) && ev.statut === 'en_cours' && u.role !== 'consultation';

  const parEleveObservateur = (eid, kid, essai = 1) => {
    const o = observations.find((x) => x.eleveId === eid && x.critereId === kid && (Number(x.essai) || 1) === essai);
    if (!o?.observateurEleveId) return null;
    const obs = nomObservateur(o.observateurEleveId, eleves);
    return <div className="petit muet" style={{ marginTop: 4 }}><Icone nom="modeEleve" /> Saisi par {obs || 'un élève'}{o.douteuse ? ' · exclu du calcul' : ''}</div>;
  };
  const valeurDe = (eid, kid, essai = 1) => observations.find((o) => o.eleveId === eid && o.critereId === kid && (Number(o.essai) || 1) === essai)?.valeur ?? null;
  const grise = (e) => e.aptitude === 'inapte' || ['absent', 'dispense'].includes(statutDuJour(e.id));
  const completion = tauxCompletion(eleves, observations);
  // Fiche de match (compteurs) : l'onglet « Match » s'ouvre par défaut.
  const avecMatch = criteres.some((k) => k.compteur);
  // Course au score : l'onglet « Course » s'ouvre d'office dès que ses balises sont préparées.
  const avecCourse = ecriture && criteres.length > 0 && ev.copieCriteres.competences.some(estEfficience);
  const modeActif = mode || (avecMatch ? 'match' : avecCourse && ev.epreuve?.parcours ? 'course' : 'eleve');

  const saisir = async (cibles, critere, essai, valeur, gid = '') => {
    if (!ecriture) return;
    const ops = [];
    for (const e of cibles) {
      ops.push(await saisirObservation({ evaluationId: ev.id, eleveId: e.id, critereId: critere.id, essai, valeur, groupeId: gid }, valeurDe(e.id, critere.id, essai)));
    }
    afficher(cibles.length > 1 ? `Enregistré pour ${cibles.length} élèves` : 'Enregistré', {
      libelle: 'Annuler', faire: async () => { for (const op of [...ops].reverse()) await annulerSaisie(op); },
    }, 5000);
  };

  const basculerNotes = () => { localStorage.setItem('evaleps:notesVisibles', notesVisibles ? 'non' : 'oui'); setNotesVisibles(!notesVisibles); };
  const badgeNote = (e) => notesVisibles && (
    <span className={`badge ${notes[e.id]?.nonEvaluable ? '' : 'vert'}`} title={notes[e.id]?.motif || 'Note provisoire'}>
      {notes[e.id]?.nonEvaluable ? '—' : formaterNote(notes[e.id]?.note, ev.noteMax)}
    </span>
  );
  const avancement = (e) => avancementSaisie(ev.copieCriteres, observations.filter((o) => o.eleveId === e.id && o.valeur !== null && o.valeur !== '').map((o) => o.critereId));

  // ------------------------------------------------------------------ Mode par élève
  const index = eleves.findIndex((e) => e.id === eleveId);
  const eleve = eleves[index];
  const aller = (delta) => { const n = eleves[index + delta]; if (n) { setEleveId(n.id); window.scrollTo(0, 0); } };
  const surDebutToucher = (e) => { toucher.current = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) ? null : e.touches[0].clientX; };
  const surFinToucher = (e) => {
    if (toucher.current === null) return;
    const dx = e.changedTouches[0].clientX - toucher.current;
    if (Math.abs(dx) > 70) aller(dx < 0 ? 1 : -1);
    toucher.current = null;
  };

  const criteresParId = Object.fromEntries(criteres.map((k) => [k.id, k]));
  // Critère « écart » (ex. vitesse projetée) : écart calculé avec la valeur réalisée, points et barème.
  const propsEcart = (e) => ({ observations: observationsValides(observations.filter((o) => o.eleveId === e.id)), criteresParId, sexe: e.sexe, baremesSexues: !!ev.baremesSexues });
  const mesures = (e, compact) => <MesuresEfficience mesure={efficience.parEleve[e.id]} record={efficience.detenteurs.has(e.id)} reglages={efficience.reglages} points={notesVisibles} compact={compact} />;
  const infoEcart = (e, k, legende = true) => <DetailEcart critere={k} {...propsEcart(e)} points={notesVisibles} legende={legende} />;
  // Points dans la case de saisie : critère « écart » (vitesse projetée) ou valeur notée (vitesse moyenne sur 10).
  const suffixe = (e, k, essai = 1) => {
    if (!notesVisibles) return null;
    if (!estCritereEcart(k)) return suffixePoints(k, valeurDe(e.id, k.id, essai), e.sexe, !!ev.baremesSexues);
    const x = propsEcart(e);
    return suffixeEcart(k, x.observations, x.criteresParId, x.sexe, x.baremesSexues);
  };

  const blocCritere = (e, k) => {
    const essais = Math.max(1, Number(k.nbEssais) || 1);
    return (
      <div key={k.id} className="carte">
        <div className="ligne entre" style={{ marginBottom: 8 }}>
          <strong>{k.libelle}</strong>
          {essais > 1 && <span className="muet petit">Retenu ({k.essaiRetenu}) : {valeurObservation(k, valeurRetenue(k, observations.filter((o) => o.eleveId === e.id && o.critereId === k.id)))}</span>}
        </div>
        {Array.from({ length: essais }, (_, i) => i + 1).map((essai) => (
          <div key={essai} style={{ marginTop: essai > 1 ? 10 : 0 }}>
            {essais > 1 && <div className="petit muet" style={{ fontWeight: 700 }}>Essai {essai}</div>}
            <ControleSaisie critere={k} valeur={valeurDe(e.id, k.id, essai)} cleChrono={`${ev.id}:${e.id}:${k.id}:${essai}`} changer={(v) => saisir([e], k, essai, v)} suffixe={suffixe(e, k, essai)} />
            {parEleveObservateur(e.id, k.id, essai)}
          </div>
        ))}
        {infoEcart(e, k)}
      </div>
    );
  };

  const vueEleve = eleve ? (
    <div onTouchStart={surDebutToucher} onTouchEnd={surFinToucher}>
      <button type="button" className="btn discret" onClick={() => setEleveId(null)}>‹ Liste des élèves</button>
      <div className="ligne entre" style={{ margin: '6px 0 10px' }}>
        <h2 style={{ margin: 0 }}>{eleve.nom} {eleve.prenom}</h2>
        {badgeNote(eleve)}
      </div>
      {grise(eleve) && <div className="message alerte">{eleve.aptitude === 'inapte' ? 'Élève inapte' : LIBELLES_PRESENCE[statutDuJour(eleve.id)]} aujourd’hui</div>}
      {eleve.aptitude === 'partielle' && <div className="message info">Aptitude partielle : seuls les critères observés comptent.</div>}
      {(ev.copieCriteres?.competences || []).map((c) => (
        <section key={c.id}>
          <h3>{c.nom}</h3>
          <LigneEfficacite competence={c} observations={propsEcart(eleve).observations} points={notesVisibles} gardienTitulaire={estGardienTitulaire(ev.copieCriteres, propsEcart(eleve).observations)} />
          {efficience?.competence.id === c.id && mesures(eleve)}
          {c.criteres.map((k) => blocCritere(eleve, k))}
        </section>
      ))}
      <div className="actions-bas">
        <button type="button" className="btn" disabled={index <= 0} onClick={() => aller(-1)}>‹ Précédent</button>
        <button type="button" className="btn principal-btn" disabled={index >= eleves.length - 1} onClick={() => aller(1)}>Suivant ›</button>
      </div>
    </div>
  ) : (
    <ul className="liste">
      {eleves.map((e) => (
        <li key={e.id}>
          <button type="button" className={`element ${grise(e) ? 'grise' : ''}`} onClick={() => { setEleveId(e.id); window.scrollTo(0, 0); }}>
            <span style={{ flex: 1 }}>
              <strong>{e.nom}</strong> {e.prenom}
              {grise(e) && <span className="muet petit"> · {e.aptitude === 'inapte' ? LIBELLES_APTITUDE.inapte : LIBELLES_PRESENCE[statutDuJour(e.id)]}</span>}
              <br /><span className="muet petit">{avancement(e).faits}/{avancement(e).total} critères</span>
            </span>
            {efficience?.detenteurs.has(e.id) && <BadgeRecord />}
            {badgeNote(e)}
          </button>
        </li>
      ))}
    </ul>
  );

  // ------------------------------------------------------------------ Mode par critère
  const critere = criteres.find((k) => k.id === critereId) || criteres[0];
  const essaisCritere = Math.max(1, Number(critere?.nbEssais) || 1);
  const essaiActif = Math.min(essaiCritere, essaisCritere);
  const vueCritere = critere && (
    <div>
      <div className="ligne" style={{ gap: 6, marginBottom: 10, flexWrap: 'nowrap', overflowX: 'auto', paddingBottom: 4 }}>
        {criteres.map((k) => (
          <button key={k.id} type="button" className={`btn ${k.id === critere.id ? 'principal-btn' : ''}`} style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => { setCritereId(k.id); setEssaiCritere(1); }}>{k.libelle}</button>
        ))}
      </div>
      {essaisCritere > 1 && (
        <div className="ligne" style={{ marginBottom: 10 }}>
          {Array.from({ length: essaisCritere }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={`btn ${n === essaiActif ? 'principal-btn' : ''}`} onClick={() => setEssaiCritere(n)}>Essai {n}</button>
          ))}
        </div>
      )}
      {critere.typeSaisie === 'temps' && ecriture && (
        <ChronoGroupe cle={`${ev.id}:${critere.id}:${essaiActif}`} eleves={eleves.filter((e) => !grise(e))}
          dejaArrives={Object.fromEntries(eleves.map((e) => [e.id, valeurDe(e.id, critere.id, essaiActif)]).filter(([, v]) => v !== null))}
          enregistrer={(e, t) => saisir([e], critere, essaiActif, t)} />
      )}
      <ul className="liste">
        {eleves.map((e) => (
          <li key={e.id} style={{ padding: '8px 12px' }} className={grise(e) ? 'grise' : ''}>
            <div className="ligne entre" style={{ opacity: grise(e) ? 0.55 : 1 }}>
              <span style={{ minWidth: 140, flex: '1 1 140px' }}><strong>{e.nom}</strong> {e.prenom}</span>
              <div style={{ flex: '2 1 240px' }}>
                <ControleSaisie compact critere={critere} valeur={valeurDe(e.id, critere.id, essaiActif)} cleChrono={`${ev.id}:${e.id}:${critere.id}:${essaiActif}`} changer={(v) => saisir([e], critere, essaiActif, v)} suffixe={suffixe(e, critere, essaiActif)} />
                {infoEcart(e, critere, false)}
                {efficience?.competence.id === critere.competenceId && mesures(e, true)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );

  // ------------------------------------------------------------------ Mode par groupe
  const usages = [...new Set(groupes.map((g) => g.usage || 'Sans usage'))].sort();
  const usageActif = usage || usages[0] || '';
  const groupesUsage = groupes.filter((g) => (g.usage || 'Sans usage') === usageActif).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
  const groupe = groupesUsage.find((g) => g.id === groupeId);
  const membres = groupe ? eleves.filter((e) => (groupe.eleveIds || []).includes(e.id)) : [];
  const valeurCommune = (k) => {
    const vals = membres.map((e) => JSON.stringify(valeurDe(e.id, k.id, 1)));
    return vals.length && vals.every((v) => v === vals[0]) ? JSON.parse(vals[0]) : null;
  };
  const vueGroupe = !groupes.length ? (
    <div className="vide">Aucun groupe dans cette classe. <Link to={`/classes/${ev.classeId}?onglet=groupes`}>Créer des groupes</Link></div>
  ) : (
    <div>
      {usages.length > 1 && (
        <select aria-label="Usage des groupes" value={usageActif} onChange={(e) => { setUsage(e.target.value); setGroupeId(null); }} style={{ marginBottom: 10 }}>
          {usages.map((x) => <option key={x}>{x}</option>)}
        </select>
      )}
      <div className="ligne" style={{ gap: 6, marginBottom: 10 }}>
        {groupesUsage.map((g) => <button key={g.id} type="button" className={`btn ${g.id === groupeId ? 'principal-btn' : ''}`} onClick={() => { setGroupeId(g.id); setAjuster(false); }}>{g.nom} ({(g.eleveIds || []).length})</button>)}
      </div>
      {groupe && (
        <div>
          <p className="muet">{membres.map((e) => `${e.prenom} ${e.nom}`).join(', ')}</p>
          <p className="petit muet">Une saisie s’applique à tous les membres du groupe.</p>
          {criteres.map((k) => (
            <div key={k.id} className="carte">
              <strong>{k.libelle}</strong>
              <div style={{ marginTop: 8 }}>
                <ControleSaisie critere={k} valeur={valeurCommune(k)} cleChrono={`${ev.id}:${groupe.id}:${k.id}`} changer={(v) => saisir(membres, k, 1, v, groupe.id)} />
              </div>
            </div>
          ))}
          <button type="button" className="btn plein" onClick={() => setAjuster(!ajuster)}>{ajuster ? 'Masquer' : 'Ajuster un élève'}</button>
          {ajuster && membres.map((e) => (
            <details key={e.id} className="carte">
              <summary style={{ minHeight: 40, cursor: 'pointer' }}><strong>{e.nom} {e.prenom}</strong> {badgeNote(e)}</summary>
              {criteres.map((k) => blocCritere(e, { ...k, nbEssais: 1 }))}
            </details>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div>
      <div className="carte bandeau-saisie" style={{ position: modeActif === 'course' ? 'static' : 'sticky', top: 'var(--sous-entete)', zIndex: 15, background: 'var(--bleu)', color: '#fff', borderColor: 'var(--bleu)' }}>
        <div className="ligne entre">
          <div>
            <strong style={{ fontSize: '1.1rem' }}>{classe?.nom} · {ev.copieCriteres?.activite?.nom}</strong><br />
            <span>{completion.observes}/{completion.effectif} élèves observés</span>
          </div>
          <IndicateurSynchro />
        </div>
      </div>
      {!ecriture && <div className="message alerte">Saisie impossible : {ev.statut !== 'en_cours' ? 'l’évaluation n’est pas en cours.' : 'classe en lecture seule.'}</div>}
      {ecriture && <Link className="btn plein" style={{ marginBottom: 10 }} to={`/observations/${ev.id}/eleves`}><Icone nom="modeEleve" /> Mode élève (tablettes)</Link>}
      <details className="carte" style={{ marginBottom: 10 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700, minHeight: 32 }}><Icone nom="bareme" /> Voir le barème</summary>
        <BaremeDetaille evaluation={ev} />
      </details>
      {(ev.copieCriteres?.competences || []).some(estEfficience) && <ReglagesEpreuve evaluation={ev} groupes={groupes} ecriture={ecriture} afficher={afficher} />}
      <ReferencesEfficience efficience={efficience} eleves={eleves} groupes={groupes} />
      <div className="ligne entre">
        <Onglets onglets={[...(avecMatch ? [{ cle: 'match', libelle: '⚔️ Match (2 équipes)' }] : []), ...(avecCourse ? [{ cle: 'course', libelle: 'Course' }] : []), { cle: 'eleve', libelle: 'Par élève' }, { cle: 'critere', libelle: 'Par critère' }, { cle: 'groupe', libelle: 'Par groupe' }]} actif={modeActif} changer={setMode} />
        <label className="case petit"><input type="checkbox" checked={notesVisibles} onChange={basculerNotes} />Notes provisoires</label>
      </div>
      <fieldset disabled={!ecriture} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {modeActif === 'match' && <Match ev={ev} eleves={eleves} groupes={groupes} criteres={criteres} valeurDe={valeurDe} saisir={saisir} grise={grise} ecriture={ecriture} />}
        {modeActif === 'course' && avecCourse && (
          <>
            <BalisesEpreuve evaluation={ev} eleves={eleves} ecriture={ecriture} />
            {eleves.length > 0 && <CourseEvaluation key={ev.id} evaluation={ev} eleves={eleves} indisponible={grise} valeurDe={valeurDe} ecriture={ecriture} afficher={afficher} mesures={(id) => efficience?.parEleve[id] && <MesuresEfficience mesure={efficience.parEleve[id]} record={efficience.detenteurs.has(id)} reglages={efficience.reglages} points={notesVisibles} compact />} />}
          </>
        )}
        {modeActif === 'eleve' && vueEleve}
        {modeActif === 'critere' && vueCritere}
        {modeActif === 'groupe' && vueGroupe}
      </fieldset>
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
