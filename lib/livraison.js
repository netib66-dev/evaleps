// Remise d'un fichier à l'utilisateur. Sur le site : téléchargement, comme toujours. Dans l'application iOS, où un lien de
// téléchargement ne fait rien, src/natif/demarrer.jsx installe ici la feuille de partage.
let partager = null;

/** `f(blob, nom, titre)` renvoie 'partage' ou 'annule', ou lève une erreur à afficher. */
export function definirPartage(f) { partager = f; }
export const partageInstalle = () => !!partager;
export const partagerFichier = (blob, nom, titre = 'ÉvalEPS') => partager(blob, nom, titre);

/** Enregistre un document jsPDF. */
export const livrerPdf = (doc, nom) => (partager ? partager(doc.output('blob'), nom, 'ÉvalEPS') : doc.save(nom));
