// Échange de fichiers sans serveur : partage (AirDrop, ENT, e-mail…) quand l'appareil le permet, sinon téléchargement.

import { partageInstalle, partagerFichier } from '../../lib/livraison.js';

const nomSur = (texte) => String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

export function nomFichier(...morceaux) {
  return `${morceaux.map(nomSur).filter(Boolean).join('-')}.json`;
}

/** Partage ou télécharge un objet JSON. Renvoie « partage » ou « telechargement ». */
export async function envoyerFichier(nom, objet, titre = 'ÉvalEPS') {
  const texte = JSON.stringify(objet);
  const fichier = new File([texte], nom, { type: 'application/json' });
  if (partageInstalle()) { // application iOS
    if (await partagerFichier(fichier, nom, titre) === 'annule') throw new Error('Envoi annulé.');
    return 'partage';
  }
  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: titre });
      return 'partage';
    } catch (e) {
      if (e?.name === 'AbortError') throw new Error('Envoi annulé.');
      // sinon : on bascule sur le téléchargement
    }
  }
  const url = URL.createObjectURL(fichier);
  const a = document.createElement('a');
  a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'telechargement';
}

export function lireFichierTexte(fichier) {
  if (fichier.size > 5 * 1024 * 1024) return Promise.reject(new Error('Fichier trop volumineux.'));
  return fichier.text();
}
