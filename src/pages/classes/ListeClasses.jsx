import AvertissementDemo from '../../composants/AvertissementDemo.jsx';
import { useMemo, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useListe, useUtilisateur, useAction } from '../../outils/useDonnees.js';
import { creer } from '../../../lib/accesDonnees.js';
import { NIVEAUX_SCOLAIRES } from '../../outils/format.js';
import Icone, { TitrePage } from '../../composants/Icone.jsx';

export function anneeCourante() {
  const d = new Date();
  const a = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${a}-${a + 1}`;
}

export default function ListeClasses() {
  const u = useUtilisateur();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { donnees: classes } = useListe('Classe');
  const { donnees: eleves } = useListe('Eleve', { actif: true });
  const { donnees: etablissements } = useListe('Etablissement');
  const [annee, setAnnee] = useState('');
  const [archivees, setArchivees] = useState(false);
  const formulaire = params.get('nouvelle') === '1';
  const [nouvelle, setNouvelle] = useState({ nom: '', niveau: '4e', anneeScolaire: anneeCourante() });
  const { erreur, executer, enCours } = useAction();

  const annees = useMemo(() => [...new Set(classes.map((c) => c.anneeScolaire))].sort().reverse(), [classes]);
  const visibles = classes
    .filter((c) => (archivees ? true : !c.archivee))
    .filter((c) => !annee || c.anneeScolaire === annee)
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));

  const creerClasse = (e) => {
    e.preventDefault();
    executer(async () => {
      const c = await creer('Classe', { ...nouvelle, nom: nouvelle.nom.trim(), enseignantId: u.id, etablissementId: etablissements[0]?.id || '', partageModificationIds: [], partageLectureIds: [], archivee: false });
      navigate(`/classes/${c.id}`);
    });
  };

  return (
    <div>
      <div className="ligne entre">
        <TitrePage icone="classes" couleur="bleu">Mes classes</TitrePage>
        {u.role === 'enseignant' && !formulaire && <button type="button" className="btn principal-btn avec-icone" onClick={() => setParams({ nouvelle: '1' })}><Icone nom="ajouter" /> Nouvelle classe</button>}
      </div>

      {formulaire && (
        <form className="carte" onSubmit={creerClasse}>
          <h2 style={{ marginTop: 0 }}>Nouvelle classe</h2>
          <AvertissementDemo />
          <label className="champ"><span>Nom</span><input required placeholder="ex. 4e B" value={nouvelle.nom} onChange={(e) => setNouvelle({ ...nouvelle, nom: e.target.value })} /></label>
          <div className="grille">
            <label className="champ"><span>Niveau</span>
              <select value={nouvelle.niveau} onChange={(e) => setNouvelle({ ...nouvelle, niveau: e.target.value })}>{NIVEAUX_SCOLAIRES.map((n) => <option key={n}>{n}</option>)}</select>
            </label>
            <label className="champ"><span>Année scolaire</span><input required pattern="\d{4}-\d{4}" value={nouvelle.anneeScolaire} onChange={(e) => setNouvelle({ ...nouvelle, anneeScolaire: e.target.value })} /></label>
          </div>
          {erreur && <div className="message erreur">{erreur}</div>}
          <div className="ligne">
            <button className="btn vert" type="submit" disabled={enCours}>Créer la classe</button>
            <button className="btn discret" type="button" onClick={() => setParams({})}>Annuler</button>
          </div>
        </form>
      )}

      <div className="ligne" style={{ marginBottom: 12 }}>
        <select aria-label="Année scolaire" value={annee} onChange={(e) => setAnnee(e.target.value)} style={{ maxWidth: 220 }}>
          <option value="">Toutes les années</option>
          {annees.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <label className="case"><input type="checkbox" checked={archivees} onChange={(e) => setArchivees(e.target.checked)} />Afficher les classes archivées</label>
        {u.role === 'enseignant' && <Link className="btn avec-icone" to="/import"><Icone nom="importer" /> Importer des élèves</Link>}
      </div>

      {visibles.length === 0 && <div className="vide">Aucune classe. {u.role === 'enseignant' && 'Créez une classe ou importez un fichier d’élèves.'}</div>}
      <div className="grille">
        {visibles.map((c) => (
          <Link key={c.id} className="carte cliquable" to={`/classes/${c.id}`}>
            <div className="ligne entre"><strong style={{ fontSize: '1.2rem' }}>{c.nom}</strong>{c.archivee && <span className="badge orange">Archivée</span>}</div>
            <div className="muet">{c.niveau} · {c.anneeScolaire}</div>
            <div>{eleves.filter((e) => e.classeId === c.id).length} élèves</div>
            {c.enseignantId !== u.id && u.role !== 'admin' && <span className="badge">Partagée avec moi</span>}
          </Link>
        ))}
      </div>
    </div>
  );
}
