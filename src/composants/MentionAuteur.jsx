/** Mention du droit d'auteur, affichée sur les écrans d'accueil, dans l'Aide et dans Mon compte. */
export const MENTION_AUTEUR = '© 2026 Thibaut EMONNET – ÉvalEPS – Tous droits réservés';

export default function MentionAuteur() {
  return <p className="petit muet" style={{ textAlign: 'center', margin: '24px 0 8px' }} data-mention-auteur>{MENTION_AUTEUR}</p>;
}
