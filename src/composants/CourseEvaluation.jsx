import { useEffect, useRef, useState } from 'react';
import { useAction, useListe } from '../outils/useDonnees.js';
import { useCourseEnDirect } from '../outils/useCourseEnDirect.js';
import { minSec } from '../outils/format.js';
import { preparerSon } from '../outils/bip.js';
import { garderOutil, lireOutil } from '../../lib/accesDonnees.js';
import { garderParcours, saisirObservation } from '../../lib/serviceResultats.js';
import { reglagesEfficience } from '../../lib/efficience.js';
import { estEfficience } from '../../lib/bareme.js';
import { creerBalises, problemeParcours } from '../../lib/orientation.js';
import { appliquerCarton, apprendreMotifs, attribuerSignes, problemeCarton } from '../../lib/cartonOrientation.js';
import * as ce from '../../lib/courseEvaluation.js';
import { Course } from '../pages/outils/CourseOrientation.jsx';
import { PreparerCartons } from '../pages/outils/CartonsOrientation.jsx';
import Icone from './Icone.jsx';

const competenceDe = (ev) => (ev?.copieCriteres?.competences || []).find(estEfficience);
const cleOutil = (ev) => `orientation:${ev.id}`;
const enOrdre = (eleves) => [...eleves].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));

// ---------------------------------------------------------------- Balises, affiches et fiches des élèves
/** Balises de l'épreuve et impressions, gardées dans l'évaluation. */
export function BalisesEpreuve({ evaluation: ev, eleves, ecriture, dehors = 0, ouvert = false }) {
  const parcours = ce.parcoursEpreuve(ev);
  const { balises } = parcours;
  const { donnees: evaluations } = useListe('Evaluation', {}, ecriture);
  const { erreur, enCours, executer } = useAction();
  const [brouillon, setBrouillon] = useState(null); // numéros en cours de saisie
  if (!competenceDe(ev)) return null;
  const modifiable = ecriture && ev.statut !== 'cloturee';
  const imprime = balises.some((b) => b.signe);
  const autres = [
    ...evaluations.filter((x) => x.id !== ev.id && x.epreuve?.parcours).map((x) => ({ cle: x.id, nom: x.nom, parcours: x.epreuve.parcours })),
    ...(lireOutil('orientation')?.parcours || []).map((p) => ({ cle: p.id, nom: `${p.nom} (outil)`, parcours: p })),
  ].filter((x) => x.parcours.balises?.some((b) => b.signe) && !problemeCarton(x.parcours.balises));
  const garder = (champs) => garderParcours(ev.id, { parcours: { nom: parcours.nom, balises, ...champs } });
  const confirmer = () => !imprime || window.confirm('Les numéros des balises vont changer : il faudra réimprimer les affiches et les fiches. Continuer ?');
  const nommer = (e) => (e.target.value.trim() && e.target.value.trim() !== parcours.nom ? executer(() => garder({ nom: e.target.value.trim() })) : null);
  const combien = (e) => {
    const n = Number(e.target.value);
    if (n === balises.length || !(n >= 1)) { e.target.value = balises.length; return; }
    if (imprime && !window.confirm('Le nombre de balises change : il faudra réimprimer les fiches. Les affiches des balises gardées restent bonnes. Continuer ?')) { e.target.value = balises.length; return; }
    executer(() => garder({ balises: ce.changerNombre(balises, n) }));
  };
  const premier = (e) => {
    const n = Number(e.target.value);
    if (String(n) === String(balises[0].numero) || !(n >= 1) || !confirmer()) { e.target.value = balises[0].numero; return; }
    executer(() => garder({ balises: creerBalises(balises.length, n).map((b, i) => ({ ...balises[i], numero: b.numero })) }));
  };
  const enregistrerNumeros = () => executer(async () => {
    const nouvelles = balises.map((b, i) => ({ ...b, numero: String(brouillon[i]).trim() }));
    const probleme = problemeParcours(nouvelles);
    if (probleme) throw new Error(probleme);
    if (!confirmer()) return;
    await garder({ balises: nouvelles });
    setBrouillon(null);
  });
  const equipes = ce.completerEquipes(ev.epreuve?.equipes, eleves);
  const noms = ce.nomsFiches(eleves);
  const nomsEquipes = Object.fromEntries(equipes.map((q, i) => [i + 1, q.map((id) => noms[id]).join(' et ')]));
  const donnerSignes = async (p, nouveaux = false) => {
    const marquees = attribuerSignes(nouveaux ? balises.map(({ signe, ...b }) => b) : balises);
    await garderParcours(ev.id, { parcours: { nom: parcours.nom, balises: marquees }, equipes });
    return marquees;
  };
  return (
    <details className="carte" data-balises-epreuve open={ouvert || undefined}>
      <summary className="co-resume"><Icone nom="qr" /> Balises, équipes et fiches · {balises.length} balise{balises.length > 1 ? 's' : ''}</summary>
      <fieldset disabled={!modifiable || enCours} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {autres.length > 0 && (
          <label className="champ"><span>Reprendre les balises déjà imprimées d’un autre parcours</span>
            <select value="" onChange={(e) => { const a = autres.find((x) => x.cle === e.target.value); if (a && (!imprime || window.confirm('Remplacer les balises de cette épreuve ? Les fiches déjà imprimées ne seront plus lisibles.'))) executer(() => garder({ nom: a.parcours.nom, balises: a.parcours.balises })); }}>
              <option value="">Choisir…</option>{autres.map((a) => <option key={a.cle} value={a.cle}>{a.nom} · {a.parcours.balises.length} balises</option>)}
            </select>
          </label>
        )}
        <div className="grille">
          <label className="champ"><span>Nom du parcours</span><input key={`n${parcours.nom}`} defaultValue={parcours.nom} maxLength={60} onBlur={nommer} /></label>
          <label className="champ"><span>Nombre de balises (16 au plus)</span><input key={`b${balises.length}`} type="number" min="1" max="16" inputMode="numeric" defaultValue={balises.length} onBlur={combien} data-nombre-balises /></label>
          <label className="champ"><span>Numéro de la première</span><input key={`p${balises[0].numero}`} type="number" min="1" inputMode="numeric" defaultValue={balises[0].numero} onBlur={premier} /></label>
        </div>
        <details onToggle={(e) => { e.stopPropagation(); setBrouillon(e.currentTarget.open ? balises.map((b) => b.numero) : null); }}>
          <summary className="co-resume">Changer les numéros un par un</summary>
          {brouillon?.length === balises.length && (
            <>
              <div className="co-numeros">{brouillon.map((n, i) => <input key={i} aria-label={`Numéro de la balise ${i + 1}`} value={n} maxLength={6} inputMode="numeric" onChange={(e) => setBrouillon(brouillon.map((x, k) => (k === i ? e.target.value : x)))} />)}</div>
              <button type="button" className="btn" onClick={enregistrerNumeros}>Enregistrer les numéros</button>
            </>
          )}
        </details>
        {erreur && <div className="message erreur" role="alert">{erreur}</div>}
        <Equipes evaluation={ev} eleves={eleves} equipes={equipes} noms={noms} garder={(liste) => executer(() => garderParcours(ev.id, { equipes: liste }))} />
        <PreparerCartons parcours={parcours} dehors={dehors} donnerSignes={donnerSignes} noms={nomsEquipes}
          apprendre={(_id, _empreinte, trous) => executer(() => garder({ balises: apprendreMotifs(balises, trous) }))} />
      </fieldset>
    </details>
  );
}

/** Équipes de la classe, en solo ou en duo : leur numéro est celui de la fiche. */
function Equipes({ evaluation, eleves, equipes, noms, garder }) {
  const [mixite, setMixite] = useState(false);
  const duos = equipes.filter((q) => q.length > 1).length;
  const nombre = equipes.filter((q) => q.length).length;
  const refaire = (f) => window.confirm('Refaire toutes les équipes de cette classe ? Les fiches déjà imprimées avec des prénoms ne correspondront plus.') && garder(f());
  if (!eleves.length) return <div className="message alerte">Aucun élève dans cette classe : ajoutez-les pour former les équipes.</div>;
  return (
    <details data-equipes-epreuve>
      <summary className="co-resume">{nombre} équipe{nombre > 1 ? 's' : ''} : {nombre - duos} solo, {duos} duo{duos > 1 ? 's' : ''}</summary>
      {lireOutil(cleOutil(evaluation))?.course && <div className="message info">Une course est déjà préparée : un changement ici vaudra pour la prochaine.</div>}
      <div className="ligne">
        <button type="button" className="btn" onClick={() => refaire(() => ce.equipesSolo(eleves))} data-tous-solo>Tous en solo</button>
        <button type="button" className="btn" onClick={() => refaire(() => ce.equipesDuo(eleves, { mixite }))} data-duos><Icone nom="des" /> Duos au hasard</button>
        <label className="case"><input type="checkbox" checked={mixite} onChange={(e) => setMixite(e.target.checked)} />Duos mixtes si possible</label>
      </div>
      <p className="petit muet">Ou choisissez l’équipe de chaque élève, deux élèves au plus par équipe.</p>
      <div className="co-equipes-eleves">
        {enOrdre(eleves).map((e) => {
          const numero = ce.numeroDe(equipes, e.id);
          return (
            <label key={e.id} className="co-membre"><span>{noms[e.id]}</span>
              <select aria-label={`Équipe de ${noms[e.id]}`} value={numero} onChange={(v) => garder(ce.changerEquipe(equipes, e.id, Number(v.target.value)))}>
                {Array.from({ length: Math.max(ce.NB_FICHES, equipes.length) }, (_, i) => i + 1).map((k) => <option key={k} value={k} disabled={k !== numero && (equipes[k - 1]?.length || 0) >= ce.TAILLE_MAX}>Éq. {k}</option>)}
              </select>
            </label>
          );
        })}
      </div>
    </details>
  );
}

// ---------------------------------------------------------------- Course : départ, retours, lecture des fiches
/** Course des élèves de l'évaluation. Chaque retour contrôlé écrit aussitôt les balises et le temps dans l'évaluation. */
export function CourseEvaluation({ evaluation: ev, eleves, indisponible, valeurDe, ecriture, afficher, mesures }) {
  const competence = competenceDe(ev);
  const { limite } = reglagesEfficience(competence, ev);
  const [x, setX] = useState(() => ({ course: null, envoyes: {}, lirePoincons: true, ...lireOutil(cleOutil(ev)) }));
  const [erreurGarde, setErreurGarde] = useState(null);
  const [erreurEnvoi, setErreurEnvoi] = useState(null);
  const [tour, setTour] = useState(0);
  const occupe = useRef(false);
  // Tant que l'enseignant n'a rien décoché : l'appel du jour (absents, dispensés) et les inaptes.
  const [choixAbsents, setAbsents] = useState(null);
  const absents = choixAbsents ?? eleves.filter(indisponible).map((e) => e.id);
  const { erreur, enCours, executer } = useAction();
  // Le temps limite et les motifs des affiches restent ceux de l'épreuve, même s'ils changent après la préparation du départ.
  const vivante = (c) => ce.suivreEpreuve(c, ce.parcoursEpreuve(ev).balises, limite);
  const course = x.course && vivante(x.course);
  const { maintenant, setMaintenant, bilan, dehors } = useCourseEnDirect(course);

  useEffect(() => { try { garderOutil(cleOutil(ev), x); setErreurGarde(null); } catch (e) { setErreurGarde(e.message); } }, [x]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remontée automatique : un envoi à la fois ; ce qui change pendant l'envoi part au tour suivant.
  useEffect(() => {
    if (!ecriture || !course || occupe.current) return;
    const connus = new Set(eleves.map((e) => e.id));
    const liste = ce.resultatsAEnvoyer(course, x.envoyes).filter((r) => connus.has(r.eleveId));
    if (!liste.length) return;
    occupe.current = true;
    (async () => {
      try {
        for (const r of liste) {
          for (const [critereId, valeur] of [[competence.efficience.balises, r.balises], [competence.efficience.temps, r.temps]]) {
            const avant = valeurDe(r.eleveId, critereId);
            if (avant !== valeur) await saisirObservation({ evaluationId: ev.id, eleveId: r.eleveId, critereId, valeur }, avant);
          }
        }
        setX((s) => ({ ...s, envoyes: { ...s.envoyes, ...Object.fromEntries(liste.map((r) => [r.eleveId, r.signature])) } }));
        setErreurEnvoi(null);
        occupe.current = false;
        setTour((t) => t + 1);
      } catch (e) { occupe.current = false; setErreurEnvoi(e.message); }
    })();
  }, [x.course, x.envoyes, tour, ecriture]); // eslint-disable-line react-hooks/exhaustive-deps

  const noms = ce.nomsFiches(eleves);
  const agir = (f) => { const t = Date.now(); setMaintenant(t); setX((s) => ({ ...s, course: f(vivante(s.course), t) })); };
  const lireCarton = (numero, etats, forcer) => {
    const t = Date.now();
    agir((c) => appliquerCarton(c, numero, etats, t, { forcer }).course);
    return appliquerCarton(course, numero, etats, t, { forcer });
  };
  const equipes = ce.completerEquipes(ev.epreuve?.equipes, eleves);
  const presents = eleves.filter((e) => !absents.includes(e.id)).map((e) => e.id);
  const creer = () => executer(async () => {
    await garderParcours(ev.id, { parcours: { nom: ce.parcoursEpreuve(ev).nom, balises: ce.parcoursEpreuve(ev).balises }, equipes });
    setX((s) => ({ ...s, envoyes: {}, course: ce.creerCourseEleves({ evaluation: ev, equipes, presents, limite }, Date.now()) }));
  });
  const ajouter = (id) => executer(async () => {
    const r = ce.ajouterEleve(course, equipes, id);
    await garderParcours(ev.id, { equipes: r.equipes });
    agir((c) => ce.ajouterEleve(c, equipes, id).course);
    afficher(`${noms[id]} : équipe ${ce.numeroDe(r.equipes, id)}`);
  });
  const nouvelle = () => window.confirm('Préparer une nouvelle course ? Les chronos seront effacés. Les résultats déjà dans l’évaluation restent, et seront remplacés quand un élève courra de nouveau.') && setX((s) => ({ ...s, course: null, envoyes: {} }));
  const prets = ce.parcoursEpreuve(ev).balises.every((b) => b.signe);
  const hors = course ? eleves.filter((e) => !course.equipes.some((q) => q.eleveIds.includes(e.id))) : [];
  const attendus = course ? course.equipes.filter((e) => e.sorties.length && e.sorties.at(-1).retour !== null && !ce.estControle(e)) : [];
  // Résultat changé à la main dans « Par élève » : la carte de la course l'indique au lieu de le contredire en silence.
  const corrige = (e) => e.eleveIds.map((id) => {
    const [b, t] = [competence.efficience.balises, competence.efficience.temps].map((k) => valeurDe(id, k));
    return b === null || t === null || x.envoyes[id] === `${b}|${t}` ? null : `${noms[id]}, ${b} balise${b > 1 ? 's' : ''} en ${minSec(t)}`;
  }).filter(Boolean).join(' ; ');
  const alertes = [erreur, erreurGarde].filter(Boolean).map((t) => <div key={t} className="message erreur" role="alert">{t}</div>);

  if (!course) {
    return (
      <div className="pile" data-course-evaluation>
        {alertes}
        <div className="carte pile">
          <h3 style={{ marginTop: 0 }}>Élèves au départ</h3>
          <p className="petit muet" style={{ margin: 0 }}>{limite > 0 ? `Retour en ${limite} min` : 'Sans temps limite'}. En duo, les deux élèves reçoivent le même résultat ; si l’un est absent, l’autre court seul.</p>
          {!prets && <div className="message info" style={{ margin: 0 }} data-sans-fiches>Pour lire les fiches avec la caméra, imprimez d’abord les affiches et les fiches ci-dessus. Sans fiches, vous toucherez les balises à la main.</div>}
          <details>
            <summary className="co-resume">{presents.length} élève(s) présent(s) sur {eleves.length} : décocher les absents</summary>
            <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 4 }}>
              {eleves.map((e) => <label key={e.id} className="case"><input type="checkbox" checked={!absents.includes(e.id)} onChange={(v) => setAbsents(v.target.checked ? absents.filter((i) => i !== e.id) : [...absents, e.id])} />{e.prenom} {e.nom}</label>)}
            </div>
          </details>
          <button type="button" className="btn principal-btn geant" disabled={!presents.length || enCours} onClick={creer} data-preparer-depart>Préparer le départ ({presents.length})</button>
        </div>
      </div>
    );
  }
  return (
    <div className="pile" data-course-evaluation onPointerDown={preparerSon}>
      {alertes}
      {erreurEnvoi && <div className="message erreur" role="alert">Résultats non enregistrés dans l’évaluation : {erreurEnvoi} <button type="button" className="btn" onClick={() => setTour((t) => t + 1)}>Réessayer</button></div>}
      {attendus.length > 0 && <div className="message alerte" data-attendus>Rentrés, balises pas encore contrôlées : {attendus.map((e) => `équipe ${e.numero} (${e.eleveIds.map((id) => noms[id]).filter(Boolean).join(', ')})`).join(', ')}.</div>}
      <Course course={course} bilan={bilan} maintenant={maintenant} agir={agir} afficher={afficher} lireCarton={lireCarton}
        nomsEquipe={(ids) => ids.map((id) => noms[id]).filter(Boolean).join(', ')} individuel
        lirePoincons={x.lirePoincons} changerPoincons={(lirePoincons) => setX((s) => ({ ...s, lirePoincons }))}
        complement={(e) => (
          <>
            {ce.estControle(e) && e.sorties.at(-1)?.retour ? <>{mesures(e.eleveIds[0])}<span className="petit muet" data-envoye>{!e.eleveIds.every((id) => x.envoyes[id]) ? 'Enregistrement…' : corrige(e) ? `Dans l’évaluation, corrigé à la main : ${corrige(e)}` : 'Dans l’évaluation'}</span></> : null}
            {e.sorties.at(-1)?.retour && !ce.estControle(e) ? <button type="button" className="btn discret" onClick={() => agir((c) => ce.aucuneBalise(c, e.id))} data-aucune>Aucune balise trouvée</button> : null}
          </>
        )} />
      {hors.length > 0 && (
        <label className="champ"><span>Ajouter un élève au départ</span>
          <select value="" disabled={enCours} onChange={(e) => e.target.value && ajouter(e.target.value)} data-ajouter-eleve><option value="">Choisir…</option>{hors.map((e) => <option key={e.id} value={e.id}>{e.prenom} {e.nom}</option>)}</select>
        </label>
      )}
      <button type="button" className="btn" disabled={dehors > 0} onClick={nouvelle} data-nouvelle-course><Icone nom="reprendre" /> Nouvelle course</button>
      {dehors > 0 && <p className="petit muet" style={{ margin: 0 }}>Nouvelle course possible quand tout le monde est rentré.</p>}
    </div>
  );
}
