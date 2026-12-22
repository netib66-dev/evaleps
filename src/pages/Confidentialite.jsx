import { useState } from 'react';
import { useListe, useUtilisateur, useAction } from '../outils/useDonnees.js';
import { DONNEES_STOCKEES, archiverAnnee, supprimerAnnee, donneesEleve } from '../../lib/serviceConfidentialite.js';
import { telechargerJson } from '../../lib/exports.js';
import { peutExporter } from '../../lib/droits.js';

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
  const elevesExportables = eleves.filter((e) => peutExporter(u, classes.find((c) => c.id === e.classeId))).sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));

  return (
    <div style={{ maxWidth: 860 }}>
      <h1>Données et confidentialité</h1>
      <h2>Données stockées par élève</h2>
      <div className="defile-x"><table className="tableau">
        <thead><tr><th>Donnée</th><th>Finalité</th></tr></thead>
        <tbody>{DONNEES_STOCKEES.map((d) => <tr key={d.donnee}><td>{d.donnee}</td><td>{d.finalite}</td></tr>)}</tbody>
      </table></div>
      <p className="muet">Finalité générale : évaluation pédagogique en EPS. Ne sont jamais stockés : adresse, téléphone, responsables légaux, motifs médicaux.</p>
      <h2>Durée de conservation</h2>
      <p>Les données d’une année scolaire sont archivées (lecture seule) à la fin de l’année, le temps de reporter les notes dans le logiciel officiel, puis supprimées par l’administrateur au plus tard le 31 août qui suit la fin de l’année scolaire, sauf obligation contraire de l’établissement. Les saisies des tablettes sont effacées à la fin de chaque séance. Les journaux d’actions sont conservés avec les données qu’ils concernent.</p>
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
            <button type="button" className="btn" disabled={!eleveId} onClick={() => executer(async () => { const d = await donneesEleve(eleveId); telechargerJson(`donnees_${d.eleve.nom}_${d.eleve.prenom}`, d); })}>Télécharger (JSON)</button>
          </div>
        </>
      )}

      {u.role === 'admin' && (
        <>
          <h2>Supprimer les données d’une année</h2>
          <div className="carte" style={{ borderColor: 'var(--rouge)' }}>
            <p>Supprime définitivement les classes, élèves, séances, présences, évaluations, observations et résultats de l’année choisie.</p>
            <select aria-label="Année à supprimer" value={anneeSuppr} onChange={(e) => { setAnneeSuppr(e.target.value); setConfirmation(''); }}>
              <option value="">Choisir une année…</option>{annees.map((a) => <option key={a}>{a}</option>)}
            </select>
            {anneeSuppr && (
              <label className="champ" style={{ marginTop: 10 }}><span>Pour confirmer, saisissez « {anneeSuppr} »</span><input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} /></label>
            )}
            <button type="button" className="btn danger" disabled={!anneeSuppr || confirmation !== anneeSuppr || enCours} onClick={() => {
              if (!window.confirm(`Dernière confirmation : supprimer définitivement toutes les données ${anneeSuppr} ?`)) return;
              executer(async () => { const r = await supprimerAnnee(anneeSuppr); setMessage(`Supprimé : ${r.classes} classe(s), ${r.eleves} élève(s).`); setAnneeSuppr(''); setConfirmation(''); });
            }}>Supprimer définitivement</button>
          </div>
        </>
      )}
    </div>
  );
}
