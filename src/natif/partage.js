// Feuille de partage iOS : Fichiers, AirDrop, e-mail, impression… Le fichier temporaire est supprimé aussitôt après.
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const DOSSIER = 'partage';
let enCours = false;

const enBase64 = (blob) => new Promise((ok, ko) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => ko(r.error);
  r.readAsDataURL(blob);
});
const annule = (e) => /cancel/i.test(e?.message || '');

/** Supprime ce qui resterait d'un partage interrompu (application fermée pendant l'envoi). */
export const viderPartages = () => Filesystem.rmdir({ path: DOSSIER, directory: Directory.Cache, recursive: true }).catch(() => {});

export async function partagerFichierNatif(blob, nom, titre) {
  if (enCours) throw new Error('Un envoi est déjà ouvert : terminez-le d’abord.');
  enCours = true;
  try {
    let uri;
    try {
      ({ uri } = await Filesystem.writeFile({ path: `${DOSSIER}/${nom}`, data: await enBase64(blob), directory: Directory.Cache, recursive: true }));
    } catch { throw new Error('Le fichier n’a pas pu être préparé. Vérifiez l’espace libre de l’appareil, puis réessayez.'); }
    try { await Share.share({ files: [uri], title: titre }); return 'partage'; } catch (e) {
      if (annule(e)) return 'annule';
      throw new Error('Le partage n’a pas abouti. Réessayez.');
    }
  } finally { await viderPartages(); enCours = false; }
}

export async function partagerLienNatif({ title, text, url }) {
  try { await Share.share({ title, text, url }); } catch (e) { if (!annule(e)) throw e; }
}
