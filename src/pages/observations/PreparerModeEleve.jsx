import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as modeEleve from '../../../lib/modeEleve.js';
import { importerSaisiesEleves, exclureTablette } from '../../../lib/serviceResultats.js';
import { peutEcrireClasse } from '../../../lib/droits.js';
import { useEnregistrement, useListe, useUtilisateur, useAction } from '../../outils/useDonnees.js';
import { envoyerFichier, lireFichierTexte, nomFichier } from '../../outils/fichiers.js';
import QrSeance from './QrSeance.jsx';
import ScannerQr from './ScannerQr.jsx';
import PanneauDirect from './PanneauDirect.jsx';
import * as sd from '../../../lib/synchroDirect.js';
import Icone from '../../composants/Icone.jsx';
import { adressePourSeance } from '../../outils/adresse.js';

export default function PreparerModeEleve() {
  const { id } = useParams();
  const u = useUtilisateur();
  const { donnee: ev, chargement } = useEnregistrement('Evaluation', id);
  const { donnee: classe } = useEnregistrement('Classe', ev?.classeId);
  const classeId = ev?.classeId || '-';
  const { donnees: eleves } = useListe('Eleve', { classeId });
  const { donnees: observations } = useListe('Observation', { evaluationId: id });
  const { erreur, executer } = useAction();
  const [code, setCode] = useState('');
  const [info, setInfo] = useState(null);
  const [plan, setPlan] = useState(null);
  const [exclues, setExclues] = useState([]);
  const [qr, setQr] = useState(null);
  const [scan, setScan] = useState(null); // { assembleur, lots: [...] }
  const [direct, setDirect] = useState(() => !!sd.seanceDirecte(id));
  const config = sd.lireConfig();

  const nom = (eid) => modeEleve.nomObservateur(eid, eleves) || 'Élève inconnu';

  // Saisies d'élèves déjà importées, regroupées par tablette et observateur.
  const importees = useMemo(() => {
    const m = new Map();
    for (const o of observations.filter((x) => x.tabletteId)) {
      const k = `${o.tabletteId}|${o.observateurEleveId}`;
      if (!m.has(k)) m.set(k, { tabletteId: o.tabletteId, observateurEleveId: o.observateurEleveId, nombre: 0, douteuses: 0 });
      const g = m.get(k); g.nombre += 1; if (o.douteuse) g.douteuses += 1;
    }
    return [...m.values()];
  }, [observations]);
  const observateursEnDouble = useMemo(() => {
    const t = new Map();
    for (const g of importees) for (const id of modeEleve.idsObservateur(g.observateurEleveId)) { if (!t.has(id)) t.set(id, new Set()); t.get(id).add(g.tabletteId); }
    return new Set([...t].filter(([, s]) => s.size > 1).map(([k]) => k));
  }, [importees]);

  if (chargement) return null;
  if (!ev) return <div className="vide">Évaluation introuvable.</div>;
  const ecriture = classe && peutEcrireClasse(u, classe) && u.role !== 'consultation';
  if (!ecriture) return <div className="message alerte">Vous ne pouvez pas modifier cette évaluation.</div>;
  const enCours = ev.statut === 'en_cours';
  const elevesActifs = eleves.filter((e) => e.actif !== false);
  const numTablette = (tid) => {
    const ids = [...new Set(importees.map((g) => g.tabletteId))];
    return `Tablette ${ids.indexOf(tid) + 1}`;
  };

  const paquet = () => {
    if (!modeEleve.codeValide(code)) throw new Error('Choisissez un code de 4 chiffres : il vous permettra de reprendre la main sur la tablette.');
    return (async () => {
      let infos = null;
      if (config) {
        try {
          infos = sd.infosTablette(await sd.ouvrirSeance(config, ev.id));
          setDirect(true);
        } catch (e) {
          setInfo(`Synchronisation wifi indisponible (${e.message}). La séance fonctionne quand même : récupérez les saisies par QR code ou fichier.`);
        }
      }
      return modeEleve.creerPaquet({ evaluation: ev, classe, eleves: elevesActifs, code, direct: infos });
    })();
  };
  const lancerIci = () => executer(async () => { modeEleve.demarrer(await paquet(), { surCetAppareil: true }); });
  const envoyerSeance = () => executer(async () => {
    const mode = await envoyerFichier(nomFichier('seance', classe.nom, ev.nom), await paquet(), 'Séance ÉvalEPS');
    setInfo(mode === 'partage' ? 'Fichier de séance envoyé.' : 'Fichier de séance téléchargé. Transmettez-le aux tablettes (AirDrop, ENT, e-mail, clé USB…).');
  });

  const afficherQr = () => executer(async () => {
    const adresse = await modeEleve.adresseSeance(await paquet(), adressePourSeance());
    if (adresse.length > modeEleve.TAILLE_MAX_QR) throw new Error('Trop d’élèves ou de critères pour un QR code lisible : utilisez le fichier de séance.');
    setQr(adresse);
  });

  const preparerPlan = (fichiers) => {
    const p = modeEleve.planifierImport(fichiers, { evaluation: ev, eleves, observations });
    setPlan(p);
    setExclues(p.alertes.flatMap((a) => a.tablettes.slice(1)));
  };
  const choisirFichiers = (liste) => executer(async () => {
    const fichiers = [];
    for (const f of liste) fichiers.push(modeEleve.lireFichierSaisies(await lireFichierTexte(f)));
    preparerPlan(fichiers);
  });

  const commencerScan = () => { setPlan(null); setScan({ assembleur: modeEleve.creerAssembleur(), lots: [], message: null }); };
  const lireQr = async (texte) => {
    const a = scan?.assembleur;
    if (!a) return;
    try {
      const r = await a.ajouter(texte);
      const nom = r.fichier ? (r.fichier.tablette?.nom || 'Tablette sans nom') : null;
      setScan((s) => ({ ...s, lots: a.etat(), message: { type: 'ok', texte: r.fichier ? `${nom} : ${r.fichier.saisies.length} saisie${r.fichier.saisies.length > 1 ? 's' : ''} reçue${r.fichier.saisies.length > 1 ? 's' : ''} ✓` : `QR code ${r.recues} sur ${r.total} reçu, scannez le suivant` } }));
    } catch (e) { setScan((s) => ({ ...s, message: { type: 'erreur', texte: e.message } })); }
  };
  const terminerScan = () => {
    const fichiers = scan.lots.filter((l) => l.fichier).map((l) => l.fichier);
    setScan(null);
    if (fichiers.length) preparerPlan(fichiers);
  };
  const importer = () => executer(async () => {
    const n = await importerSaisiesEleves(ev.id, plan, { tablettesExclues: exclues });
    setInfo(`${plan.aEcrire.length} saisie${plan.aEcrire.length > 1 ? 's' : ''} importée${plan.aEcrire.length > 1 ? 's' : ''} (${n} élève${n > 1 ? 's' : ''} recalculé${n > 1 ? 's' : ''}).`);
    setPlan(null);
  });

  return (
    <div className="pile">
      <Link to={`/observations/${ev.id}`}>‹ Retour à l’observation</Link>
      <h1>Mode élève · {classe?.nom}</h1>
      <p className="muet">Les élèves saisissent leurs observations sur une tablette, sans connexion ni compte. Ils ne voient ni les notes, ni les bilans, ni les autres classes.</p>
      {!enCours && <div className="message alerte">L’évaluation doit être « En cours » pour lancer le mode élève.</div>}
      {info && <div className="message ok">{info}</div>}
      {erreur && <div className="message erreur">{erreur}</div>}

      <section className="carte pile">
        <h2 style={{ marginTop: 0 }}>1. Lancer la séance</h2>
        <label className="champ"><span>Votre code enseignant (4 chiffres)</span>
          <input type="password" inputMode="numeric" maxLength={4} autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ maxWidth: 200, fontSize: '1.4rem', letterSpacing: 10 }} />
        </label>
        <p className="petit muet" style={{ margin: 0 }}>Ce code sert à reprendre la main sur la tablette. Il n’est jamais montré aux élèves.</p>
        <button type="button" className="btn principal-btn plein" disabled={!enCours} onClick={lancerIci}><Icone nom="appareil" /> Sur cet appareil (je le passe aux élèves)</button>
        <button type="button" className="btn plein" disabled={!enCours} onClick={afficherQr}><Icone nom="qr" /> QR code pour les tablettes</button>
        <button type="button" className="btn plein" disabled={!enCours} onClick={envoyerSeance}><Icone nom="envoyer" /> Fichier de séance pour d’autres tablettes</button>
        <details className="petit">
          <summary style={{ cursor: 'pointer', minHeight: 32 }}>Comment préparer d’autres tablettes ?</summary>
          <ol style={{ paddingLeft: 20 }}>
            <li><strong>QR code</strong> : affichez-le et scannez-le avec l’appareil photo de chaque tablette. ÉvalEPS s’ouvre directement en mode élève.</li>
            <li>Ou <strong>fichier</strong> : envoyez-le aux tablettes (AirDrop, ENT, e-mail, clé USB…), puis sur chaque tablette touchez <strong>« Je suis élève »</strong> et choisissez le fichier.</li>
            <li>Chaque élève touche son nom, puis observe ses camarades.</li>
            <li>À la fin, touchez <strong><Icone nom="verrou" /> Enseignant</strong>, tapez votre code, puis <strong>« Montrer le QR code des saisies »</strong> et scannez-le ici (ou envoyez le fichier).</li>
          </ol>
        </details>
      </section>

      {direct && <PanneauDirect key={ev.id} ev={ev} eleves={eleves} observations={observations} nom={nom} fermee={() => { setDirect(false); setInfo('Séance fermée : les données ont été effacées du serveur.'); }} />}
      {!config && <p className="petit muet" style={{ margin: 0 }}><Icone nom="wifi" /> Astuce : avec le wifi, les saisies peuvent arriver toutes seules. Activez la synchronisation dans <Link to="/compte">Mon compte</Link>.</p>}

      <section className="carte pile">
        <h2 style={{ marginTop: 0 }}>{direct ? 'Sans wifi : récupérer' : '2. Récupérer'} les saisies des tablettes</h2>
        {!scan && <button type="button" className="btn principal-btn plein" onClick={commencerScan}><Icone nom="camera" /> Scanner les QR codes des tablettes</button>}
        {scan && (
          <div className="pile">
            <p className="petit muet" style={{ margin: 0 }}>Sur chaque tablette : <Icone nom="verrou" /> Enseignant → code → « Montrer le QR code des saisies ». Visez le QR code avec la caméra.</p>
            <ScannerQr lire={lireQr} />
            {scan.message && <div className={`message ${scan.message.type === 'ok' ? 'ok' : 'erreur'}`} role="status">{scan.message.texte}</div>}
            {scan.lots.length > 0 && (
              <ul className="liste">
                {scan.lots.map((l) => (
                  <li key={l.lot} className="element" style={{ cursor: 'default' }}>
                    <span style={{ flex: 1 }}><strong>{l.fichier ? (l.fichier.tablette?.nom || 'Tablette sans nom') : 'Tablette en cours'}</strong><br />
                      <span className="petit muet">{l.fichier ? `${l.fichier.saisies.length} saisies` : `QR code ${l.recues} sur ${l.total}`}</span></span>
                    <span className={`badge ${l.fichier ? 'vert' : 'orange'}`}>{l.fichier ? 'Complet' : 'Incomplet'}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="ligne">
              <button type="button" className="btn principal-btn" disabled={!scan.lots.some((l) => l.fichier)} onClick={terminerScan}>Terminer le scan ({scan.lots.filter((l) => l.fichier).length} tablette{scan.lots.filter((l) => l.fichier).length > 1 ? 's' : ''})</button>
              <button type="button" className="btn" onClick={() => setScan(null)}>Annuler</button>
            </div>
          </div>
        )}
        <label className="btn plein" style={{ cursor: 'pointer' }}>
          <Icone nom="importer" /> Choisir les fichiers de saisies
          <input type="file" accept=".json,application/json" multiple hidden onChange={(e) => { choisirFichiers([...e.target.files]); e.target.value = ''; }} />
        </label>
        {plan && (
          <div className="pile">
            <div className="message info">
              {plan.aEcrire.length} saisie{plan.aEcrire.length > 1 ? 's' : ''} à importer
              {plan.ignorees > 0 && ` · ${plan.ignorees} plus ancienne${plan.ignorees > 1 ? 's' : ''} que vos données (ignorée${plan.ignorees > 1 ? 's' : ''})`}
              {plan.inconnues > 0 && ` · ${plan.inconnues} pour un élève ou un critère inconnu (ignorée${plan.inconnues > 1 ? 's' : ''})`}
              {plan.autreEvaluation > 0 && ` · ${plan.autreEvaluation} d’une autre évaluation (ignorée${plan.autreEvaluation > 1 ? 's' : ''})`}
            </div>
            {plan.alertes.map((a) => (
              <div key={a.observateurEleveId} className="message alerte"><Icone nom="alerte" /> {nom(a.observateurEleveId)} a été choisi sur {a.tablettes.length} tablettes. Vérifiez et excluez la mauvaise.</div>
            ))}
            <ul className="liste">
              {plan.observateurs.map((o) => (
                <li key={`${o.tabletteId}|${o.observateurEleveId}`} style={{ padding: '8px 14px' }}>
                  <label className="case" style={{ justifyContent: 'space-between' }}>
                    <span><strong>{nom(o.observateurEleveId)}</strong><br /><span className="petit muet">{o.tabletteNom || 'Tablette sans nom'} · {o.nombre} saisie{o.nombre > 1 ? 's' : ''}</span></span>
                    <span className="ligne petit" style={{ gap: 6 }}>
                      <input type="checkbox" checked={exclues.includes(o.tabletteId)} onChange={(e) => setExclues(e.target.checked ? [...exclues, o.tabletteId] : exclues.filter((t) => t !== o.tabletteId))} />Exclure
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="ligne">
              <button type="button" className="btn principal-btn" disabled={!plan.aEcrire.length} onClick={importer}>Importer</button>
              <button type="button" className="btn" onClick={() => setPlan(null)}>Annuler</button>
            </div>
          </div>
        )}
      </section>

      <section>
        <h2>Saisies des élèves déjà intégrées</h2>
        {importees.length === 0 && <div className="vide">Aucune saisie d’élève pour cette évaluation.</div>}
        {importees.length > 0 && (
          <ul className="liste">
            {importees.map((g) => {
              const exclue = g.douteuses === g.nombre;
              return (
                <li key={`${g.tabletteId}|${g.observateurEleveId}`}>
                  <div className="element" style={{ cursor: 'default' }}>
                    <span style={{ flex: 1 }}>
                      <strong>{nom(g.observateurEleveId)}</strong>{modeEleve.idsObservateur(g.observateurEleveId).some((id) => observateursEnDouble.has(id)) && <span className="badge orange" style={{ marginLeft: 6 }}>Nom sur plusieurs tablettes</span>}
                      <br /><span className="petit muet">{numTablette(g.tabletteId)} · {g.nombre} saisie{g.nombre > 1 ? 's' : ''}{exclue ? ' · exclues du calcul' : ''}</span>
                    </span>
                    <button type="button" className={`btn ${exclue ? '' : 'danger'}`} onClick={() => executer(() => exclureTablette(ev.id, g.tabletteId, !exclue))}>{exclue ? 'Réintégrer' : 'Exclure la tablette'}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="petit muet">Exclure une tablette garde ses saisies visibles (marquées douteuses) mais elles ne comptent plus dans les notes.</p>
      </section>
      {qr && <QrSeance adresse={qr} titre={`${classe?.nom} · ${ev.nom}`} fermer={() => setQr(null)} />}
    </div>
  );
}
