import { useState } from 'react';
import { ChevronRight, Plus, Timer, Upload } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useListe, useUtilisateur } from '../outils/useDonnees.js';
import { tauxCompletion } from '../../lib/resultats.js';
import { aujourdhui, LIBELLES_STATUT } from '../outils/format.js';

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

  const aFaire = lecteur ? [] : [
    ...seances.map((s) => ({ cle: s.id, titre: `Appel · ${nomClasse(s.classeId)}`, detail: nomActivite(s.activiteId) || 'Séance du jour', vers: `/classes/${s.classeId}?onglet=appel&seance=${s.id}` })),
    ...aFinaliser.map((e) => ({ cle: e.id, titre: `Verrouiller les notes · ${nomClasse(e.classeId)}`, detail: e.nom, vers: `/bilans/${e.id}` })),
  ];

  return (
    <div className="accueil">
      <div className="ligne entre">
        <h1 style={{ margin: 0 }}>Bonjour {u.nom.split(' ')[0]}</h1>
        {!lecteur && (
          <div className="ligne" style={{ gap: 4 }}>
            <Link className="btn discret petit" to="/evaluations/nouvelle"><Plus size={16} aria-hidden />Évaluation</Link>
            <Link className="btn discret petit" to="/classes?nouvelle=1"><Plus size={16} aria-hidden />Classe</Link>
            <Link className="btn discret petit" to="/import"><Upload size={16} aria-hidden />Importer</Link>
          </div>
        )}
      </div>

      {!lecteur && (
        <section style={{ marginTop: 20 }}>
          <button type="button" className="btn vert geant" onClick={demarrer} disabled={!enCours.length}>
            <Timer size={22} aria-hidden /> Démarrer une observation
          </button>
          <p className="muet petit" style={{ textAlign: 'center', margin: '8px 0 0' }}>
            {enCours.length === 0 && 'Aucune évaluation en cours.'}
            {enCours.length === 1 && <>{nomClasse(enCours[0].classeId)} · {enCours[0].nom}</>}
            {enCours.length > 1 && `${enCours.length} évaluations en cours`}
          </p>
          {choix && enCours.length > 1 && (
            <ul className="liste" style={{ marginTop: 8 }}>
              {enCours.map((e) => (
                <li key={e.id}><Link className="element" to={`/observations/${e.id}`}>
                  <span style={{ flex: 1 }}><strong>{nomClasse(e.classeId)}</strong> · {e.nom}</span>
                  <ChevronRight size={18} aria-hidden />
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      )}

      {aFaire.length > 0 && (
        <section>
          <h2>À faire</h2>
          <ul className="liste">
            {aFaire.map((t) => (
              <li key={t.cle}><Link className="element" to={t.vers}>
                <span style={{ flex: 1 }}><strong>{t.titre}</strong><br /><span className="muet petit">{t.detail}</span></span>
                <ChevronRight size={18} aria-hidden />
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>Évaluations</h2>
        {recentes.length === 0 && <div className="vide">Aucune évaluation pour l’instant.</div>}
        {recentes.length > 0 && (
          <ul className="liste">
            {recentes.map((e) => {
              const c = completion(e);
              return (
                <li key={e.id}><Link className="element" to={lecteur ? `/bilans/${e.id}` : `/evaluations/${e.id}`}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <strong>{e.nom}</strong><br />
                    <span className="muet petit">{nomClasse(e.classeId)} · {LIBELLES_STATUT[e.statut]}</span>
                  </span>
                  {!lecteur && (
                    <span className="avancement" title={`${c.observes}/${c.effectif} élèves observés`}>
                      <span className="barre-progres" aria-hidden><span style={{ width: `${c.taux}%` }} /></span>
                      <span className="petit">{c.taux} %</span>
                    </span>
                  )}
                  <ChevronRight size={18} aria-hidden />
                </Link></li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
