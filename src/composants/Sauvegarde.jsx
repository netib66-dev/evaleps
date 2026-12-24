import { useEffect, useState } from 'react';
import * as sv from '../../lib/sauvegarde.js';
import { abonner, exporterTout, restaurer, restaurationAnnulable, annulerRestauration, utilisateurCourant } from '../../lib/accesDonnees.js';
import { etatProtection, PROTEGEES, NON_PROTEGEES } from '../../lib/protectionDonnees.js';
import { envoyerFichier, nomFichier } from '../outils/fichiers.js';
import { dejaInstallee } from './Installer.jsx';
import { estNatif } from '../outils/natif.js';
import SauvegardeAuto from './SauvegardeAuto.jsx';
import { auto, CLE_DERNIERE, useSauvegardeAuto } from '../outils/sauvegardeAuto.js';
import Icone, { avecIcone } from './Icone.jsx';

const date = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const texteResume = (r) => [pluriel(r.classes, 'classe'), pluriel(r.eleves, 'élève'), pluriel(r.evaluations, 'évaluation'), pluriel(r.observations, 'observation')].join(' · ');

export default function Sauvegarde({ ouvert = false, titre = '💾 Sauvegarder / restaurer mes données', apresSauvegarde, avecAuto = false }) {
  const [motDePasse, setMotDePasse] = useState('');
  const [message, setMessage] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [derniere, setDerniere] = useState(() => localStorage.getItem(CLE_DERNIERE));
  const [fichier, setFichier] = useState(null); // { texte, entete }
  const [mdpRestauration, setMdpRestauration] = useState('');
  const [annulable, setAnnulable] = useState(() => restaurationAnnulable());
  // La suppression de fin d'année, sur la même page, efface la copie : le bouton « Annuler la restauration » disparaît avec elle.
  useEffect(() => abonner((entite) => { if (entite === '*') setAnnulable(restaurationAnnulable()); }), []);

  const [protection, setProtection] = useState(null); // null tant que le navigateur n'a pas répondu
  useEffect(() => {
    let vivant = true;
    etatProtection().then((e) => { if (vivant) setProtection(e); });
    return () => { vivant = false; };
  }, []);

  const agir = async (fn) => {
    setOccupe(true); setMessage(null);
    try { await fn(); } catch (e) { setMessage({ type: 'erreur', texte: e.message }); } finally { setOccupe(false); }
  };

  const sauvegarder = () => agir(async () => {
    const donnees = await exporterTout();
    const f = await sv.creerSauvegarde(donnees, { auteur: utilisateurCourant(), motDePasse });
    const jour = new Date().toISOString().slice(0, 10);
    const mode = await envoyerFichier(nomFichier('sauvegarde', 'evaleps', jour), f, 'Sauvegarde ÉvalEPS');
    const maintenant = new Date().toISOString();
    localStorage.setItem(CLE_DERNIERE, maintenant); setDerniere(maintenant);
    setMotDePasse('');
    auto.noterManuelle(donnees).catch(() => {});
    apresSauvegarde?.(maintenant);
    setMessage({ type: 'ok', texte: `Sauvegarde ${mode === 'partage' ? 'envoyée' : 'téléchargée'} (${texteResume(f.resume)})${f.chiffre ? ', protégée par mot de passe' : ''}. Rangez-la en lieu sûr (clé USB, espace de l’ENT…).` });
  });

  const choisir = (f) => agir(async () => {
    setFichier(null); setMdpRestauration('');
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) throw new Error('Fichier trop volumineux.');
    const texte = await f.text();
    setFichier({ texte, entete: sv.lireEntete(texte), nom: f.name });
  });

  const lancerRestauration = () => agir(async () => {
    const { donnees } = await sv.ouvrirSauvegarde(fichier.texte, { motDePasse: mdpRestauration });
    if (!window.confirm('Restaurer cette sauvegarde ? Les éléments de la sauvegarde remplaceront ceux qui portent le même identifiant ; le reste est conservé. Vous pourrez annuler juste après.')) return;
    const b = await restaurer(donnees);
    setFichier(null); setMdpRestauration(''); setAnnulable(restaurationAnnulable());
    setMessage({ type: 'ok', texte: `Restauration terminée : ${pluriel(b.ajoutes, 'élément')} ajouté${b.ajoutes > 1 ? 's' : ''}, ${b.remplaces} remplacé${b.remplaces > 1 ? 's' : ''}${b.ignores ? `, ${b.ignores} ignoré${b.ignores > 1 ? 's' : ''} (vous n’avez pas les droits nécessaires)` : ''}.` });
  });

  const annuler = () => agir(async () => {
    if (!window.confirm('Revenir aux données d’avant la dernière restauration ?')) return;
    await annulerRestauration();
    setAnnulable(null);
    setMessage({ type: 'ok', texte: 'Restauration annulée : les données d’avant sont revenues.' });
  });

  const suiviAuto = useSauvegardeAuto().active && avecAuto; // la sauvegarde automatique donne sa propre date
  const ancienne = !suiviAuto && (!derniere || Date.now() - Date.parse(derniere) > 14 * 864e5);

  return (
    <details className="carte" data-sauvegarde open={ouvert || undefined}>
      <summary style={{ cursor: 'pointer', minHeight: 40, fontWeight: 700 }}>{avecIcone(titre)}</summary>
      <div className="pile" style={{ marginTop: 10 }}>
        <p className="petit muet" style={{ margin: 0 }}>Vos données sont enregistrées {estNatif() ? 'dans l’application' : 'dans ce navigateur'}, sur cet appareil seulement. Une sauvegarde les protège ({estNatif() ? 'application supprimée' : 'navigateur effacé'}, appareil perdu) et permet de les retrouver sur un autre appareil.</p>
        {(derniere || !suiviAuto) && <p className={`petit ${ancienne ? '' : 'muet'}`} style={{ margin: 0, color: ancienne ? '#8a5a00' : undefined }}>
          {derniere ? `Dernière sauvegarde sur cet appareil : ${date(derniere)}.` : 'Aucune sauvegarde faite depuis cet appareil.'}{ancienne ? ' Pensez à en faire une.' : ''}
        </p>}

        {estNatif() && <p className="petit muet" style={{ margin: 0 }} data-protection="copie"><Icone nom="valider" /> L’application garde une copie de vos données si l’appareil vide son stockage. Cette copie ne va pas dans iCloud et disparaît avec l’application : la sauvegarde reste indispensable.</p>}
        {!estNatif() && protection === PROTEGEES && <p className="petit muet" style={{ margin: 0 }} data-protection={protection}><Icone nom="valider" /> Le navigateur garde ces données même si l’appareil manque de place. Elles restent effaçables à la main : la sauvegarde reste indispensable.</p>}
        {!estNatif() && protection === NON_PROTEGEES && <p className="petit" style={{ margin: 0, color: '#8a5a00' }} data-protection={protection}><Icone nom="alerte" /> Le navigateur peut effacer ces données si l’appareil manque de place. {dejaInstallee() ? 'Sauvegardez régulièrement.' : 'Installez l’application sur l’écran d’accueil et sauvegardez régulièrement.'}</p>}

        <h3 style={{ margin: '6px 0 0' }}>Sauvegarder</h3>
        <label className="champ"><span>Mot de passe de la sauvegarde (conseillé, 8 caractères minimum)</span>
          <input type="password" autoComplete="new-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} placeholder="Laisser vide pour ne pas protéger" />
        </label>
        <p className="petit muet" style={{ margin: 0 }}>Le fichier contient les noms et les notes de vos élèves : protégez-le par un mot de passe, surtout sur une clé USB ou par e-mail. Sans ce mot de passe, la sauvegarde ne pourra pas être rouverte.</p>
        <button type="button" className="btn principal-btn plein" disabled={occupe} onClick={sauvegarder}><Icone nom="sauver" /> Sauvegarder mes données</button>

        {avecAuto && <SauvegardeAuto />}

        <h3 style={{ margin: '6px 0 0' }}>Restaurer</h3>
        <label className="btn plein" style={{ cursor: 'pointer' }}>
          <Icone nom="ouvrir" /> Choisir un fichier de sauvegarde
          <input type="file" accept=".json,application/json" hidden onChange={(e) => { choisir(e.target.files[0]); e.target.value = ''; }} />
        </label>
        {fichier && (
          <div className="pile">
            <div className="message info">
              <strong>{fichier.nom}</strong><br />
              Sauvegarde du {date(fichier.entete.creeLe)} · {texteResume(fichier.entete.resume || {})}{fichier.entete.chiffre ? <> · <Icone nom="verrou" /> protégée</> : ''}
            </div>
            {fichier.entete.chiffre && (
              <label className="champ"><span>Mot de passe de la sauvegarde</span>
                <input type="password" autoComplete="off" value={mdpRestauration} onChange={(e) => setMdpRestauration(e.target.value)} />
              </label>
            )}
            <div className="ligne">
              <button type="button" className="btn principal-btn" disabled={occupe || (fichier.entete.chiffre && !mdpRestauration)} onClick={lancerRestauration}>Restaurer</button>
              <button type="button" className="btn" onClick={() => setFichier(null)}>Annuler</button>
            </div>
          </div>
        )}
        {annulable && <button type="button" className="btn plein" disabled={occupe} onClick={annuler}><Icone nom="annuler" /> Annuler la restauration du {date(annulable)}</button>}
        <p className="petit muet" style={{ margin: 0 }}>Sur un autre appareil : connectez-vous avec la même adresse e-mail, puis restaurez. Les classes, élèves, évaluations et notes s’ajoutent à celles déjà présentes.</p>
        {message && <div className={`message ${message.type === 'ok' ? 'ok' : 'erreur'}`} role="status">{message.texte}</div>}
      </div>
    </details>
  );
}
