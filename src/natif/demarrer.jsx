// Démarrage dans l'application iOS (jamais chargé sur le site) : relit la copie de sécurité avant d'afficher l'application,
// puis la tient à jour, et remplace les téléchargements par la feuille de partage.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { aCopier, creerCopie } from '../../lib/copieDurable.js';
import { definirPartage } from '../../lib/livraison.js';
import * as file from '../../lib/fileSynchro.js';
import { partagerFichierNatif, viderPartages } from './partage.js';

const FICHIER_ABSENT = 'OS-PLUG-FILE-0008';
// Library/NoCloud : ni iCloud, ni sauvegarde de l'appareil.
const ou = (nom) => ({ path: `copie/${nom}`, directory: Directory.LibraryNoCloud });
const fichiers = {
  lire: async (nom) => {
    try { return (await Filesystem.readFile({ ...ou(nom), encoding: Encoding.UTF8 })).data; } catch (e) { if (e?.code === FICHIER_ABSENT) return null; throw e; }
  },
  ecrire: (nom, texte) => Filesystem.writeFile({ ...ou(nom), data: texte, encoding: Encoding.UTF8, recursive: true }),
  supprimer: async (nom) => { try { await Filesystem.deleteFile(ou(nom)); } catch (e) { if (e?.code !== FICHIER_ABSENT) throw e; } },
};

function EcranOuverture({ probleme, reessayer, repartir }) {
  return (
    <main className="contenu ecran-ouverture" style={{ maxWidth: 520, paddingTop: 40 }}>
      {!probleme && <p className="muet" role="status">Ouverture de vos données…</p>}
      {probleme && (
        <div className="carte pile" data-copie-illisible>
          <h1 style={{ margin: 0 }}>Vos données n’ont pas pu être relues</h1>
          <p style={{ margin: 0 }}>Rien n’a été effacé. Réessayez, ou fermez puis rouvrez ÉvalEPS.</p>
          <button type="button" className="btn principal-btn plein" onClick={reessayer}>Réessayer</button>
          <button type="button" className="btn plein" onClick={() => window.confirm('Repartir sans ces données ? Elles seront définitivement remplacées sur cet appareil. Vous pourrez ensuite restaurer une sauvegarde.') && repartir()}>Repartir sans ces données</button>
        </div>
      )}
    </main>
  );
}

/** Ce que l'enseignant doit savoir : données retrouvées, ou copie impossible. */
function AvisCopie({ copie }) {
  const [etat, setEtat] = useState({});
  const [lu, setLu] = useState(false);
  useEffect(() => copie.abonner(setEtat), [copie]);
  if (etat.erreur) return <div className="avis-copie message erreur" role="alert" data-avis-copie="erreur">La copie de sécurité n’a pas pu être écrite. Libérez de l’espace sur l’appareil et faites une sauvegarde. Nouvel essai automatique.</div>;
  if (!etat.retrouvees || lu) return null;
  return <div className="avis-copie message ok" role="status" data-avis-copie="retrouvees"><span>L’appareil avait vidé le stockage : vos données ont été retrouvées dans la copie de sécurité.</span><button type="button" className="btn" onClick={() => setLu(true)}>OK</button></div>;
}

/** Signale chaque écriture dans le stockage web, d'où qu'elle vienne. */
function surveiller(copie) {
  for (const nom of ['setItem', 'removeItem', 'clear']) {
    const origine = Storage.prototype[nom];
    Storage.prototype[nom] = function (...a) { const r = origine.apply(this, a); if (this === window.localStorage && (nom === 'clear' || aCopier(a[0]))) copie.signaler(); return r; };
  }
  file.abonner(() => copie.signaler());
  // iOS peut arrêter l'application dès qu'elle passe en arrière-plan : on n'attend pas.
  document.addEventListener('visibilitychange', () => { if (document.hidden) copie.maintenant(); });
}

/** `racine` : racine React ; `lancer()` : démarrage habituel de l'application. */
export async function demarrerNatif(racine, lancer) {
  definirPartage(partagerFichierNatif);
  viderPartages();
  const copie = creerCopie({ fichiers, stockage: window.localStorage, operations: file.operationsEnAttente, reinjecter: file.reinjecter });
  const ouvrir = async (options) => {
    racine.render(<EcranOuverture />);
    try { await copie.ouvrir(options); } catch {
      racine.render(<EcranOuverture probleme reessayer={() => ouvrir()} repartir={() => ouvrir({ sansCopie: true })} />);
      return;
    }
    await copie.maintenant(); // première copie, et exclusion d'iCloud du dossier dès sa création
    surveiller(copie);
    const avis = document.createElement('div');
    document.body.append(avis);
    createRoot(avis).render(<AvisCopie copie={copie} />);
    lancer();
  };
  await ouvrir();
}
