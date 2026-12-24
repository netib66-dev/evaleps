import { useState } from 'react';
import { JOURS_RAPPEL } from '../../lib/sauvegardeAuto.js';
import { auto, dossierPossible, useSauvegardeAuto } from '../outils/sauvegardeAuto.js';
import { useAction } from '../outils/useDonnees.js';
import Icone from './Icone.jsx';

const date = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });

/** Mon compte : réglage de la sauvegarde automatique dans un dossier. */
export default function SauvegardeAuto() {
  const etat = useSauvegardeAuto();
  const { erreur, executer, enCours } = useAction();
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const pret = motDePasse.length >= 8 && motDePasse === confirmation;

  const activer = () => executer(async () => {
    let dossier;
    try { dossier = await window.showDirectoryPicker({ id: 'evaleps-sauvegarde', mode: 'readwrite' }); } catch (e) {
      if (e?.name === 'AbortError') return; // choix du dossier annulé
      throw new Error('Ce dossier ne peut pas être utilisé. Créez un dossier réservé aux sauvegardes, puis réessayez.');
    }
    await auto.activer(dossier, motDePasse);
    setMotDePasse(''); setConfirmation('');
  });

  if (!dossierPossible()) {
    return (
      <div className="pile" data-sauvegarde-auto="rappel">
        <h3 style={{ margin: '6px 0 0' }}>Rappel automatique</h3>
        <p className="petit muet" style={{ margin: 0 }}>Cet appareil ne permet pas d’enregistrer un fichier tout seul. Si vos données ont changé, un bandeau vous rappelle de sauvegarder tous les {JOURS_RAPPEL} jours. Sur ordinateur, Chrome et Edge peuvent le faire automatiquement dans un dossier.</p>
      </div>
    );
  }
  return (
    <div className="pile" data-sauvegarde-auto={etat.statut}>
      <h3 style={{ margin: '6px 0 0' }}>Sauvegarde automatique</h3>
      {!etat.active && (
        <>
          <p className="petit muet" style={{ margin: 0 }}>Choisissez un dossier une fois : le fichier s’y met à jour tout seul quand vos données changent et qu’ÉvalEPS est ouvert. Prenez un emplacement validé par votre établissement, de préférence hors de cet ordinateur (clé USB, dossier de l’établissement).</p>
          <label className="champ"><span>Mot de passe (obligatoire, 8 caractères minimum)</span>
            <input type="password" autoComplete="new-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
          </label>
          <label className="champ"><span>Retapez le mot de passe</span>
            <input type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          </label>
          {confirmation && motDePasse !== confirmation && <p className="petit" style={{ margin: 0, color: '#8a5a00' }}>Les deux mots de passe sont différents.</p>}
          <p className="petit muet" style={{ margin: 0 }}>Notez-le : sans lui, la sauvegarde ne pourra pas être rouverte.</p>
          <button type="button" className="btn plein" disabled={!pret || enCours} onClick={activer}><Icone nom="ouvrir" /> {enCours ? 'Activation…' : 'Choisir le dossier et activer'}</button>
        </>
      )}
      {etat.active && (
        <>
          {etat.statut === 'a_jour' && <p className="petit" style={{ margin: 0, color: 'var(--vert)' }} role="status"><Icone nom="valider" /> À jour dans le dossier « {etat.dossier} » : {date(etat.le)}.</p>}
          {etat.statut === 'autorisation' && <div className="message alerte">Des changements attendent : le navigateur redemande l’accès au dossier « {etat.dossier} ». S’il le propose, choisissez « Autoriser à chaque visite ».</div>}
          {etat.statut === 'erreur' && <div className="message erreur">Impossible d’écrire dans le dossier « {etat.dossier} ». Vérifiez qu’il existe et que la clé USB est branchée.</div>}
          {etat.statut === 'vide' && <div className="message alerte">Vos classes ne sont plus sur cet appareil. La sauvegarde du {date(etat.le)} n’a pas été remplacée : restaurez-la ci-dessous, ou remplacez-la si vous avez supprimé vos classes volontairement.</div>}
          {['autorisation', 'erreur'].includes(etat.statut) && <button type="button" className="btn principal-btn" disabled={enCours} onClick={() => executer(() => auto.autoriser())}>{etat.statut === 'erreur' ? 'Réessayer' : 'Autoriser'}</button>}
          {etat.statut === 'vide' && <button type="button" className="btn" disabled={enCours} onClick={() => window.confirm('Remplacer la sauvegarde automatique par une sauvegarde sans classe ?') && executer(() => auto.verifier({ forcer: true }))}>Remplacer quand même</button>}
          <p className="petit muet" style={{ margin: 0 }}>Fichier : {etat.fichier}. Celui du jour d’utilisation précédent est gardé à côté (« precedente »).</p>
          <button type="button" className="btn" disabled={enCours} onClick={() => window.confirm('Arrêter la sauvegarde automatique ? Les fichiers déjà créés restent dans le dossier : supprimez-les s’ils ne servent plus.') && executer(() => auto.arreter())}>Arrêter la sauvegarde automatique</button>
        </>
      )}
      {erreur && <div className="message erreur" role="alert">{erreur}</div>}
    </div>
  );
}
