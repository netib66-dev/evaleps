import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useEnregistrement, useListe, useUtilisateur, useAction, useToast } from '../../outils/useDonnees.js';
import { modifier } from '../../../lib/accesDonnees.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { LIBELLES_APTITUDE, dateCourte, note, classeNiveau } from '../../outils/format.js';
import { Courbe } from '../../composants/Graphiques.jsx';
import Toast from '../../composants/Toast.jsx';

export default function FicheEleve() {
  const { id } = useParams();
  const u = useUtilisateur();
  const { donnee: eleve, chargement } = useEnregistrement('Eleve', id);
  const { donnee: classe } = useEnregistrement('Classe', eleve?.classeId);
  const { donnees: groupes } = useListe('Groupe', { classeId: eleve?.classeId || '-' });
  const { donnees: presences } = useListe('Presence', { eleveId: id }, u.role !== 'consultation');
  const { donnees: evaluations } = useListe('Evaluation', { classeId: eleve?.classeId || '-' });
  const { donnees: resultats } = useListe('Resultat', { eleveId: id });
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();

  const lignes = useMemo(() => evaluations
    .filter((e) => e.statut !== 'brouillon')
    .sort((a, b) => String(a.dateDebut).localeCompare(String(b.dateDebut)))
    .map((e) => ({ evaluation: e, resultat: resultats.find((r) => r.evaluationId === e.id) })), [evaluations, resultats]);

  if (chargement) return null;
  if (!eleve) return <div className="vide">Élève introuvable ou non accessible.</div>;
  const ecriture = classe && peutEcrireClasse(u, classe) && !classe.archivee;
  const sesGroupes = groupes.filter((g) => (g.eleveIds || []).includes(eleve.id));
  const compte = (s) => presences.filter((p) => p.statut === s).length;

  return (
    <div>
      <p className="petit">{classe && <Link to={`/classes/${classe.id}`}>‹ {classe.nom}</Link>}</p>
      <h1>{eleve.nom} {eleve.prenom}</h1>
      <div className="grille">
        <div className="carte">
          <div><span className="muet">Classe :</span> {classe?.nom}</div>
          <div><span className="muet">Groupes :</span> {sesGroupes.length ? sesGroupes.map((g) => `${g.nom} (${g.usage})`).join(', ') : '—'}</div>
          <div><span className="muet">Sexe :</span> {eleve.sexe === 'non_renseigne' ? 'Non renseigné' : eleve.sexe}</div>
          <div><span className="muet">Identifiant :</span> {eleve.idInterne}{eleve.idExterne ? ` · ${eleve.idExterne}` : ''}</div>
          {eleve.actif === false && <span className="badge">Désactivé</span>}
        </div>
        <div className="carte">
          <label className="champ"><span>Aptitude</span>
            <select disabled={!ecriture} value={eleve.aptitude} onChange={(e) => executer(async () => { await modifier('Eleve', eleve.id, { aptitude: e.target.value }); afficher('Enregistré'); })}>
              {Object.entries(LIBELLES_APTITUDE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {u.role !== 'consultation' && <div className="ligne"><span className="badge rouge">{compte('absent')} absence(s)</span><span className="badge orange">{compte('dispense')} dispense(s)</span><span className="badge">{compte('retard')} retard(s)</span></div>}
        </div>
      </div>
      {erreur && <div className="message erreur">{erreur}</div>}

      <h2>Évolution des notes</h2>
      <div className="carte">
        <Courbe titre="Notes de l’élève au fil des évaluations" points={lignes.filter((l) => l.resultat).map((l) => ({ libelle: dateCourte(l.evaluation.dateDebut), valeur: l.resultat.note, detail: l.evaluation.nom }))} />
      </div>

      <h2>Évaluations</h2>
      {!lignes.length && <div className="vide">Aucune évaluation.</div>}
      {lignes.map(({ evaluation: e, resultat: r }) => (
        <Link key={e.id} className="carte cliquable" to={`/bilans/${e.id}`}>
          <div className="ligne entre"><strong>{e.nom}</strong><strong>{r ? note(r.note, e.noteMax) : '—'}</strong></div>
          <div className="muet petit">{dateCourte(e.dateDebut)}{r?.motif ? ` · ${r.motif}` : ''}</div>
          <div className="ligne" style={{ marginTop: 6, gap: 6 }}>
            {(e.copieCriteres?.competences || []).map((c) => {
              const s = r?.scoresCompetences?.[c.id];
              return <span key={c.id} className={`badge ${classeNiveau(s?.niveau)}`} style={{ color: 'var(--texte-fort)' }}>{c.nom} : {s?.niveau || '—'}</span>;
            })}
          </div>
        </Link>
      ))}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
