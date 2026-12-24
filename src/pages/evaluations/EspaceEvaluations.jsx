import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useListe, useUtilisateur, useAction } from '../../outils/useDonnees.js';
import { creer } from '../../../lib/accesDonnees.js';
import { dupliquerActivite } from '../../../lib/serviceReferentiel.js';
import Onglets from '../../composants/Onglets.jsx';
import { CHAMPS_APPRENTISSAGE, LIBELLES_STATUT, COULEUR_STATUT, dateCourte } from '../../outils/format.js';
import { OUTILS } from '../outils/Outils.jsx';
import Icone, { TitrePage } from '../../composants/Icone.jsx';

export default function EspaceEvaluations() {
  const u = useUtilisateur();
  const [params, setParams] = useSearchParams();
  const onglet = params.get('onglet') === 'activites' ? 'activites' : 'evaluations';
  return (
    <div>
      <TitrePage icone="evaluations" couleur="orange">Mes évaluations</TitrePage>
      <Onglets onglets={[{ cle: 'evaluations', libelle: 'Évaluations' }, { cle: 'activites', libelle: 'Activités (référentiel)' }]} actif={onglet} changer={(o) => setParams({ onglet: o })} />
      {onglet === 'activites' ? <Activites u={u} /> : <Evaluations u={u} />}
    </div>
  );
}

function Evaluations({ u }) {
  const { donnees: evaluations } = useListe('Evaluation');
  const { donnees: classes } = useListe('Classe');
  const [statut, setStatut] = useState('');
  const nomClasse = (id) => classes.find((c) => c.id === id)?.nom || '—';
  const liste = evaluations.filter((e) => !statut || e.statut === statut).sort((a, b) => String(b.dateDebut).localeCompare(String(a.dateDebut)));
  return (
    <div>
      <div className="ligne" style={{ marginBottom: 12 }}>
        {u.role === 'enseignant' && <Link className="btn principal-btn avec-icone" to="/evaluations/nouvelle"><Icone nom="ajouter" /> Nouvelle évaluation</Link>}
        <select aria-label="Filtrer par statut" value={statut} onChange={(e) => setStatut(e.target.value)} style={{ maxWidth: 220 }}>
          <option value="">Tous les statuts</option>
          {Object.entries(LIBELLES_STATUT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {!liste.length && <div className="vide">Aucune évaluation.</div>}
      {liste.map((e) => (
        <Link key={e.id} className="carte cliquable" to={`/evaluations/${e.id}`}>
          <div className="ligne entre"><strong>{e.nom}</strong><span className={`badge ${COULEUR_STATUT[e.statut]}`}>{LIBELLES_STATUT[e.statut]}</span></div>
          <div className="muet petit">{nomClasse(e.classeId)} · {e.copieCriteres?.activite?.nom} · {dateCourte(e.dateDebut)} → {dateCourte(e.dateFin)} · {e.mode === 'collectif' ? 'collectif' : 'individuel'}</div>
        </Link>
      ))}
    </div>
  );
}

function Activites({ u }) {
  const navigate = useNavigate();
  const { donnees: activites } = useListe('Activite');
  const { donnees: competences } = useListe('Competence');
  const { erreur, executer } = useAction();
  const [nouvelle, setNouvelle] = useState(null);
  const enseignant = u.role === 'enseignant';
  const miennes = activites.filter((a) => a.enseignantId === u.id || u.role === 'admin');
  const modeles = activites.filter((a) => a.estModele && a.enseignantId !== u.id);

  const carte = (a, modele) => (
    <div key={a.id} className="carte">
      <div className="ligne entre">
        <Link to={`/activites/${a.id}`} style={{ fontWeight: 700, fontSize: '1.1rem' }}>{a.nom}</Link>
        {a.estModele && <span className="badge vert">Modèle</span>}
      </div>
      <div className="muet petit">{CHAMPS_APPRENTISSAGE[a.champApprentissage] || a.champApprentissage} · {a.niveau} · {competences.filter((c) => c.activiteId === a.id).length} compétence(s)</div>
      {enseignant && (
        <div className="ligne" style={{ marginTop: 8 }}>
          <Link className="btn" to={`/activites/${a.id}`}>{modele ? 'Voir' : 'Modifier'}</Link>
          <button type="button" className="btn" onClick={() => executer(async () => { const n = await dupliquerActivite(a.id); navigate(`/activites/${n.id}`); })}>Dupliquer</button>
          {OUTILS.some((o) => o.id === a.outil) && <Link className="btn vert" to={`/outils/${a.outil}`} data-outil-activite><Icone nom={a.outil} /> Ouvrir l’outil</Link>}
        </div>
      )}
    </div>
  );

  return (
    <div>
      {enseignant && !nouvelle && <button type="button" className="btn principal-btn avec-icone" onClick={() => setNouvelle({ nom: '', champApprentissage: 'CA1', niveau: '' })}><Icone nom="ajouter" /> Nouvelle activité</button>}
      {nouvelle && (
        <form className="carte" onSubmit={(e) => { e.preventDefault(); executer(async () => { const a = await creer('Activite', { ...nouvelle, nom: nouvelle.nom.trim(), estModele: false }); navigate(`/activites/${a.id}`); }); }}>
          <label className="champ"><span>Nom (APSA)</span><input required placeholder="ex. Demi-fond" value={nouvelle.nom} onChange={(e) => setNouvelle({ ...nouvelle, nom: e.target.value })} /></label>
          <label className="champ"><span>Champ d’apprentissage</span>
            <select value={nouvelle.champApprentissage} onChange={(e) => setNouvelle({ ...nouvelle, champApprentissage: e.target.value })}>{Object.entries(CHAMPS_APPRENTISSAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label className="champ"><span>Niveau</span><input placeholder="ex. Cycle 4" value={nouvelle.niveau} onChange={(e) => setNouvelle({ ...nouvelle, niveau: e.target.value })} /></label>
          <div className="ligne"><button className="btn vert" type="submit">Créer</button><button type="button" className="btn discret" onClick={() => setNouvelle(null)}>Annuler</button></div>
        </form>
      )}
      {erreur && <div className="message erreur">{erreur}</div>}
      <h2>Mes activités</h2>
      {!miennes.length && <div className="vide">Aucune activité. Créez-en une ou dupliquez un modèle.</div>}
      <div className="grille">{miennes.map((a) => carte(a, false))}</div>
      {modeles.length > 0 && <><h2>Modèles partagés</h2><div className="grille">{modeles.map((a) => carte(a, true))}</div></>}
    </div>
  );
}
