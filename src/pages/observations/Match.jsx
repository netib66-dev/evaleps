import { useEffect, useState } from 'react';
import { nomsCourts } from '../outils/ChoixEleves.jsx';

const COULEURS = { A: '#1f4e78', B: '#b3261e' };

/**
 * Observation d'un match : les deux équipes côte à côte. On touche un joueur, puis l'action
 * (gros boutons de couleur) : +1 sur son compteur. Composition des équipes gardée pour la séance.
 */
export default function Match({ ev, eleves, groupes, criteres, valeurDe, saisir, grise, ecriture }) {
  const cle = `evaleps:match:${ev.id}:v1`;
  const [equipes, setEquipes] = useState(() => { try { return JSON.parse(sessionStorage.getItem(cle)) || null; } catch { return null; } });
  const [compo, setCompo] = useState(() => equipes || { A: { nom: 'Équipe A', ids: [] }, B: { nom: 'Équipe B', ids: [] } });
  const [joueur, setJoueur] = useState(null);
  const [dernier, setDernier] = useState(null);
  useEffect(() => { try { if (equipes) sessionStorage.setItem(cle, JSON.stringify(equipes)); else sessionStorage.removeItem(cle); } catch { /* sans stockage */ } }, [equipes, cle]);
  const noms = nomsCourts(eleves);
  const compteurs = criteres.filter((k) => k.compteur);
  const but = compteurs.find((k) => /^but/i.test(k.libelle));
  const total = (ids, k) => ids.reduce((s, id) => s + (Number(valeurDe(id, k.id)) || 0), 0);

  if (!compteurs.length) return <div className="vide">Cette évaluation n’a pas de compteurs : le mode Match sert aux fiches d’observation de match (tirs, buts, balles perdues…).</div>;

  // ------------------------------------------------------------ Composition des deux équipes
  if (!equipes) {
    const equipeDe = (id) => (compo.A.ids.includes(id) ? 'A' : compo.B.ids.includes(id) ? 'B' : null);
    const placer = (id) => {
      const actuel = equipeDe(id);
      const suivant = actuel === null ? 'A' : actuel === 'A' ? 'B' : null;
      setCompo((c) => ({ A: { ...c.A, ids: c.A.ids.filter((x) => x !== id).concat(suivant === 'A' ? [id] : []) }, B: { ...c.B, ids: c.B.ids.filter((x) => x !== id).concat(suivant === 'B' ? [id] : []) } }));
    };
    const depuisGroupe = (eq, gid) => {
      const g = groupes.find((x) => x.id === gid);
      if (!g) return;
      const autre = eq === 'A' ? 'B' : 'A';
      setCompo((c) => ({ ...c, [eq]: { nom: g.nom, ids: [...(g.eleveIds || [])] }, [autre]: { ...c[autre], ids: c[autre].ids.filter((x) => !(g.eleveIds || []).includes(x)) } }));
    };
    return (
      <div className="pile">
        <div className="grille" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {['A', 'B'].map((eq) => (
            <div key={eq} className="carte pile" style={{ margin: 0, borderTop: `8px solid ${COULEURS[eq]}`, gap: 6 }}>
              <input aria-label={`Nom de l’équipe ${eq}`} value={compo[eq].nom} onChange={(e) => setCompo({ ...compo, [eq]: { ...compo[eq], nom: e.target.value } })} style={{ fontWeight: 800 }} />
              {groupes.length > 0 && (
                <select aria-label={`Groupe de l’équipe ${eq}`} value="" onChange={(e) => depuisGroupe(eq, e.target.value)}>
                  <option value="">Reprendre un groupe…</option>
                  {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}{g.usage ? ` (${g.usage})` : ''}</option>)}
                </select>
              )}
              <span className="petit muet">{compo[eq].ids.length} joueur(s)</span>
            </div>
          ))}
        </div>
        <p className="petit muet" style={{ margin: 0 }}>Touchez un élève : 1 fois → équipe A, 2 fois → équipe B, 3 fois → aucune.</p>
        <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 6 }}>
          {eleves.map((e) => {
            const eq = equipeDe(e.id);
            return (
              <button key={e.id} type="button" className="btn" onClick={() => placer(e.id)} data-joueur-compo={e.id}
                style={{ minHeight: 52, background: eq ? COULEURS[eq] : undefined, color: eq ? '#fff' : undefined, borderColor: eq ? COULEURS[eq] : undefined, opacity: grise(e) ? 0.5 : 1 }}>
                {eq ? `${eq} · ` : ''}{noms[e.id]}
              </button>
            );
          })}
        </div>
        <button type="button" className="btn principal-btn plein" style={{ minHeight: 56, fontSize: '1.1rem' }} disabled={!compo.A.ids.length || !compo.B.ids.length} onClick={() => setEquipes(compo)}>▶ Commencer le match</button>
      </div>
    );
  }

  // ------------------------------------------------------------ Match en cours
  const ajouter = async (k) => {
    const e = eleves.find((x) => x.id === joueur);
    setJoueur(null);
    if (!e || !ecriture) return;
    try { navigator.vibrate?.(40); } catch { /* sans vibreur */ }
    await saisir([e], k, 1, (Number(valeurDe(e.id, k.id)) || 0) + 1);
    setDernier(`${k.libelle} · ${noms[e.id]}`);
  };
  const colonne = (eq) => {
    const ids = equipes[eq].ids.filter((id) => eleves.some((e) => e.id === id));
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', alignContent: 'start', gap: 6, minWidth: 0 }} data-equipe={eq}>
        <div style={{ background: COULEURS[eq], color: '#fff', borderRadius: 12, padding: '8px 12px', textAlign: 'center' }}>
          <div style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{equipes[eq].nom}</div>
          {but && <div style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1.1 }} data-score>{total(ids, but)}</div>}
        </div>
        {ids.map((id) => {
          const e = eleves.find((x) => x.id === id);
          return (
            <button key={id} type="button" onClick={() => setJoueur(id)} data-joueur={id}
              style={{ minHeight: 64, borderRadius: 12, border: `3px solid ${COULEURS[eq]}`, background: joueur === id ? COULEURS[eq] : '#fff', color: joueur === id ? '#fff' : 'inherit', cursor: 'pointer', padding: '6px 10px', textAlign: 'left', opacity: grise(e) ? 0.5 : 1 }}>
              <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{noms[id]}</div>
              <div className="ligne" style={{ gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                {compteurs.map((k) => {
                  const v = Number(valeurDe(id, k.id)) || 0;
                  return v ? <span key={k.id} title={k.libelle} style={{ background: k.couleur || 'var(--bleu)', color: '#fff', borderRadius: 999, padding: '0 8px', fontSize: '.8rem', fontWeight: 700 }}>{abreger(k.libelle)} {v}</span> : null;
                })}
              </div>
            </button>
          );
        })}
      </div>
    );
  };
  const choisi = eleves.find((x) => x.id === joueur);
  const equipeChoisie = choisi && (equipes.A.ids.includes(choisi.id) ? 'A' : 'B');
  return (
    <div className="pile">
      <div className="ligne entre">
        <span className="petit muet">Touchez un joueur, puis l’action.{dernier ? <> Dernière : <strong>{dernier}</strong></> : null}</span>
        <button type="button" className="btn discret petit" onClick={() => { if (window.confirm('Changer la composition des équipes ? Les saisies déjà faites sont gardées.')) { setCompo(equipes); setEquipes(null); } }}>Modifier les équipes</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>{colonne('A')}{colonne('B')}</div>
      {choisi && (
        <div role="dialog" aria-label={`Action pour ${noms[choisi.id]}`} onClick={() => setJoueur(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 300, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div className="carte pile" onClick={(x) => x.stopPropagation()} style={{ width: 'min(640px, 100%)', margin: 0, borderRadius: '18px 18px 0 0', paddingBottom: 'calc(16px + env(safe-area-inset-bottom))', marginBottom: 'var(--hauteur-onglets-bas, 0px)', borderTop: `10px solid ${COULEURS[equipeChoisie]}`, gap: 8 }}>
            <div className="ligne entre"><strong style={{ fontSize: '1.3rem' }}>{noms[choisi.id]} <span className="muet petit">· {equipes[equipeChoisie].nom}</span></strong>
              <button type="button" className="btn discret" onClick={() => setJoueur(null)}>✕ Fermer</button></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {compteurs.map((k) => (
                <button key={k.id} type="button" onClick={() => ajouter(k)} data-action={k.id}
                  style={{ minHeight: 88, borderRadius: 14, border: 0, background: k.couleur || 'var(--bleu)', color: '#fff', fontSize: '1.25rem', fontWeight: 800, cursor: 'pointer', boxShadow: '0 3px 0 rgba(0,0,0,.2)' }}>
                  +1 {k.libelle}<br /><span style={{ fontSize: '.9rem', fontWeight: 600, opacity: 0.9 }}>actuel : {Number(valeurDe(choisi.id, k.id)) || 0}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Étiquette courte d'un compteur : « Tir cadré » → « TC », « But » → « But ». */
function abreger(libelle) {
  const mots = libelle.split(/[\s–-]+/).filter((m) => m.length > 1);
  return mots.length === 1 ? (mots[0].length <= 5 ? mots[0] : `${mots[0].slice(0, 3)}.`) : mots.map((m) => m[0].toUpperCase()).join('').slice(0, 3);
}
