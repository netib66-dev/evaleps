import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useListe, useUtilisateur, useAction } from '../outils/useDonnees.js';
import { DONNEES_STOCKEES, archiverAnnee, supprimerAnnee, donneesEleve, anneesSupprimables } from '../../lib/serviceConfidentialite.js';
import { anneesASupprimer, echeanceSuppression, dateLongue, sauvegardeRecente } from '../../lib/finAnnee.js';
import Sauvegarde from '../composants/Sauvegarde.jsx';
import { CLE_DERNIERE, useSauvegardeAuto } from '../outils/sauvegardeAuto.js';
import { telechargerJson } from '../../lib/exports.js';
import { peutExporter } from '../../lib/droits.js';
import Icone, { TitrePage, avecIcone } from '../composants/Icone.jsx';

export default function Confidentialite() {
  const u = useUtilisateur();
  const { donnees: classes } = useListe('Classe');
  const { donnees: eleves } = useListe('Eleve');
  const annees = [...new Set(classes.map((c) => c.anneeScolaire))].sort().reverse();
  const [anneeArchive, setAnneeArchive] = useState('');
  const [anneeSuppr, setAnneeSuppr] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [eleveId, setEleveId] = useState('');
  const [message, setMessage] = useState(null);
  const { erreur, executer, enCours } = useAction();
  const [derniere, setDerniere] = useState(() => { try { return localStorage.getItem(CLE_DERNIERE); } catch { return null; } });
  const { active: sauvegardeAuto } = useSauvegardeAuto();
  const [sansSauvegarde, setSansSauvegarde] = useState(false);
  const location = useLocation();
  useEffect(() => { if (location.hash === '#fin-annee') document.getElementById('fin-annee')?.scrollIntoView(); }, [location.hash]);
  const supprimables = anneesSupprimables(u, classes).sort();
  const aFaire = anneesASupprimer(supprimables);
  const sauvegardeOk = sauvegardeRecente(derniere) || sansSauvegarde;
  const mesClasses = (a) => classes.filter((c) => c.anneeScolaire === a && (u.role === 'admin' || c.enseignantId === u.id));
  const elevesExportables = eleves.filter((e) => peutExporter(u, classes.find((c) => c.id === e.classeId))).sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));

  return (
    <div style={{ maxWidth: 860 }}>
      <TitrePage icone="confidentialite" couleur="bleu">Données et confidentialité</TitrePage>
      <h2>Données stockées par élève</h2>
      <div className="defile-x"><table className="tableau">
        <thead><tr><th>Donnée</th><th>Finalité</th></tr></thead>
        <tbody>{DONNEES_STOCKEES.map((d) => <tr key={d.donnee}><td>{d.donnee}</td><td>{d.finalite}</td></tr>)}</tbody>
      </table></div>
      <p className="muet">Finalité générale : évaluation pédagogique en EPS. Ne sont jamais stockés : adresse, téléphone, responsables légaux, motifs médicaux.</p>
      <h2>Durée de conservation</h2>
      <p>Les données d’une année scolaire sont archivées (lecture seule) à la fin de l’année, le temps de reporter les notes dans le logiciel officiel, puis supprimées au plus tard le 15 août qui suit la fin de l’année scolaire, sauf obligation contraire de l’établissement. À partir du 1er juin, un bandeau le rappelle. Les saisies des tablettes sont effacées à la fin de chaque séance. Les journaux d’actions sont conservés avec les données qu’ils concernent.</p>
      <div className="message info petit">Dans cette version de démonstration, toutes les données restent dans ce navigateur.</div>
      {erreur && <div className="message erreur">{erreur}</div>}
      {message && <div className="message ok">{message}</div>}

      {u.role !== 'consultation' && (
        <>
          <h2>Archiver l’année</h2>
          <div className="carte ligne">
            <select aria-label="Année à archiver" value={anneeArchive} onChange={(e) => setAnneeArchive(e.target.value)} style={{ flex: 1, minWidth: 180 }}>
              <option value="">Choisir une année…</option>{annees.map((a) => <option key={a}>{a}</option>)}
            </select>
            <button type="button" className="btn" disabled={!anneeArchive || enCours} onClick={() => executer(async () => { const n = await archiverAnnee(anneeArchive); setMessage(`${n} classe(s) archivée(s) pour ${anneeArchive}.`); })}>Archiver mes classes</button>
          </div>
        </>
      )}

      {u.role !== 'consultation' && (
        <>
          <h2>Exporter les données d’un élève (droit d’accès)</h2>
          <div className="carte ligne">
            <select aria-label="Élève" value={eleveId} onChange={(e) => setEleveId(e.target.value)} style={{ flex: 1, minWidth: 200 }}>
              <option value="">Choisir un élève…</option>
              {elevesExportables.map((e) => <option key={e.id} value={e.id}>{e.nom} {e.prenom} ({classes.find((c) => c.id === e.classeId)?.nom})</option>)}
            </select>
            <button type="button" className="btn" disabled={!eleveId} onClick={() => executer(async () => { const d = await donneesEleve(eleveId); await telechargerJson(`donnees_${d.eleve.nom}_${d.eleve.prenom}`, d); })}>Télécharger (JSON)</button>
          </div>
        </>
      )}

      {u.role !== 'consultation' && (
        <>
          <h2 id="fin-annee" style={{ scrollMarginTop: 90 }}>Fin d’année : supprimer les données</h2>
          <div className="carte pile" style={{ borderColor: 'var(--rouge)' }}>
            <p style={{ margin: 0 }}>Au plus tard le <strong>15 août</strong> qui suit la fin de l’année scolaire, une fois les notes reportées dans le logiciel officiel, supprimez les données de l’année. {u.role === 'admin' ? 'Vous supprimez toutes les classes de l’année.' : 'Vous supprimez vos classes ; celles qu’un collègue partage avec vous restent.'}</p>
            {aFaire.length > 0 && (
              <div className={`message ${aFaire.some((a) => a.depassee) ? 'erreur' : 'alerte'}`} style={{ margin: 0 }}>
                {aFaire.map((a) => <div key={a.anneeScolaire}>{a.anneeScolaire} : à supprimer avant le {dateLongue(a.echeance)}{a.depassee ? ' (date dépassée)' : ''}.</div>)}
              </div>
            )}
            <h3 style={{ margin: '6px 0 0' }}>1. Sauvegarder</h3>
            <p className="petit muet" style={{ margin: 0 }}>Gardez une sauvegarde protégée par un mot de passe, rangée dans un espace validé par l’établissement, le temps nécessaire (réclamation, conseil de classe). Supprimez-la ensuite elle aussi.</p>
            <Sauvegarde ouvert titre="💾 Sauvegarder mes données avant la suppression" apresSauvegarde={setDerniere} />
            <p className={`petit ${sauvegardeRecente(derniere) ? '' : 'muet'}`} style={{ margin: 0, color: sauvegardeRecente(derniere) ? 'var(--vert)' : undefined }}>
              {avecIcone(sauvegardeRecente(derniere) ? '✓ Sauvegarde faite il y a moins de 24 h.' : 'Aucune sauvegarde depuis moins de 24 h sur cet appareil.')}
            </p>
            {sauvegardeAuto && <p className="petit" style={{ margin: 0 }} data-auto-fin-annee>La sauvegarde automatique ne suffit pas ici : elle suivra la suppression. Pensez aussi à effacer le fichier « precedente » de son dossier.</p>}
            <h3 style={{ margin: '6px 0 0' }}>2. Supprimer</h3>
            <p className="petit" style={{ margin: 0 }}>Supprime définitivement les classes, élèves, groupes, séances, présences, évaluations, observations et résultats de l’année choisie, ainsi que la copie gardée pour annuler une restauration. L’action est inscrite au journal.</p>
            <select aria-label="Année à supprimer" value={anneeSuppr} onChange={(e) => { setAnneeSuppr(e.target.value); setConfirmation(''); }}>
              <option value="">Choisir une année…</option>
              {supprimables.map((a) => <option key={a} value={a}>{a} · {mesClasses(a).length} classe(s) · avant le {echeanceSuppression(a) ? dateLongue(echeanceSuppression(a)) : '?'}</option>)}
            </select>
            {anneeSuppr && !sauvegardeRecente(derniere) && (
              <label className="ligne petit" style={{ gap: 8 }}><input type="checkbox" checked={sansSauvegarde} onChange={(e) => setSansSauvegarde(e.target.checked)} /> Supprimer sans nouvelle sauvegarde (j’en ai déjà une, ou les notes sont reportées et je n’en ai plus besoin)</label>
            )}
            {anneeSuppr && sauvegardeOk && (
              <label className="champ"><span>Classes concernées : {mesClasses(anneeSuppr).map((c) => c.nom).join(', ')}. Pour confirmer, saisissez « {anneeSuppr} »</span><input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></label>
            )}
            <button type="button" className="btn danger" disabled={!anneeSuppr || !sauvegardeOk || confirmation !== anneeSuppr || enCours} onClick={() => {
              if (!window.confirm(`Dernière confirmation : supprimer définitivement les données ${anneeSuppr} ?`)) return;
              executer(async () => { const r = await supprimerAnnee(anneeSuppr); setMessage(`Données ${anneeSuppr} supprimées : ${r.classes} classe(s), ${r.eleves} élève(s).`); setAnneeSuppr(''); setConfirmation(''); setSansSauvegarde(false); window.scrollTo(0, 0); });
            }}><Icone nom="supprimer" /> Supprimer définitivement</button>
          </div>
        </>
      )}
    </div>
  );
}
