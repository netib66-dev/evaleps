import AvertissementDemo, { enDemo } from '../../composants/AvertissementDemo.jsx';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useListe, useUtilisateur, useAction } from '../../outils/useDonnees.js';
import { creer, creerPlusieurs, modifier, lister } from '../../../lib/accesDonnees.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { decoderOctets, detecterSeparateur, analyserCsv, proposerCorrespondance, lireEleves, abregerNoms, classesDuFichier, planifierImport, normaliser, CHAMPS_IMPORT } from '../../../lib/importCsv.js';
import { anneeCourante } from './ListeClasses.jsx';
import { TitrePage } from '../../composants/Icone.jsx';

const NOMS_SEP = { ';': 'point-virgule', ',': 'virgule', '\t': 'tabulation' };

export default function ImportEleves() {
  const u = useUtilisateur();
  const [params] = useSearchParams();
  const { donnees: toutes } = useListe('Classe', { archivee: false });
  const { donnees: etablissements } = useListe('Etablissement');
  const classes = toutes.filter((c) => peutEcrireClasse(u, c));
  const [etape, setEtape] = useState(1);
  const [fichier, setFichier] = useState(null);
  const [fictifsConfirmes, setFictifsConfirmes] = useState(false);
  const [correspondance, setCorrespondance] = useState({});
  const [classeCible, setClasseCible] = useState(params.get('classe') || '');
  const [choixClasses, setChoixClasses] = useState({ mode: 'toutes', seule: '' });
  const [bilan, setBilan] = useState(null);
  const [initiale, setInitiale] = useState(() => { try { return localStorage.getItem('evaleps:import:initiale') !== '0'; } catch { return true; } });
  const changerInitiale = (v) => { setInitiale(v); try { localStorage.setItem('evaleps:import:initiale', v ? '1' : '0'); } catch { /* sans stockage */ } };
  const { erreur, executer, enCours, setErreur } = useAction();

  const lire = async (f) => {
    setErreur(null);
    if (!f) return;
    if (!/\.(csv|txt)$/i.test(f.name)) { setErreur('Choisissez un fichier .csv ou .txt'); return; }
    const { texte, encodage } = decoderOctets(await f.arrayBuffer());
    const separateur = detecterSeparateur(texte);
    const lignes = analyserCsv(texte, separateur);
    if (lignes.length < 2) { setErreur('Le fichier ne contient pas de ligne d’élève.'); return; }
    setFichier({ nom: f.name, encodage, separateur, entetes: lignes[0], donnees: lignes.slice(1) });
    setCorrespondance(proposerCorrespondance(lignes[0]));
    setEtape(2);
  };

  const nomClasseCible = classes.find((c) => c.id === classeCible)?.nom || '';
  const analyse = useMemo(() => {
    if (!fichier) return null;
    const a = lireEleves(fichier.donnees, correspondance, correspondance.classe >= 0 ? '' : nomClasseCible);
    return initiale ? { ...a, eleves: abregerNoms(a.eleves) } : a;
  }, [fichier, correspondance, nomClasseCible, initiale]);
  const classesFichier = analyse ? classesDuFichier(analyse.eleves) : [];
  const existe = (n) => classes.some((c) => normaliser(c.nom) === normaliser(n));
  const manquantes = classesFichier.filter((n) => !existe(n));
  const elevesRetenus = analyse ? analyse.eleves.filter((e) => (choixClasses.mode === 'seule' ? e.classe === choixClasses.seule : true)) : [];

  const valider = () => executer(async () => {
    const liste = [...classes];
    if (correspondance.classe >= 0 && choixClasses.mode === 'toutes') {
      for (const nom of manquantes) {
        liste.push(await creer('Classe', { nom, niveau: 'autre', anneeScolaire: anneeCourante(), etablissementId: etablissements[0]?.id || '', enseignantId: u.id, partageModificationIds: [], partageLectureIds: [], archivee: false }));
      }
    }
    const idsClasses = new Set(liste.map((c) => c.id));
    const existants = (await lister('Eleve')).filter((e) => idsClasses.has(e.classeId));
    const plan = planifierImport(elevesRetenus, liste, existants);
    if (plan.aCreer.length) await creerPlusieurs('Eleve', plan.aCreer.map((d) => ({ ...d, aptitude: 'apte', actif: true, groupeId: '' })));
    for (const m of plan.aMettreAJour) await modifier('Eleve', m.id, { ...m.donnees, actif: true });
    setBilan({ crees: plan.aCreer.length, majs: plan.aMettreAJour.length, ignores: plan.ignores.length + (analyse?.anomalies.length || 0), details: plan.ignores });
    setEtape(5);
  });

  if (u.role !== 'enseignant') return <div className="vide">L’import d’élèves est réservé aux enseignants.</div>;

  return (
    <div style={{ maxWidth: 900 }}>
      <TitrePage icone="importer" couleur="bleu">Importer des élèves</TitrePage>
      <AvertissementDemo />
      <ol className="ligne petit muet" style={{ listStyle: 'none', padding: 0, gap: 14 }}>
        {['Fichier', 'Colonnes', 'Aperçu', 'Validation'].map((t, i) => <li key={t} style={{ fontWeight: etape === i + 1 ? 800 : 400, color: etape === i + 1 ? 'var(--bleu)' : undefined }}>{i + 1}. {t}</li>)}
      </ol>
      {erreur && <div className="message erreur">{erreur}</div>}

      {etape === 1 && (
        <div className="carte">
          <p>Choisissez l’export de l’établissement (Pronote, SIECLE…) tel quel, au format .csv ou .txt. Séparateur et encodage sont détectés automatiquement.</p>
          <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={(e) => lire(e.target.files[0])} aria-label="Fichier d’élèves" />
          <p className="muet petit">Seules les colonnes utiles sont importées : nom, prénom, classe, sexe, identifiant. Adresses, téléphones et responsables légaux ne sont jamais stockés.</p>
        </div>
      )}

      {etape === 2 && fichier && (
        <div className="carte">
          <p className="muet">{fichier.nom} · {fichier.donnees.length} lignes · séparateur {NOMS_SEP[fichier.separateur]} · encodage {fichier.encodage}</p>
          {CHAMPS_IMPORT.map((ch) => (
            <label className="champ" key={ch.cle}><span>{ch.libelle}</span>
              <select value={correspondance[ch.cle] ?? -1} onChange={(e) => setCorrespondance({ ...correspondance, [ch.cle]: Number(e.target.value) })}>
                <option value={-1}>— Colonne ignorée —</option>
                {fichier.entetes.map((h, i) => <option key={i} value={i}>{h || `Colonne ${i + 1}`}</option>)}
              </select>
            </label>
          ))}
          {correspondance.classe < 0 && (
            <label className="champ"><span>Classe de destination (aucune colonne classe)</span>
              <select required value={classeCible} onChange={(e) => setClasseCible(e.target.value)}>
                <option value="">Choisir…</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.anneeScolaire})</option>)}
              </select>
            </label>
          )}
          <div className="ligne">
            <button type="button" className="btn" onClick={() => setEtape(1)}>Retour</button>
            <button type="button" className="btn principal-btn" disabled={correspondance.nom < 0 || (correspondance.classe < 0 && !classeCible)} onClick={() => setEtape(3)}>Aperçu</button>
          </div>
        </div>
      )}

      {etape === 3 && analyse && (
        <div>
          <div className="message info">{analyse.eleves.length} élève(s) détecté(s){classesFichier.length > 1 ? ` dans ${classesFichier.length} classes` : ''}.</div>
          {analyse.anomalies.length > 0 && (
            <div className="message alerte">
              {analyse.anomalies.length} anomalie(s) :
              <ul style={{ margin: '6px 0 0' }}>{analyse.anomalies.slice(0, 8).map((a) => <li key={a.ligne}>{a.message}</li>)}</ul>
            </div>
          )}
          {correspondance.classe >= 0 && manquantes.length > 0 && <div className="message alerte">Classe(s) inconnue(s) : {manquantes.join(', ')}</div>}
          {correspondance.classe >= 0 && classesFichier.length > 0 && (
            <div className="carte">
              <label className="case"><input type="radio" style={{ width: 24, height: 24 }} checked={choixClasses.mode === 'toutes'} onChange={() => setChoixClasses({ ...choixClasses, mode: 'toutes' })} />
                Importer toutes les classes{manquantes.length ? ' et créer les classes manquantes' : ''}</label>
              <label className="case"><input type="radio" style={{ width: 24, height: 24 }} checked={choixClasses.mode === 'seule'} onChange={() => setChoixClasses({ mode: 'seule', seule: choixClasses.seule || classesFichier.find(existe) || classesFichier[0] })} />
                Importer une seule classe</label>
              {choixClasses.mode === 'seule' && (
                <select value={choixClasses.seule} onChange={(e) => setChoixClasses({ ...choixClasses, seule: e.target.value })}>
                  {classesFichier.map((n) => <option key={n} value={n}>{n}{existe(n) ? '' : ' (inconnue : élèves ignorés)'}</option>)}
                </select>
              )}
            </div>
          )}
          <label className="case carte" style={{ margin: '0 0 10px' }} data-initiale>
            <input type="checkbox" style={{ width: 24, height: 24 }} checked={initiale} onChange={(e) => changerInitiale(e.target.checked)} />
            <span><strong>Ne garder que l’initiale du nom</strong> (« Martin » → « M. »)<br /><span className="petit muet">Le nom complet n’est jamais enregistré. Même prénom et même initiale dans une classe : des lettres sont ajoutées (« Ma. », « Mo. »). Un élève déjà importé est reconnu et son nom raccourci.</span></span>
          </label>
          <div className="defile-x">
            <table className="tableau">
              <thead><tr><th>Ligne</th><th>Nom</th><th>Prénom</th><th>Classe</th><th>Sexe</th><th>Identifiant</th></tr></thead>
              <tbody>{analyse.eleves.slice(0, 10).map((e) => <tr key={e.ligne}><td>{e.ligne}</td><td>{e.nom}</td><td>{e.prenom}</td><td>{e.classe}</td><td>{e.sexe === 'non_renseigne' ? '—' : e.sexe}</td><td>{e.idExterne}</td></tr>)}</tbody>
            </table>
          </div>
          {enDemo() && (
            <label className="case message alerte" data-confirmer-fictifs>
              <input type="checkbox" checked={fictifsConfirmes} onChange={(e) => setFictifsConfirmes(e.target.checked)} />
              <span><strong>Ce fichier ne contient que des élèves fictifs.</strong> (Démonstration : aucune vraie donnée d’élève.)</span>
            </label>
          )}
          <div className="actions-bas">
            <button type="button" className="btn" onClick={() => setEtape(2)}>Retour</button>
            <button type="button" className="btn vert" disabled={enCours || !elevesRetenus.length || (enDemo() && !fictifsConfirmes)} onClick={valider}>Importer {elevesRetenus.length} élève(s)</button>
          </div>
        </div>
      )}

      {etape === 5 && bilan && (
        <div className="carte">
          <h2 style={{ marginTop: 0 }}>Import terminé</h2>
          <div className="grille">
            <div className="stat"><div className="valeur">{bilan.crees}</div>créés</div>
            <div className="stat"><div className="valeur">{bilan.majs}</div>mis à jour</div>
            <div className="stat"><div className="valeur">{bilan.ignores}</div>ignorés</div>
          </div>
          {bilan.details.length > 0 && <ul className="petit">{bilan.details.slice(0, 10).map((d) => <li key={d.ligne}>{d.nom} {d.prenom} : {d.raison}</li>)}</ul>}
          <div className="ligne"><Link className="btn principal-btn" to={classeCible ? `/classes/${classeCible}` : '/classes'}>Voir les classes</Link></div>
        </div>
      )}
    </div>
  );
}
