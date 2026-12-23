import AvertissementDemo from '../../composants/AvertissementDemo.jsx';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useListe, useAction, useToast } from '../../outils/useDonnees.js';
import { creer, modifier, supprimer, lister } from '../../../lib/accesDonnees.js';
import { normaliser } from '../../../lib/importCsv.js';
import { LIBELLES_APTITUDE } from '../../outils/format.js';
import Toast from '../../composants/Toast.jsx';
import Icone from '../../composants/Icone.jsx';

const VIDE = { nom: '', prenom: '', sexe: 'non_renseigne', aptitude: 'apte', idExterne: '' };

export function FormulaireEleve({ initial, valider, annuler, libelle }) {
  const [e, setE] = useState({ ...VIDE, ...initial });
  return (
    <form className="carte" onSubmit={(ev) => { ev.preventDefault(); valider(e); }}>
      <div className="grille">
        <label className="champ"><span>Nom</span><input required value={e.nom} onChange={(x) => setE({ ...e, nom: x.target.value })} /></label>
        <label className="champ"><span>Prénom</span><input value={e.prenom} onChange={(x) => setE({ ...e, prenom: x.target.value })} /></label>
        <label className="champ"><span>Sexe (barèmes différenciés)</span>
          <select value={e.sexe} onChange={(x) => setE({ ...e, sexe: x.target.value })}>
            <option value="F">F</option><option value="M">M</option><option value="non_renseigne">Non renseigné</option>
          </select>
        </label>
        <label className="champ"><span>Aptitude</span>
          <select value={e.aptitude} onChange={(x) => setE({ ...e, aptitude: x.target.value })}>
            {Object.entries(LIBELLES_APTITUDE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="champ"><span>Identifiant établissement (facultatif)</span><input value={e.idExterne || ''} onChange={(x) => setE({ ...e, idExterne: x.target.value })} /></label>
      </div>
      <div className="ligne">
        <button className="btn vert" type="submit">{libelle}</button>
        <button className="btn discret" type="button" onClick={annuler}>Annuler</button>
      </div>
    </form>
  );
}

export default function OngletEleves({ classe, ecriture }) {
  const { donnees: eleves } = useListe('Eleve', { classeId: classe.id });
  const [recherche, setRecherche] = useState('');
  const [inactifs, setInactifs] = useState(false);
  const [ajout, setAjout] = useState(false);
  const [edition, setEdition] = useState(null);
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();

  const liste = useMemo(() => {
    const q = normaliser(recherche);
    return eleves
      .filter((e) => (inactifs ? true : e.actif !== false))
      .filter((e) => !q || normaliser(`${e.nom} ${e.prenom}`).includes(q) || normaliser(`${e.prenom} ${e.nom}`).includes(q))
      .sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
  }, [eleves, recherche, inactifs]);

  const retirer = (e) => executer(async () => {
    const aDesResultats = (await lister('Resultat', { eleveId: e.id })).length > 0 || (await lister('Observation', { eleveId: e.id })).length > 0;
    if (aDesResultats) {
      await modifier('Eleve', e.id, { actif: false });
      afficher(`${e.prenom} désactivé (il a des résultats)`);
    } else if (window.confirm(`Supprimer définitivement ${e.nom} ${e.prenom} ?`)) {
      await supprimer('Eleve', e.id);
      afficher('Élève supprimé');
    }
    setEdition(null);
  });

  return (
    <div>
      <div className="ligne" style={{ marginBottom: 10 }}>
        <input type="search" placeholder="Rechercher dans la classe…" aria-label="Rechercher dans la classe" value={recherche} onChange={(e) => setRecherche(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
        {ecriture && !ajout && <button type="button" className="btn principal-btn" onClick={() => setAjout(true)}><Icone nom="ajouter" /> Ajouter</button>}
      </div>
      <p className="muet petit">{eleves.filter((e) => e.actif !== false).length} élèves actifs · <label><input type="checkbox" checked={inactifs} onChange={(e) => setInactifs(e.target.checked)} style={{ width: 18, height: 18, verticalAlign: 'middle' }} /> afficher les désactivés</label></p>
      {erreur && <div className="message erreur">{erreur}</div>}
      {ajout && <AvertissementDemo />}
      {ajout && (
        <FormulaireEleve libelle="Ajouter l’élève" annuler={() => setAjout(false)} valider={(e) => executer(async () => {
          await creer('Eleve', { ...e, nom: e.nom.trim(), prenom: e.prenom.trim(), classeId: classe.id, groupeId: '', actif: true });
          setAjout(false); afficher('Élève ajouté');
        })} />
      )}
      {liste.length === 0 && <div className="vide">Aucun élève.</div>}
      <ul className="liste">
        {liste.map((e) => (
          <li key={e.id}>
            {edition === e.id ? (
              <div style={{ padding: 8 }}>
                <FormulaireEleve initial={e} libelle="Enregistrer" annuler={() => setEdition(null)} valider={(m) => executer(async () => {
                  await modifier('Eleve', e.id, { nom: m.nom.trim(), prenom: m.prenom.trim(), sexe: m.sexe, aptitude: m.aptitude, idExterne: m.idExterne });
                  setEdition(null); afficher('Enregistré');
                })} />
                <div className="ligne">
                  {e.actif === false
                    ? <button type="button" className="btn" onClick={() => executer(() => modifier('Eleve', e.id, { actif: true }))}>Réactiver</button>
                    : <button type="button" className="btn danger" onClick={() => retirer(e)}>Désactiver ou supprimer</button>}
                </div>
              </div>
            ) : (
              <div className={`element ${e.actif === false ? 'grise' : ''}`}>
                <Link to={`/eleves/${e.id}`} style={{ flex: 1, color: 'inherit', textDecoration: 'none' }}>
                  <strong>{e.nom}</strong> {e.prenom}
                  {e.aptitude !== 'apte' && <> <span className={`badge ${e.aptitude === 'inapte' ? 'rouge' : 'orange'}`}>{LIBELLES_APTITUDE[e.aptitude]}</span></>}
                  {e.actif === false && <> <span className="badge">Désactivé</span></>}
                </Link>
                {ecriture && <button type="button" className="btn discret" aria-label={`Modifier ${e.nom} ${e.prenom}`} onClick={() => setEdition(e.id)}><Icone nom="modifier" /></button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
