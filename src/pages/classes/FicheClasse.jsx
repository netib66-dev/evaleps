import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useEnregistrement, useUtilisateur, useAction } from '../../outils/useDonnees.js';
import { accesClasse, peutEcrireClasse } from '../../../lib/droits.js';
import { modifier } from '../../../lib/accesDonnees.js';
import Onglets from '../../composants/Onglets.jsx';
import OngletEleves from './OngletEleves.jsx';
import OngletGroupes from './OngletGroupes.jsx';
import OngletAppel from './OngletAppel.jsx';
import OngletHistorique from './OngletHistorique.jsx';
import Partage from './Partage.jsx';
import Icone from '../../composants/Icone.jsx';

const LIBELLES_ACCES = { proprietaire: 'Ma classe', modification: 'Partagée (modification)', lecture: 'Partagée (lecture seule)' };

export default function FicheClasse() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const u = useUtilisateur();
  const { donnee: classe, chargement } = useEnregistrement('Classe', id);
  const { erreur, executer } = useAction();
  if (chargement) return null;
  if (!classe) return <div className="vide">Classe introuvable ou non partagée avec vous.</div>;

  const ecriture = peutEcrireClasse(u, classe) && !classe.archivee;
  const proprietaire = accesClasse(u, classe) === 'proprietaire' && u.role !== 'consultation';
  const lecteur = u.role === 'consultation';
  const onglets = lecteur
    ? [{ cle: 'eleves', libelle: 'Élèves' }]
    : [
      { cle: 'eleves', libelle: 'Élèves' },
      { cle: 'groupes', libelle: 'Groupes' },
      { cle: 'appel', libelle: 'Appel' },
      { cle: 'historique', libelle: 'Historique' },
      ...(proprietaire ? [{ cle: 'partage', libelle: 'Partager' }] : []),
    ];
  const onglet = onglets.some((o) => o.cle === params.get('onglet')) ? params.get('onglet') : 'eleves';

  return (
    <div>
      <p className="petit"><Link to="/classes">‹ Mes classes</Link></p>
      <div className="ligne entre">
        <div>
          <h1 style={{ marginBottom: 2 }}>{classe.nom}</h1>
          <div className="muet">{classe.niveau} · {classe.anneeScolaire} · <span className="badge">{LIBELLES_ACCES[accesClasse(u, classe)]}</span> {classe.archivee && <span className="badge orange">Archivée (lecture seule)</span>}</div>
        </div>
        <div className="ligne">
          {ecriture && <Link className="btn" to={`/import?classe=${classe.id}`}><Icone nom="importer" /> Importer</Link>}
          {ecriture && u.role === 'enseignant' && !classe.archivee && <Link className="btn teinte-evaluations avec-icone" to={`/evaluations/nouvelle?classe=${classe.id}`} data-nouvelle-eval-classe><Icone nom="ajouter" /> Nouvelle évaluation</Link>}
          {proprietaire && (
            <button type="button" className="btn discret" onClick={() => executer(() => modifier('Classe', classe.id, { archivee: !classe.archivee }))}>
              {classe.archivee ? 'Désarchiver' : 'Archiver'}
            </button>
          )}
        </div>
      </div>
      {erreur && <div className="message erreur">{erreur}</div>}
      <Onglets onglets={onglets} actif={onglet} changer={(o) => setParams({ onglet: o })} />
      {onglet === 'eleves' && <OngletEleves classe={classe} ecriture={ecriture} />}
      {onglet === 'groupes' && <OngletGroupes classe={classe} ecriture={ecriture} />}
      {onglet === 'appel' && <OngletAppel classe={classe} ecriture={ecriture} seanceInitiale={params.get('seance')} />}
      {onglet === 'historique' && <OngletHistorique classe={classe} />}
      {onglet === 'partage' && <Partage classe={classe} />}
    </div>
  );
}
