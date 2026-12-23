import AvertissementDemo from '../../composants/AvertissementDemo.jsx';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useListe, useUtilisateur, useAction } from '../../outils/useDonnees.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { creerEvaluation } from '../../../lib/serviceReferentiel.js';
import { creer } from '../../../lib/accesDonnees.js';
import { NIVEAUX_SCOLAIRES } from '../../outils/format.js';
import { anneeCourante } from '../classes/ListeClasses.jsx';
import { aujourdhui } from '../../outils/format.js';
import Icone, { TitrePage } from '../../composants/Icone.jsx';

export default function NouvelleEvaluation() {
  const u = useUtilisateur();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { donnees: classesToutes } = useListe('Classe', { archivee: false });
  const { donnees: activites } = useListe('Activite');
  const classes = classesToutes.filter((c) => peutEcrireClasse(u, c));
  const [f, setF] = useState({
    classeId: params.get('classe') || '', activiteId: '', nom: '', dateDebut: aujourdhui(), dateFin: aujourdhui(),
    mode: 'individuel', noteMax: 20, pasArrondi: 0.5, baremesSexues: false,
  });
  const { erreur, executer, enCours } = useAction();
  const { donnees: etablissements } = useListe('Etablissement');
  // Création d'une classe sans quitter le formulaire.
  const [nvClasse, setNvClasse] = useState(null);
  const actionClasse = useAction();
  const creerClasse = () => actionClasse.executer(async () => {
    const nom = nvClasse.nom.trim();
    if (!nom) throw new Error('Indiquez le nom de la classe.');
    if (!/^\d{4}-\d{4}$/.test(nvClasse.anneeScolaire)) throw new Error('Année scolaire au format 2026-2027.');
    const c = await creer('Classe', { ...nvClasse, nom, enseignantId: u.id, etablissementId: etablissements[0]?.id || '', partageModificationIds: [], partageLectureIds: [], archivee: false });
    setF((x) => ({ ...x, classeId: c.id }));
    setNvClasse(null);
  });
  if (u.role !== 'enseignant') return <div className="vide">Réservé aux enseignants.</div>;

  const nomParDefaut = () => {
    const a = activites.find((x) => x.id === f.activiteId)?.nom;
    const c = classes.find((x) => x.id === f.classeId)?.nom;
    return [a, c].filter(Boolean).join(' – ');
  };

  const valider = (e) => {
    e.preventDefault();
    executer(async () => {
      const ev = await creerEvaluation({ ...f, nom: f.nom.trim() || nomParDefaut(), noteMax: Number(f.noteMax), pasArrondi: Number(f.pasArrondi) });
      navigate(`/evaluations/${ev.id}`);
    });
  };

  return (
    <form onSubmit={valider} style={{ maxWidth: 720 }}>
      <p className="petit"><Link to="/evaluations">‹ Mes évaluations</Link></p>
      <TitrePage icone="nouvelleEvaluation" couleur="orange">Nouvelle évaluation</TitrePage>
      <div className="carte">
        <label className="champ"><span>Classe</span>
          <select required value={f.classeId} onChange={(e) => setF({ ...f, classeId: e.target.value })}>
            <option value="">Choisir…</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.anneeScolaire})</option>)}
          </select>
        </label>
        {!nvClasse && <button type="button" className="btn discret avec-icone" onClick={() => setNvClasse({ nom: '', niveau: '4e', anneeScolaire: anneeCourante() })} data-ajout-classe-eval><Icone nom="ajouter" /> Nouvelle classe</button>}
        {nvClasse && (
          <div className="carte teinte-classes" style={{ marginTop: 8 }} data-form-classe-eval>
            <strong>Nouvelle classe</strong>
            <AvertissementDemo />
            <label className="champ"><span>Nom</span><input autoFocus placeholder="ex. 4e B" value={nvClasse.nom} onChange={(e) => setNvClasse({ ...nvClasse, nom: e.target.value })} /></label>
            <div className="grille">
              <label className="champ"><span>Niveau</span><select value={nvClasse.niveau} onChange={(e) => setNvClasse({ ...nvClasse, niveau: e.target.value })}>{NIVEAUX_SCOLAIRES.map((n) => <option key={n}>{n}</option>)}</select></label>
              <label className="champ"><span>Année scolaire</span><input value={nvClasse.anneeScolaire} onChange={(e) => setNvClasse({ ...nvClasse, anneeScolaire: e.target.value })} /></label>
            </div>
            {actionClasse.erreur && <div className="message erreur">{actionClasse.erreur}</div>}
            <p className="petit muet">Vous pourrez ajouter ou importer les élèves ensuite, depuis la fiche de la classe.</p>
            <div className="ligne">
              <button type="button" className="btn vert" onClick={creerClasse} disabled={actionClasse.enCours}>Créer la classe</button>
              <button type="button" className="btn discret" onClick={() => setNvClasse(null)}>Annuler</button>
            </div>
          </div>
        )}
        <label className="champ"><span>Activité</span>
          <select required value={f.activiteId} onChange={(e) => setF({ ...f, activiteId: e.target.value })}>
            <option value="">Choisir…</option>
            {activites.map((a) => <option key={a.id} value={a.id}>{a.nom}{a.enseignantId !== u.id ? ' (modèle)' : ''}</option>)}
          </select>
        </label>
        <label className="champ"><span>Nom</span><input placeholder={nomParDefaut() || 'ex. Demi-fond – évaluation finale'} value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></label>
        <div className="grille">
          <label className="champ"><span>Début</span><input type="date" required value={f.dateDebut} onChange={(e) => setF({ ...f, dateDebut: e.target.value })} /></label>
          <label className="champ"><span>Fin</span><input type="date" required min={f.dateDebut} value={f.dateFin} onChange={(e) => setF({ ...f, dateFin: e.target.value })} /></label>
          <label className="champ"><span>Mode</span>
            <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option value="individuel">Individuel</option><option value="collectif">Collectif (par groupes)</option></select>
          </label>
          <label className="champ"><span>Note maximale</span><input type="number" min="1" step="any" value={f.noteMax} onChange={(e) => setF({ ...f, noteMax: e.target.value })} /></label>
          <label className="champ"><span>Arrondi</span>
            <select value={f.pasArrondi} onChange={(e) => setF({ ...f, pasArrondi: e.target.value })}>
              <option value={0.01}>Au centième</option><option value={0.1}>Au dixième</option><option value={0.25}>Au quart de point</option><option value={0.5}>Au demi-point</option><option value={1}>Au point</option>
            </select>
          </label>
        </div>
        <label className="case"><input type="checkbox" checked={f.baremesSexues} onChange={(e) => setF({ ...f, baremesSexues: e.target.checked })} />Appliquer les barèmes différenciés filles / garçons</label>
        <p className="muet petit">Les critères et barèmes de l’activité sont copiés dans l’évaluation : modifier l’activité ensuite ne changera pas les notes de cette évaluation.</p>
      </div>
      {erreur && <div className="message erreur">{erreur}</div>}
      <div className="actions-bas"><button className="btn vert" type="submit" disabled={enCours}>Créer l’évaluation</button></div>
    </form>
  );
}
