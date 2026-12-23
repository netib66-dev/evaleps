import { useEffect, useState } from 'react';
import { nomsCourts } from '../outils/ChoixEleves.jsx';
import { estParAction } from '../../../lib/bareme.js';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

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
  // Compteurs d'actions (gros boutons) ; « match joué / gagné » se remplissent avec « Fin du match ».
  const compteurs = criteres.filter((k) => k.compteur && !k.role);
  const critJoue = criteres.find((k) => k.role === 'matchJoue');
  const critGagne = criteres.find((k) => k.role === 'matchGagne');
  const [fin, setFin] = useState(false);
  // Gardien : chaque tir de l'équipe adverse lui compte un tir adverse, chaque but un but encaissé.
  const critTirAdv = criteres.find((k) => k.role === 'tirAdverse');
  const critEncaisse = criteres.find((k) => k.role === 'butEncaisse');
  const critTitulaire = criteres.find((k) => k.role === 'gardienTitulaire');
  const [annulables, setAnnulables] = useState([]);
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
              {critTirAdv && (
                <select aria-label={`Gardien de l’équipe ${eq}`} value={compo[eq].gardien || ''} onChange={(e) => setCompo({ ...compo, [eq]: { ...compo[eq], gardien: e.target.value || null } })}>
                  <option value="">Gardien : aucun</option>
                  {compo[eq].ids.map((id) => <option key={id} value={id}>{noms[id]}</option>)}
                </select>
              )}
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
        <button type="button" className="btn principal-btn plein" style={{ minHeight: 56, fontSize: '1.1rem' }} disabled={!compo.A.ids.length || !compo.B.ids.length} onClick={() => setEquipes({ A: { ...compo.A, gardienChange: false }, B: { ...compo.B, gardienChange: false } })}><Icone nom="lecture" /> Commencer le match</button>
      </div>
    );
  }

  // ------------------------------------------------------------ Match en cours
  const ajouter = async (k) => {
    const e = eleves.find((x) => x.id === joueur);
    setJoueur(null);
    if (!e || !ecriture) return;
    try { navigator.vibrate?.(40); } catch { /* sans vibreur */ }
    const faites = [];
    const plus1 = async (eleve, critere) => {
      const avant = valeurDe(eleve.id, critere.id);
      faites.push({ eleve, critere, avant });
      await saisir([eleve], critere, 1, (Number(avant) || 0) + 1);
    };
    await plus1(e, k);
    let texte = `${k.libelle} · ${noms[e.id]}`;
    const eq = equipes.A.ids.includes(e.id) ? 'A' : 'B';
    const gardienAdverse = eleves.find((x) => x.id === equipes[eq === 'A' ? 'B' : 'A'].gardien);
    // Gardien adverse : seuls les tirs cadrés et les buts comptent (un tir non cadré, à points négatifs, ne compte pas).
    if (gardienAdverse && estParAction(k) && Number(k.bareme?.points) > 0) {
      if (critTirAdv) await plus1(gardienAdverse, critTirAdv);
      if (critEncaisse && /^but/i.test(k.libelle)) await plus1(gardienAdverse, critEncaisse);
      texte += ` (gardien : ${noms[gardienAdverse.id]})`;
    }
    setAnnulables(faites);
    setDernier(texte);
  };
  const annulerDerniere = async () => {
    for (const { eleve, critere, avant } of [...annulables].reverse()) await saisir([eleve], critere, 1, avant ?? null);
    setAnnulables([]); setDernier('action annulée');
  };
  // Un changement de gardien en cours de match : le gardien n'est pas « tout le match ».
  const changerGardien = (eq, id) => setEquipes((x) => ({ ...x, [eq]: { ...x[eq], gardien: id || null, gardienChange: true } }));
  const colonne = (eq) => {
    const ids = equipes[eq].ids.filter((id) => eleves.some((e) => e.id === id));
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', alignContent: 'start', gap: 6, minWidth: 0 }} data-equipe={eq}>
        <div style={{ background: COULEURS[eq], color: '#fff', borderRadius: 12, padding: '8px 12px', textAlign: 'center' }}>
          <div style={{ fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{equipes[eq].nom}</div>
          {but && <div style={{ fontSize: '2.4rem', fontWeight: 900, lineHeight: 1.1 }} data-score>{total(ids, but)}</div>}
          {critTirAdv && (
            <select aria-label={`Gardien de ${equipes[eq].nom}`} value={equipes[eq].gardien || ''} onChange={(e) => changerGardien(eq, e.target.value)} style={{ marginTop: 4, width: '100%', fontWeight: 700, color: 'var(--texte, #1b2733)', background: '#fff' }}>
              <option value="">Gardien : aucun</option>
              {ids.map((id) => <option key={id} value={id}>{noms[id]}</option>)}
            </select>
          )}
          {critTitulaire && equipes[eq].gardien && (
            <div className="petit" style={{ marginTop: 4, opacity: 0.95 }} data-titulaire={eq}>
              {avecIcone(equipes[eq].gardienChange ? 'Gardien changé : barème commun' : '🧤 Gardien tout le match (si pas de changement)')}
            </div>
          )}
        </div>
        {ids.map((id) => {
          const e = eleves.find((x) => x.id === id);
          return (
            <button key={id} type="button" onClick={() => setJoueur(id)} data-joueur={id}
              style={{ minHeight: 64, borderRadius: 12, border: `3px solid ${COULEURS[eq]}`, background: joueur === id ? COULEURS[eq] : '#fff', color: joueur === id ? '#fff' : 'inherit', cursor: 'pointer', padding: '6px 10px', textAlign: 'left', opacity: grise(e) ? 0.5 : 1 }}>
              <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{equipes[eq].gardien === id ? <><Icone nom="gardien" /> </> : ''}{noms[id]}</div>
              <div className="ligne" style={{ gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                {[...compteurs, ...[critTirAdv, critEncaisse].filter(Boolean)].map((k) => {
                  const v = Number(valeurDe(id, k.id)) || 0;
                  return v ? <span key={k.id} title={k.libelle} style={{ background: k.couleur || 'var(--bleu)', color: '#fff', borderRadius: 999, padding: '0 8px', fontSize: '.8rem', fontWeight: 700 }}>{k.role === 'tirAdverse' ? 'Tirs adv.' : k.role === 'butEncaisse' ? 'Enc.' : abreger(k.libelle)} {v}</span> : null;
                })}
              </div>
            </button>
          );
        })}
      </div>
    );
  };
  const scoreDe = (eq) => (but ? total(equipes[eq].ids, but) : 0);
  const terminer = async (gagnant) => {
    setFin(false);
    if (!ecriture || !critJoue) return;
    const tous = ['A', 'B'].flatMap((eq) => equipes[eq].ids.map((id) => [eq, eleves.find((x) => x.id === id)])).filter(([, e]) => e && !grise(e));
    for (const [eq, e] of tous) {
      await saisir([e], critJoue, 1, (Number(valeurDe(e.id, critJoue.id)) || 0) + 1);
      if (critGagne && eq === gagnant) await saisir([e], critGagne, 1, (Number(valeurDe(e.id, critGagne.id)) || 0) + 1);
      // Gardien tout le match : reconnu seul, s'il n'y a pas eu de changement de gardien dans son équipe.
      if (critTitulaire) {
        const titulaire = equipes[eq].gardien === e.id && !equipes[eq].gardienChange;
        const avant = [true, 'true'].includes(valeurDe(e.id, critTitulaire.id));
        if (titulaire !== avant) await saisir([e], critTitulaire, 1, titulaire);
      }
    }
    setDernier(gagnant ? `Match gagné par ${equipes[gagnant].nom}` : 'Match nul');
    setCompo(equipes); setEquipes(null);
  };
  const choisi = eleves.find((x) => x.id === joueur);
  const equipeChoisie = choisi && (equipes.A.ids.includes(choisi.id) ? 'A' : 'B');
  return (
    <div className="pile">
      <div className="ligne entre">
        <span className="petit muet">Touchez un joueur, puis l’action.{dernier ? <> Dernière : <strong>{dernier}</strong></> : null}
          {annulables.length > 0 && <button type="button" className="btn petit" style={{ marginLeft: 8 }} onClick={annulerDerniere}><Icone nom="annuler" /> Annuler la dernière action</button>}</span>
        <button type="button" className="btn discret petit" onClick={() => { if (window.confirm('Changer la composition des équipes ? Les saisies déjà faites sont gardées.')) { setCompo(equipes); setEquipes(null); } }}>Modifier les équipes</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>{colonne('A')}{colonne('B')}</div>
      {critJoue && <button type="button" className="btn plein" style={{ minHeight: 56, fontSize: '1.1rem', fontWeight: 800 }} onClick={() => setFin(true)}><Icone nom="fin" /> Fin du match</button>}
      {fin && (
        <div role="dialog" aria-label="Fin du match" onClick={() => setFin(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left))' }}>
          <div className="carte" onClick={(x) => x.stopPropagation()} style={{ width: 'min(520px, 100%)', margin: 0, display: 'grid', gap: 10 }}>
            <strong style={{ fontSize: '1.3rem' }}>Qui a gagné ?</strong>
            {but && <span className="muet">Score : {equipes.A.nom} {scoreDe('A')} – {scoreDe('B')} {equipes.B.nom}</span>}
            {['A', 'B'].map((eq) => (
              <button key={eq} type="button" data-gagnant={eq} onClick={() => terminer(eq)}
                style={{ minHeight: 72, borderRadius: 14, border: 0, background: COULEURS[eq], color: '#fff', fontSize: '1.25rem', fontWeight: 800, cursor: 'pointer', outline: but && scoreDe(eq) > scoreDe(eq === 'A' ? 'B' : 'A') ? '4px solid #f5c518' : 'none' }}>
                <Icone nom="score" /> {equipes[eq].nom}
              </button>
            ))}
            <button type="button" className="btn" style={{ minHeight: 56 }} data-gagnant="nul" onClick={() => terminer(null)}>Match nul</button>
            <span className="petit muet">Chaque joueur compte un match joué ; ceux de l’équipe gagnante, un match gagné. Les équipes restent prêtes pour le match suivant.</span>
            <button type="button" className="btn discret" onClick={() => setFin(false)}>Annuler</button>
          </div>
        </div>
      )}
      {choisi && (
        <div role="dialog" aria-label={`Action pour ${noms[choisi.id]}`} onClick={() => setJoueur(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 300, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: '0 env(safe-area-inset-right) 0 env(safe-area-inset-left)' }}>
          <div className="carte" onClick={(x) => x.stopPropagation()} style={{ width: 'min(640px, 100%)', margin: 0, display: 'grid', borderRadius: '18px 18px 0 0', paddingBottom: 'calc(16px + env(safe-area-inset-bottom))', marginBottom: 'var(--hauteur-onglets-bas, 0px)', borderTop: `10px solid ${COULEURS[equipeChoisie]}`, gap: 8 }}>
            <div className="ligne entre"><strong style={{ fontSize: '1.3rem' }}>{noms[choisi.id]} <span className="muet petit">· {equipes[equipeChoisie].nom}</span></strong>
              <button type="button" className="btn discret" onClick={() => setJoueur(null)}><Icone nom="fermer" /> Fermer</button></div>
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
