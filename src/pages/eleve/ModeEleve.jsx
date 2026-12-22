import { useMemo, useRef, useState } from 'react';
import * as modeEleve from '../../../lib/modeEleve.js';
import * as donnees from '../../../lib/accesDonnees.js';
import { importerSaisiesEleves } from '../../../lib/serviceResultats.js';
import { criteresDeCopie, avancementSaisie, estGardienTitulaire } from '../../../lib/bareme.js';
import { DetailEcart, LigneEfficacite, suffixeSaisie } from '../../composants/Ecart.jsx';
import { useModeEleve } from '../../outils/useModeEleve.js';
import { useSynchroTablette } from '../../outils/useSynchroTablette.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { useToast } from '../../outils/useDonnees.js';
import { envoyerFichier, nomFichier } from '../../outils/fichiers.js';
import ControleSaisie from '../observations/ControleSaisie.jsx';
import Toast from '../../composants/Toast.jsx';
import CodeQr from '../../composants/CodeQr.jsx';
import Match from '../observations/Match.jsx';
import Icone from '../../composants/Icone.jsx';

const nomComplet = (e) => (e ? `${e.prenom} ${e.nom}` : '');
// Élève en cours d'observation : gardé si la page est rechargée (tablette mise en veille, onglet rouvert).
const CLE_CAMARADE = 'evaleps:eleve:camarade:v1';
const lireCamarade = () => { try { return sessionStorage.getItem(CLE_CAMARADE); } catch { return null; } };
// Observation d'un match (fiche à compteurs) : gardée si la page est rechargée.
const CLE_MATCH = 'evaleps:eleve:match:v1';
const lireMatch = () => { try { return sessionStorage.getItem(CLE_MATCH) === '1'; } catch { return false; } };

export default function ModeEleve() {
  const etat = useModeEleve();
  const [enseignant, setEnseignant] = useState(false);
  const [camaradeId, setCamaradeIdBrut] = useState(lireCamarade);
  const setCamaradeId = (id) => {
    try { if (id) sessionStorage.setItem(CLE_CAMARADE, id); else sessionStorage.removeItem(CLE_CAMARADE); } catch { /* sans stockage */ }
    setCamaradeIdBrut(id);
  };
  const [match, setMatchBrut] = useState(lireMatch);
  const setMatch = (oui) => { try { if (oui) sessionStorage.setItem(CLE_MATCH, '1'); else sessionStorage.removeItem(CLE_MATCH); } catch { /* sans stockage */ } setMatchBrut(oui); };
  const ecran = useEcranAllume(!!etat.paquet);
  const [choix, setChoix] = useState([]);
  const { toast, afficher, fermer } = useToast();
  const synchro = useSynchroTablette(etat);
  const p = etat.paquet;
  const eleves = p?.eleves || [];
  // Observateur : un élève seul, ou un binôme qui partage la tablette.
  const membres = modeEleve.idsObservateur(etat.observateurId).map((id) => eleves.find((e) => e.id === id)).filter(Boolean);
  const observateur = membres.length ? membres : null;
  // Barèmes dépliés : la tablette calcule les points affichés dans les cases (vitesse, écart au projet).
  const copie = useMemo(() => modeEleve.deplierBaremes(p?.evaluation?.copieCriteres), [p]);
  const criteres = useMemo(() => criteresDeCopie(copie), [copie]);

  if (!p) return null;

  const entete = (
    <header className="entete" style={{ justifyContent: 'space-between' }}>
      <span><strong>ÉvalEPS · Mode élève</strong><br /><span className="petit" style={{ opacity: 0.85 }}>{p.classe.nom} · {p.evaluation.nom}</span></span>
      {synchro.actif && <VoyantSynchro synchro={synchro} />}
      <button type="button" className="btn petit" style={{ minHeight: 44, background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.5)' }} onClick={() => setEnseignant(true)}><Icone nom="verrou" /> Enseignant</button>
    </header>
  );

  if (enseignant) {
    return (<div className="mode-eleve">{entete}<main className="contenu" style={{ maxWidth: 640 }}><EtatEcran ecran={ecran} /><PanneauEnseignant etat={etat} synchro={synchro} fermer={() => setEnseignant(false)} /></main></div>);
  }

  let corps;
  if (!observateur) {
    corps = (
      <div>
        <h1>Qui êtes-vous ?</h1>
        <p className="muet">Touche ton nom. Vous êtes deux sur la tablette ? Ton binôme touche aussi le sien. Les saisies seront enregistrées à vos noms.</p>
        <div className="grille-noms">
          {eleves.map((e) => {
            const choisi = choix.includes(e.id);
            return (
              <button key={e.id} type="button" className={`btn${choisi ? ' principal-btn' : ''}`} aria-pressed={choisi}
                onClick={() => setChoix((c) => (c.includes(e.id) ? c.filter((x) => x !== e.id) : [...c, e.id].slice(-2)))}>
                <span><strong>{e.prenom}</strong> {e.nom}{choisi ? <> <Icone nom="valider" /></> : ''}</span>
              </button>
            );
          })}
        </div>
        <div className="actions-bas" style={{ bottom: 0 }}>
          <button type="button" className="btn principal-btn" style={{ flex: 1 }} disabled={!choix.length}
            onClick={() => { modeEleve.choisirObservateur(choix); setChoix([]); setCamaradeId(null); }}>
            {choix.length === 2 ? 'Commencer à deux' : 'Commencer'}
          </button>
        </div>
      </div>
    );
  } else {
    // Seul : on n'observe pas soi-même. En binôme : chacun peut observer l'autre, les deux noms viennent en tête.
    const binome = membres.length === 2;
    const camarades = binome
      ? [...membres, ...eleves.filter((e) => !membres.includes(e))]
      : eleves.filter((e) => e.id !== membres[0].id);
    const criteresParId = Object.fromEntries(criteres.map((k) => [k.id, k]));
    const sexues = !!p.evaluation.baremesSexues;
    const saisiesDe = (eid) => etat.saisies.filter((x) => x.eleveId === eid);
    const valeurDe = (eid, kid, essai = 1) => etat.saisies.find((s) => s.eleveId === eid && s.critereId === kid && s.essai === essai)?.valeur ?? null;
    const avancement = (eid) => avancementSaisie(copie, etat.saisies.filter((s) => s.eleveId === eid && s.valeur !== null && s.valeur !== '').map((s) => s.critereId));
    const index = camarades.findIndex((e) => e.id === camaradeId);
    const camarade = camarades[index];
    const saisir = (k, essai, v) => {
      try { modeEleve.saisir({ eleveId: camarade.id, critereId: k.id, essai, valeur: v }); afficher('Enregistré'); } catch (err) { afficher(err.message); }
    };

    corps = (
      <div>
        <div className="carte ligne entre" style={{ background: 'var(--bleu-clair)', borderColor: 'var(--bleu-clair)' }}>
          <span>{binome ? 'Observateurs' : 'Observateur'} : <strong>{membres.map(nomComplet).join(' et ')}</strong></span>
          <button type="button" className="btn discret petit" onClick={() => { if (window.confirm('Changer d’observateur ?')) { modeEleve.choisirObservateur(null); setCamaradeId(null); } }}>{binome ? 'Ce n’est pas nous' : 'Ce n’est pas moi'}</button>
        </div>

        {match && !camarade && (
          <div>
            <button type="button" className="btn discret" onClick={() => setMatch(false)}>‹ Observer un seul camarade</button>
            <h1 style={{ marginTop: 6 }}><Icone nom="match" /> Match</h1>
            <Match ev={p.evaluation} eleves={eleves.filter((e) => !membres.includes(e))} groupes={[]} criteres={criteres} ecriture
              valeurDe={(eid, kid) => valeurDe(eid, kid, 1)} grise={() => false}
              saisir={(cibles, k, essai, v) => { try { modeEleve.saisir({ eleveId: cibles[0].id, critereId: k.id, essai, valeur: v }); afficher('Enregistré', { libelle: 'Annuler', faire: () => modeEleve.saisir({ eleveId: cibles[0].id, critereId: k.id, essai, valeur: v - 1 > 0 ? v - 1 : null }) }, 5000); } catch (err) { afficher(err.message); } }} />
          </div>
        )}

        {!match && !camarade && criteres.some((k) => k.compteur) && (
          <button type="button" className="btn principal-btn plein" style={{ minHeight: 64, fontSize: '1.15rem', margin: '10px 0' }} onClick={() => { setMatch(true); window.scrollTo(0, 0); }}>
            <Icone nom="match" /> Observer un match (2 équipes)
          </button>
        )}

        {!match && !camarade && (
          <>
            <h1>Qui observes-tu ?</h1>
            <ul className="liste">
              {camarades.map((e) => (
                <li key={e.id}>
                  <button type="button" className="element" onClick={() => { setCamaradeId(e.id); window.scrollTo(0, 0); }}>
                    <span style={{ flex: 1 }}><strong>{e.prenom}</strong> {e.nom}{binome && membres.includes(e) && <span className="badge" style={{ marginLeft: 8 }}>binôme</span>}</span>
                    {(() => { const a = avancement(e.id); return <span className={`badge ${a.faits === a.total ? 'vert' : ''}`}>{a.faits}/{a.total}</span>; })()}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {camarade && (
          <div>
            <button type="button" className="btn discret" onClick={() => setCamaradeId(null)}>‹ Liste des camarades</button>
            <h1 style={{ marginTop: 6 }}>{nomComplet(camarade)}</h1>
            {binome && (
              <p className="petit muet" style={{ marginTop: -6 }}>
                Évaluation individuelle de <strong>{nomComplet(camarade)}</strong>{membres.includes(camarade) ? <>, saisie par <strong>{nomComplet(membres.find((m) => m !== camarade))}</strong></> : null}
              </p>
            )}
            {(copie.competences || []).map((c) => (
              <section key={c.id}>
                <h3>{c.nom}</h3>
                <LigneEfficacite competence={c} observations={saisiesDe(camarade.id)} gardienTitulaire={estGardienTitulaire(copie, saisiesDe(camarade.id))} />
                {c.criteres.map((k) => {
                  const essais = Math.max(1, Number(k.nbEssais) || 1);
                  return (
                    <div key={k.id} className="carte">
                      <strong>{k.libelle}</strong>
                      {Array.from({ length: essais }, (_, i) => i + 1).map((essai) => (
                        <div key={essai} style={{ marginTop: 8 }}>
                          {essais > 1 && <div className="petit muet" style={{ fontWeight: 700 }}>Essai {essai}</div>}
                          <ControleSaisie critere={k} valeur={valeurDe(camarade.id, k.id, essai)} cleChrono={`eleve:${p.id}:${camarade.id}:${k.id}:${essai}`} changer={(v) => saisir(k, essai, v)} suffixe={suffixeSaisie(k, valeurDe(camarade.id, k.id, essai), saisiesDe(camarade.id), criteresParId, camarade.sexe, sexues)} />
                        </div>
                      ))}
                      <DetailEcart critere={k} observations={saisiesDe(camarade.id)} criteresParId={criteresParId} sexe={camarade.sexe} baremesSexues={sexues} />
                    </div>
                  );
                })}
              </section>
            ))}
            <div className="actions-bas" style={{ bottom: 0 }}>
              <button type="button" className="btn" disabled={index <= 0} onClick={() => { setCamaradeId(camarades[index - 1].id); window.scrollTo(0, 0); }}>‹ Précédent</button>
              <button type="button" className="btn principal-btn" onClick={() => { const n = camarades[index + 1]; setCamaradeId(n ? n.id : null); window.scrollTo(0, 0); }}>{index < camarades.length - 1 ? 'Suivant ›' : 'Terminé ✓'}</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mode-eleve">
      {entete}
      <main className="contenu" style={{ maxWidth: 760, paddingBottom: 100 }}>{etat.enAttente && <SeanceEnAttente etat={etat} />}{corps}</main>
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}

// ---------------------------------------------------------------- Nouvelle séance bloquée par des saisies non récupérées
function SeanceEnAttente({ etat }) {
  const n = modeEleve.saisiesNonRecuperees(etat);
  const a = etat.enAttente, p = etat.paquet;
  return (
    <div className="message alerte" role="alert" data-en-attente style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
      <div><Icone nom="attente" /> <strong>Nouvelle séance en attente : {a.classe.nom} · {a.evaluation.nom}.</strong></div>
      <div>Cette tablette contient encore {n > 0 ? `${n} saisie${n > 1 ? 's' : ''} non récupérée${n > 1 ? 's' : ''}` : 'des saisies'} de {p.classe.nom} · {p.evaluation.nom}.</div>
      <div>Enseignant de {p.classe.nom} : touchez <strong><Icone nom="verrou" /> Enseignant</strong>, récupérez les saisies, puis terminez la séance. La nouvelle séance démarrera aussitôt.</div>
      <button type="button" className="btn petit" style={{ alignSelf: 'flex-start' }} onClick={() => modeEleve.abandonnerSeanceEnAttente()}>Ignorer la nouvelle séance</button>
    </div>
  );
}

// ---------------------------------------------------------------- Voyant de synchronisation wifi
const TEXTES_SYNCHRO = { ok: 'Envoyé', attente: 'Envoi…', hors_ligne: 'Hors connexion', fermee: 'Séance fermée', inactif: '' };
function VoyantSynchro({ synchro }) {
  const couleur = synchro.etat === 'ok' ? '#3fbf73' : synchro.etat === 'attente' ? '#f0b400' : '#ff8a80';
  const texte = synchro.restant && synchro.etat !== 'ok' ? `${TEXTES_SYNCHRO[synchro.etat]} · ${synchro.restant} en attente` : TEXTES_SYNCHRO[synchro.etat];
  return (
    <span className="voyant-synchro" role="status" aria-live="polite">
      <span style={{ background: couleur }} aria-hidden />{texte}
    </span>
  );
}

// ---------------------------------------------------------------- Accès enseignant (code à 4 chiffres)
function PanneauEnseignant({ etat, synchro, fermer }) {
  const [ouvert, setOuvert] = useState(false);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState(null);
  const echecs = useRef({ nombre: 0, jusqua: 0 });

  const valider = async (e) => {
    e.preventDefault();
    const maintenant = Date.now();
    if (echecs.current.jusqua > maintenant) { setMessage(`Trop d’essais. Réessayez dans ${Math.ceil((echecs.current.jusqua - maintenant) / 1000)} s.`); return; }
    if (await modeEleve.verifierCode(etat.paquet, code)) { setOuvert(true); setMessage(null); echecs.current.nombre = 0; return; }
    echecs.current.nombre += 1;
    if (echecs.current.nombre >= 5) { echecs.current = { nombre: 0, jusqua: maintenant + 30000 }; }
    setCode('');
    setMessage('Code incorrect.');
  };

  if (!ouvert) {
    return (
      <form className="carte pile" onSubmit={valider} style={{ maxWidth: 360, margin: '20px auto' }}>
        <h2 style={{ marginTop: 0 }}>Accès enseignant</h2>
        <label className="champ"><span>Code à 4 chiffres</span>
          <input type="password" inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="off" autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ fontSize: '1.6rem', letterSpacing: 12, textAlign: 'center' }} />
        </label>
        {message && <div className="message erreur">{message}</div>}
        <button type="submit" className="btn principal-btn plein">Valider</button>
        <button type="button" className="btn plein" onClick={fermer}>Retour au mode élève</button>
      </form>
    );
  }
  return <ActionsEnseignant etat={etat} synchro={synchro} fermer={fermer} />;
}

function ActionsEnseignant({ etat, synchro, fermer }) {
  const [message, setMessage] = useState(null);
  const [nomTablette, setNomTablette] = useState(etat.tablette?.nom || '');
  const [qr, setQr] = useState(null);
  const p = etat.paquet;
  const nom = (id) => modeEleve.nomObservateur(id, p.eleves, nomComplet) || '—';
  const parObservateur = Object.entries(etat.saisies.reduce((acc, s) => ({ ...acc, [s.observateurEleveId]: (acc[s.observateurEleveId] || 0) + 1 }), {}));
  const nonEnvoye = etat.saisies.some((s) => !etat.exporteLe || s.saisieLe > etat.exporteLe);
  const nonRecuperees = modeEleve.saisiesNonRecuperees(etat);

  const envoyer = async () => {
    try {
      modeEleve.nommerTablette(nomTablette);
      const f = modeEleve.exporterSaisies();
      const mode = await envoyerFichier(nomFichier('saisies', p.classe.nom, nomTablette || 'tablette', new Date().toISOString().slice(0, 10)), f, 'Saisies ÉvalEPS');
      setMessage({ type: 'ok', texte: mode === 'partage' ? 'Fichier envoyé.' : 'Fichier téléchargé : transmettez-le à l’enseignant.' });
    } catch (err) { setMessage({ type: 'erreur', texte: err.message }); }
  };

  const montrerQr = async () => {
    try {
      modeEleve.nommerTablette(nomTablette);
      setQr({ parties: await modeEleve.encoderSaisiesQr(modeEleve.exporterSaisies()), index: 0 });
    } catch (err) { setMessage({ type: 'erreur', texte: err.message }); }
  };

  const integrerIci = async () => {
    try {
      const u = donnees.utilisateurCourant();
      if (!u) throw new Error('Aucun enseignant connecté sur cet appareil : utilisez « Envoyer les saisies ».');
      const evaluation = await donnees.lire('Evaluation', p.evaluation.id);
      if (!evaluation) throw new Error('Évaluation introuvable sur cet appareil.');
      const eleves = await donnees.lister('Eleve', { classeId: evaluation.classeId });
      const observations = await donnees.lister('Observation', { evaluationId: evaluation.id });
      const plan = modeEleve.planifierImport([modeEleve.exporterSaisies()], { evaluation, eleves, observations });
      await importerSaisiesEleves(evaluation.id, plan);
      modeEleve.terminer({ suivante: false });
      window.location.hash = `#/observations/${evaluation.id}/eleves`;
    } catch (err) { setMessage({ type: 'erreur', texte: err.message }); }
  };

  const effacer = () => {
    if (nonRecuperees && !window.confirm(`${nonRecuperees} saisie${nonRecuperees > 1 ? 's n’ont' : ' n’a'} pas été récupérée${nonRecuperees > 1 ? 's' : ''}. Effacer quand même ?`)) return;
    modeEleve.terminer();
  };

  if (qr) {
    const n = qr.parties.length;
    return (
      <div className="pile" style={{ textAlign: 'center' }}>
        <h1 style={{ marginBottom: 0 }}>Saisies de la tablette</h1>
        <p className="muet" style={{ margin: 0 }}>Scannez {n > 1 ? 'chaque' : 'ce'} QR code dans ÉvalEPS : Mode élève → « Scanner les QR codes des tablettes ».</p>
        {n > 1 && <strong style={{ fontSize: '1.2rem' }}>QR code {qr.index + 1} sur {n}</strong>}
        <CodeQr texte={qr.parties[qr.index]} />
        {n > 1 && (
          <div className="ligne" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn" disabled={qr.index === 0} onClick={() => setQr({ ...qr, index: qr.index - 1 })}>‹ Précédent</button>
            <button type="button" className="btn principal-btn" disabled={qr.index === n - 1} onClick={() => setQr({ ...qr, index: qr.index + 1 })}>Suivant ›</button>
          </div>
        )}
        <button type="button" className="btn plein" onClick={() => setQr(null)}>Terminé</button>
      </div>
    );
  }

  return (
    <div className="pile">
      <h1>Espace enseignant</h1>
      <div className="carte">
        <strong>{etat.saisies.length} saisie{etat.saisies.length > 1 ? 's' : ''}</strong> sur cette tablette
        {parObservateur.length > 0 && <ul className="petit" style={{ margin: '6px 0 0', paddingLeft: 20 }}>{parObservateur.map(([id, n]) => <li key={id}>{nom(id)} : {n}</li>)}</ul>}
        {synchro?.actif && (
          <p className="petit" style={{ margin: '6px 0 0' }}>
            <Icone nom="wifi" /> Séance en direct : {synchro.etat === 'ok' ? 'toutes les saisies sont arrivées chez l’enseignant.' : synchro.etat === 'fermee' ? 'séance fermée par l’enseignant.' : `${synchro.restant} saisie${synchro.restant > 1 ? 's' : ''} en attente d’envoi${synchro.etat === 'hors_ligne' ? ' (pas de connexion)' : ''}.`}
          </p>
        )}
        {synchro?.actif && synchro.exclue && <p className="petit" style={{ margin: '6px 0 0', color: '#b3261e' }}><Icone nom="alerte" /> Cette tablette a été exclue dans le suivi en direct : ses saisies ne comptent pas dans les notes.</p>}
        {etat.exporteLe && <p className="petit muet" style={{ margin: '6px 0 0' }}>Dernier envoi : {new Date(etat.exporteLe).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}{nonEnvoye ? ' · nouvelles saisies depuis' : ''}</p>}
      </div>
      {etat.enAttente && <div className="message info"><Icone nom="attente" /> Nouvelle séance en attente : {etat.enAttente.classe.nom} · {etat.enAttente.evaluation.nom}. Elle démarrera quand vous aurez terminé cette séance.</div>}
      {message && <div className={`message ${message.type === 'ok' ? 'ok' : 'erreur'}`}>{message.texte}</div>}

      {etat.surCetAppareil ? (
        <button type="button" className="btn principal-btn plein" onClick={integrerIci}>Terminer et intégrer les saisies</button>
      ) : (
        <>
          <label className="champ"><span>Nom de cette tablette (facultatif)</span><input type="text" value={nomTablette} placeholder="Ex. : Tablette 3" onChange={(e) => setNomTablette(e.target.value)} /></label>
          <button type="button" className="btn principal-btn plein" onClick={montrerQr}><Icone nom="qr" /> Montrer le QR code des saisies</button>
          <button type="button" className="btn plein" onClick={envoyer}><Icone nom="envoyer" /> Envoyer les saisies par fichier</button>
          <button type="button" className="btn danger plein" onClick={effacer}>{etat.enAttente ? 'Terminer, effacer et passer à la nouvelle séance' : 'Terminer et effacer la séance de cette tablette'}</button>
        </>
      )}
      <button type="button" className="btn plein" onClick={fermer}>Reprendre le mode élève</button>
    </div>
  );
}

/** Dans l'espace enseignant de la tablette : l'écran reste-t-il allumé ? */
function EtatEcran({ ecran }) {
  if (ecran === 'actif') return <div className="message ok petit" data-etat-ecran="actif"><Icone nom="ecran" /> Écran maintenu allumé : la tablette ne se met pas en veille pendant la séance. Les élèves n’ont aucun code à taper.</div>;
  return (
    <div className="message alerte petit" data-etat-ecran={ecran}>
      <Icone nom="ecran" /> {ecran === 'indisponible' ? 'Ce navigateur ne peut pas garder l’écran allumé.' : 'L’écran n’est pas encore maintenu allumé (il le sera au prochain toucher).'} Pour la séance, réglez la mise en veille de la tablette sur « Jamais » (iPad : Réglages → Luminosité et affichage → Verrouillage automatique ; Android : Paramètres → Affichage → Mise en veille de l’écran).
    </div>
  );
}
