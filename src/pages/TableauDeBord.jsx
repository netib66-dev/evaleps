import Logo from '../composants/Logo.jsx';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useListe, useUtilisateur } from '../outils/useDonnees.js';
import { tauxCompletion } from '../../lib/resultats.js';
import { aujourdhui, dateCourte, LIBELLES_STATUT, COULEUR_STATUT } from '../outils/format.js';
import Icone from '../composants/Icone.jsx';

export default function TableauDeBord() {
  const u = useUtilisateur();
  const navigate = useNavigate();
  const [choix, setChoix] = useState(false);
  const { donnees: evaluations } = useListe('Evaluation');
  const { donnees: classes } = useListe('Classe', { archivee: false });
  const { donnees: activites } = useListe('Activite');
  const { donnees: seances } = useListe('Seance', { date: aujourdhui() });
  const { donnees: eleves } = useListe('Eleve', { actif: true });
  const lecteur = u.role === 'consultation';
  const { donnees: observations } = useListe('Observation', {}, !lecteur);
  const { donnees: resultats } = useListe('Resultat');

  const nomClasse = (id) => classes.find((c) => c.id === id)?.nom || '—';
  const nomActivite = (id) => activites.find((a) => a.id === id)?.nom || '';
  const evalClasseActive = evaluations.filter((e) => classes.some((c) => c.id === e.classeId));
  const enCours = evalClasseActive.filter((e) => e.statut === 'en_cours').sort((a, b) => String(b.dateDebut).localeCompare(String(a.dateDebut)));
  const recentes = [...evalClasseActive].sort((a, b) => String(b.dateCreation).localeCompare(String(a.dateCreation))).slice(0, 5);
  const aFinaliser = evalClasseActive.filter((e) => e.statut === 'cloturee' && resultats.some((r) => r.evaluationId === e.id && !r.verrouille));
  const completion = (ev) => tauxCompletion(eleves.filter((e) => e.classeId === ev.classeId), observations.filter((o) => o.evaluationId === ev.id));

  const demarrer = () => {
    if (enCours.length === 1) navigate(`/observations/${enCours[0].id}`);
    else setChoix(!choix);
  };

  return (
    <div>
      <h1 className="titre-logo" data-logo-accueil><Logo taille={48} /> Bonjour {u.nom.split(' ')[0]}</h1>

      {!lecteur && (
        <section className="teinte-observer">
          <button type="button" className="btn vert geant avec-icone" onClick={demarrer} disabled={!enCours.length}>
            <Icone nom="observer" taille={26} /> Démarrer une observation
          </button>
          {!enCours.length && <p className="muet petit">Aucune évaluation en cours. Passez une évaluation au statut « En cours » pour observer.</p>}
          {choix && enCours.length > 1 && (
            <ul className="liste" style={{ marginTop: 8 }}>
              {enCours.map((e) => (
                <li key={e.id}><Link className="element" to={`/observations/${e.id}`}>
                  <span style={{ flex: 1 }}><strong>{nomClasse(e.classeId)}</strong> · {e.nom}<br /><span className="muet petit">depuis le {dateCourte(e.dateDebut)}</span></span>
                  <span aria-hidden>›</span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!lecteur && (
        <section className="teinte-classes">
          <h2 className="titre-section"><Icone nom="seances" />Mes séances du jour</h2>
          {seances.length === 0 && <div className="vide">Aucune séance prévue aujourd’hui.</div>}
          {seances.map((s) => (
            <div className="carte ligne entre" key={s.id}>
              <div>
                <strong>{nomClasse(s.classeId)}</strong>{s.activiteId && <> · {nomActivite(s.activiteId)}</>}
                {s.notes && <div className="muet petit">{s.notes}</div>}
              </div>
              <Link className="btn" to={`/classes/${s.classeId}?onglet=appel&seance=${s.id}`}>Faire l’appel</Link>
            </div>
          ))}
        </section>
      )}

      <section className="teinte-evaluations">
        <h2 className="titre-section"><Icone nom="evaluations" />Évaluations récentes</h2>
        {recentes.length === 0 && <div className="vide">Aucune évaluation pour l’instant.</div>}
        {recentes.map((e) => {
          const c = completion(e);
          return (
            <Link className="carte cliquable" key={e.id} to={lecteur ? `/bilans/${e.id}` : `/evaluations/${e.id}`}>
              <div className="ligne entre">
                <strong>{e.nom}</strong>
                <span className={`badge ${COULEUR_STATUT[e.statut]}`}>{LIBELLES_STATUT[e.statut]}</span>
              </div>
              <div className="muet petit">{nomClasse(e.classeId)} · {nomActivite(e.activiteId) || e.copieCriteres?.activite?.nom}</div>
              {!lecteur && (
                <div style={{ marginTop: 8 }}>
                  <div className="barre-progres" aria-hidden><div style={{ width: `${c.taux}%` }} /></div>
                  <span className="petit muet">{c.observes}/{c.effectif} élèves observés ({c.taux} %)</span>
                </div>
              )}
            </Link>
          );
        })}
      </section>

      {!lecteur && aFinaliser.length > 0 && (
        <section className="teinte-bilans">
          <h2 className="titre-section"><Icone nom="verrou" />À finaliser</h2>
          {aFinaliser.map((e) => (
            <Link className="carte cliquable ligne entre" key={e.id} to={`/bilans/${e.id}`}>
              <span><strong>{e.nom}</strong><br /><span className="muet petit">{nomClasse(e.classeId)} · notes non verrouillées</span></span>
              <span className="badge orange">À verrouiller</span>
            </Link>
          ))}
        </section>
      )}

      {!lecteur && (
        <section>
          <h2 className="titre-section"><Icone nom="raccourcis" />Raccourcis</h2>
          <div className="grille">
            <Link className="btn avec-icone teinte-classes" to="/classes?nouvelle=1"><Icone nom="nouvelleClasse" /> Nouvelle classe</Link>
            <Link className="btn avec-icone teinte-evaluations" to="/evaluations/nouvelle"><Icone nom="nouvelleEvaluation" /> Nouvelle évaluation</Link>
            <Link className="btn avec-icone teinte-classes" to="/import"><Icone nom="importer" /> Importer des élèves</Link>
          </div>
        </section>
      )}
    </div>
  );
}
