import { useEffect, useRef, useState } from 'react';
import { useAction } from '../../outils/useDonnees.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, vibrer } from '../../outils/bip.js';
import * as ca from '../../../lib/cartonOrientation.js';
import { estDehors } from '../../../lib/orientation.js';
import { telechargerAffiches, telechargerFiches, telechargerFichesEleves, telechargerModele } from '../../../lib/cartonPdf.js';
import LecteurCarton from './LecteurCarton.jsx';
import Icone from '../../composants/Icone.jsx';

const CONSEILS = {
  cadrage: 'Montrez la fiche entière, avec ses quatre carrés noirs.',
  loin: 'Approchez la fiche de la caméra.',
};
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Dessin des trous appris pour chaque pince : l'enseignant vérifie d'un coup d'œil. */
function Motifs({ balises, trous }) {
  return (
    <div className="co-motifs" data-motifs>
      {balises.map((b, i) => (
        <figure key={b.numero}>
          <svg viewBox={`0 0 ${ca.CASE} ${ca.CASE}`} role="img" aria-label={`Balise ${b.numero} : ${pluriel(trous[i]?.length || 0, 'trou')}`}>
            {(trous[i] || []).map(([x, y], k) => <circle key={k} cx={x} cy={y} r="0.6" />)}
          </svg>
          <figcaption>{b.numero}{!trous[i]?.length && <span className="co-alerte"> ?</span>}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Motifs 3 × 3 des balises, comme sur les affiches. */
function Signes({ balises }) {
  return (
    <div className="co-motifs" data-signes>
      {balises.map((b) => (
        <figure key={b.numero}>
          <svg viewBox="-0.4 -0.4 12.8 12.8" aria-hidden="true">
            {ca.carresNoirs(b.signe).map((noir, k) => <rect key={k} x={4.2 * (k % 3)} y={4.2 * Math.floor(k / 3)} width="3.6" height="3.6" className={noir ? 'noir' : 'blanc'} />)}
          </svg>
          <figcaption>{b.numero}</figcaption>
        </figure>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Préparer : motifs, impression, pinces (facultatif)
// `eleves` ([{ id, numero, nom }]) : une fiche par élève, dans une évaluation ; sinon une fiche par équipe.
export function PreparerCartons({ parcours, nbEquipes = 0, dehors, donnerSignes, apprendre, eleves = null }) {
  const [nombre, setNombre] = useState(null);
  const { erreur, enCours, executer } = useAction();
  const { balises } = parcours;
  const probleme = ca.problemeCarton(balises);
  const n = nombre ?? Math.max(nbEquipes, 12);
  const prets = balises.every((b) => b.signe);
  // Les motifs sont créés à la première impression, puis gardés : les affiches restent valables d'une classe à l'autre.
  const affiches = () => executer(async () => telechargerAffiches({ ...parcours, balises: await donnerSignes(parcours) }));
  const fiches = () => executer(async () => { await donnerSignes(parcours); await telechargerFiches(parcours, Math.min(60, Math.floor(Number(n)))); });
  const [avecNoms, setAvecNoms] = useState(true);
  const [pour, setPour] = useState('');
  const fichesEleves = () => executer(async () => {
    await donnerSignes(parcours);
    await telechargerFichesEleves(parcours, eleves.filter((e) => !pour || e.id === pour).map((e) => ({ numero: e.numero, nom: avecNoms ? e.nom : '' })));
  });
  const changer = () => { if (window.confirm('Changer tous les motifs ? Il faudra imprimer de nouvelles affiches de balises.')) donnerSignes(parcours, true); };
  if (probleme) return <div className="message alerte" data-cartons>{probleme}</div>;

  return (
    <div className="pile" data-cartons>
      <p className="muet" style={{ marginBottom: 0 }}>À chaque balise, {eleves ? 'l’élève' : 'l’équipe'} recopie un motif avec des croix et poinçonne sa fiche. Au retour, la caméra lit les croix : {eleves ? 'le temps et les balises vont seuls dans l’évaluation' : 'l’heure et les balises se remplissent seules'}, sans réseau. Le poinçon prouve le passage.</p>
      <h3>1. Affiches des balises</h3>
      <div className="ligne">
        <button type="button" className="btn" disabled={enCours} onClick={affiches} data-imprimer-affiches><Icone nom="pdf" /> Affiches (PDF)</button>
        {prets && <button type="button" className="btn discret" disabled={dehors > 0} onClick={changer}>Changer les motifs</button>}
      </div>
      <p className="petit muet" style={{ marginBottom: 0 }}>Une affiche par balise, avec son motif. Accrochez la pince à côté.</p>
      {!prets && balises.some((b) => b.signe) && <div className="message alerte" style={{ marginBottom: 0 }}>Sans motif : balise {balises.filter((b) => !b.signe).map((b) => b.numero).join(', ')}. Imprimez de nouveau les affiches ; les autres motifs ne changent pas.</div>}
      {prets && <details><summary className="co-resume">Voir les motifs</summary><Signes balises={balises} /></details>}
      <h3>2. Fiches des {eleves ? 'élèves' : 'équipes'}</h3>
      {eleves && !eleves.length && <div className="message alerte" style={{ marginBottom: 0 }}>Aucun élève dans cette classe.</div>}
      {eleves?.length > 0 && (
        <>
          <div className="ligne">
            <select aria-label="Fiches à imprimer" value={pour} onChange={(e) => setPour(e.target.value)} style={{ flex: '1 1 180px', width: 'auto' }}>
              <option value="">Toute la classe ({eleves.length})</option>{eleves.map((e) => <option key={e.id} value={e.id}>{e.numero}. {e.nom}</option>)}
            </select>
            <button type="button" className="btn" disabled={enCours} onClick={fichesEleves} data-imprimer-eleves><Icone nom="pdf" /> Fiches (PDF)</button>
          </div>
          <label className="case"><input type="checkbox" checked={avecNoms} onChange={(e) => setAvecNoms(e.target.checked)} />Écrire le prénom et l’initiale du nom sur chaque fiche</label>
        </>
      )}
      {!eleves && <div className="ligne">
        <label className="ligne" style={{ gap: 6 }}><input aria-label="Nombre de fiches" type="number" min="1" max="60" inputMode="numeric" value={n} onChange={(e) => setNombre(e.target.value)} style={{ width: 80 }} /> équipes</label>
        <button type="button" className="btn" disabled={enCours || !(Number(n) >= 1)} onClick={fiches} data-imprimer><Icone nom="pdf" /> Fiches (PDF)</button>
      </div>}
      <p className="petit muet" style={{ marginBottom: 0 }}>Deux fiches par feuille A4, les cases à poinçonner sur tout le tour. Prévoyez un support rigide et un crayon bien noir ou un stylo.</p>
      {erreur && <div className="message erreur" role="alert">{erreur}</div>}
      <details>
        <summary className="co-resume">Faire contrôler aussi les poinçons par la caméra (facultatif)</summary>
        <Pinces parcours={parcours} apprendre={apprendre} />
      </details>
    </div>
  );
}

/** Apprentissage des pinces sur le carton modèle. */
function Pinces({ parcours, apprendre }) {
  const [lecture, setLecture] = useState(false);
  const [vu, setVu] = useState(null); // { trous } prêt à enregistrer, ou { conseil }
  const precedent = useRef(null);
  const { erreur, enCours, executer } = useAction();
  useEcranAllume(lecture);
  const { balises } = parcours;
  const appris = balises.filter((b) => b.motif).length;
  const empreinte = ca.empreinteBalises(balises);

  const lu = (c) => {
    if (vu?.trous) return;
    if (c.empreinte !== empreinte) { setVu({ conseil: 'Cette fiche vient d’un autre parcours : les numéros des balises ont changé depuis l’impression.' }); return; }
    if (c.equipe !== 0) { setVu({ conseil: `C’est la fiche de l’équipe ${c.equipe}. Montrez le « Carton modèle ».` }); return; }
    if (c.probleme) { setVu({ conseil: CONSEILS[c.probleme] }); return; }
    if (!c.trous.some((t) => t.length > 1)) { setVu({ conseil: 'Aucun trou visible : posez le carton sur un fond noir et mat, bien éclairé.' }); return; }
    if (c.photo || (precedent.current && ca.memesMotifs(precedent.current, c.trous))) { vibrer(150); bip({ frequence: 1400, duree: 0.15, volume: 0.3 }); setVu({ trous: c.trous }); } else setVu({ conseil: 'Ne bougez plus, lecture en cours…' });
    precedent.current = c.trous;
  };
  const bilan = vu?.trous ? ca.controlerModele(vu.trous, balises) : null;
  const reprendre = () => { precedent.current = null; setVu(null); };

  return (
    <div className="pile">
      <p className="petit muet" style={{ marginBottom: 0 }}>Sans ce réglage, vous contrôlez les poinçons d’un coup d’œil. Avec lui, une balise au motif juste mais sans le bon poinçon passe « à vérifier ». Il faut du papier épais (160 g ou plus) et poser les fiches sur un fond noir et mat.</p>
      <button type="button" className="btn" disabled={enCours} onClick={() => executer(() => telechargerModele(parcours))} data-imprimer-modele><Icone nom="pdf" /> Carton modèle (PDF)</button>
      {erreur && <div className="message erreur" role="alert">{erreur}</div>}
      <p className="petit muet" style={{ marginBottom: 0 }}>Une seule fois par parcours : poinçonnez chaque case du carton modèle avec la pince de sa balise, puis montrez-le à la caméra.</p>
      <div className={`message ${appris === balises.length ? 'ok' : 'info'}`} style={{ marginBottom: 0 }} data-appris>{appris === balises.length ? 'Toutes les pinces sont apprises.' : appris ? `${appris} pinces apprises sur ${balises.length}.` : 'Aucune pince apprise.'}</div>
      {appris > 0 && !lecture && <details><summary className="co-resume">Voir les poinçons appris</summary><Motifs balises={balises} trous={balises.map((b) => b.motif)} /></details>}
      <button type="button" className="btn" aria-expanded={lecture} onClick={() => { reprendre(); setLecture(!lecture); }} data-apprendre><Icone nom={lecture ? 'fermer' : 'camera'} /> {lecture ? 'Fermer la caméra' : 'Lire le carton modèle'}</button>
      {lecture && !vu?.trous && <LecteurCarton lu={lu} avecTrous><div className="message info" role="status">{vu?.conseil || 'Montrez le carton modèle.'}</div></LecteurCarton>}
      {lecture && vu?.trous && (
        <div className="pile">
          <Motifs balises={balises} trous={vu.trous} />
          {bilan.illisibles.length > 0 && <div className="message alerte">Cases illisibles : {bilan.illisibles.join(', ')}. Elles ne seront pas apprises.</div>}
          {bilan.semblables.length > 0 && <div className="message alerte">Pinces très semblables : {bilan.semblables.map((p) => p.join(' et ')).join(' ; ')}. ÉvalEPS vous demandera plus souvent de vérifier ces balises : changez une des pinces si possible.</div>}
          <p className="petit muet" style={{ marginBottom: 0 }}>Comparez avec votre carton : chaque dessin doit montrer tous les trous de la pince.</p>
          <div className="ligne">
            <button type="button" className="btn vert" onClick={() => { apprendre(parcours.id, empreinte, vu.trous); setLecture(false); reprendre(); }} data-enregistrer-motifs><Icone nom="valider" /> C’est bon, enregistrer</button>
            <button type="button" className="btn" onClick={reprendre}>Relire</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Course : borne d'arrivée
const OUBLI = 3000; // ms sans voir la fiche avant de la considérer comme présentée à nouveau
const TROP_TOT = 20000; // une fiche montrée juste après le départ n'est pas un retour

/** Borne d'arrivée : le QR code enregistre tout de suite le retour, puis les motifs sont lus sur plusieurs images. */
export function BorneCartons({ course, bilan, retour, appliquer, lirePoincons, changerPoincons, nommer = (n) => `Équipe ${n}` }) {
  const [info, setInfo] = useState(null);
  const suivi = useRef({ equipe: null, vuLe: 0, lectures: [], fini: false, retour: false });
  const cadre = useRef(null);
  useEcranAllume(true);
  useEffect(() => { cadre.current?.scrollIntoView({ block: 'start' }); }, []);
  const empreinte = ca.empreinteBalises(course.balises);
  const signes = course.balises.map((b) => b.signe);
  const motifs = course.balises.map((b) => b.motif);
  const pinces = motifs.every(Boolean); // toutes apprises : la caméra peut contrôler les poinçons
  const avecTrous = pinces && lirePoincons;

  const conclure = (equipe, etats, forcer = false) => {
    const r = appliquer(equipe, etats, forcer);
    suivi.current.fini = true;
    if (r.statut === 'deja') { setInfo({ type: 'info', equipe, etats, deja: true }); return; }
    vibrer(150); bip({ frequence: r.aVerifier.length ? 700 : 1400, duree: 0.2, volume: 0.4 });
    setInfo({ type: r.aVerifier.length ? 'alerte' : 'ok', equipe, ...r, course: undefined });
  };

  const lu = (c) => {
    const t = Date.now();
    const s = suivi.current;
    if (c.empreinte !== empreinte || c.equipe === 0) { setInfo({ type: 'alerte', texte: c.equipe === 0 && c.empreinte === empreinte ? 'C’est le carton modèle, pas une fiche de course.' : 'Cette fiche vient d’un autre parcours.' }); return; }
    if (s.equipe !== c.equipe || t - s.vuLe > OUBLI || c.photo) suivi.current = { equipe: c.equipe, vuLe: t, lectures: [], fini: false, retour: false };
    else s.vuLe = t;
    if (suivi.current.fini) return;
    const equipe = course.equipes.find((e) => e.numero === c.equipe);
    if (!equipe) { setInfo({ type: 'alerte', texte: `La fiche ${c.equipe} n’est pas dans cette course.` }); return; }
    if (!equipe.sorties.length) { setInfo({ type: 'alerte', texte: `${nommer(c.equipe)} : départ pas encore donné.` }); return; }
    if (estDehors(equipe)) {
      if (t - equipe.sorties.at(-1).depart < TROP_TOT) { setInfo({ type: 'info', texte: `${nommer(c.equipe)} : départ trop récent, retour non enregistré.` }); return; }
      retour(equipe.id, t);
      suivi.current.retour = true;
      vibrer(100); bip({ frequence: 1000, duree: 0.1, volume: 0.3 });
    }
    const recu = suivi.current.retour ? `${nommer(c.equipe)} : retour enregistré.` : `${nommer(c.equipe)}.`;
    if (c.probleme) { setInfo({ type: 'info', texte: `${recu} ${CONSEILS[c.probleme]}` }); return; }
    let etats = c.marques.map((v, i) => ca.controlerSigne(v, i, signes));
    // Fiche entièrement vide : on ne met pas zéro sans demander.
    if (etats.every((e) => e === 'vide')) { suivi.current.lectures = []; setInfo({ type: 'alerte', equipe: c.equipe, etats, vide: true, texte: `${recu} Aucune croix sur cette fiche.` }); return; }
    if (avecTrous && c.trous) {
      const poincons = c.trous.map((x, i) => ca.controlerCase(x, i, motifs));
      // Aucun trou nulle part : le plus souvent, le fond n'est pas assez sombre.
      if (poincons.every((e) => e === 'vide')) { suivi.current.lectures = []; setInfo({ type: 'alerte', sansTrou: true, texte: `${recu} Aucun poinçon visible : posez la fiche sur un fond noir et mat.` }); return; }
      etats = etats.map((e, i) => ca.combinerPassage(e, poincons[i], c.trous[i].length));
    }
    const { lectures } = suivi.current;
    lectures.push(etats);
    const sur = c.photo ? etats : ca.reunirLectures(lectures);
    if (sur) conclure(c.equipe, sur); else setInfo({ type: 'info', texte: `${recu} Ne bougez plus, lecture des balises…` });
  };

  return (
    <div className="carte co-borne" ref={cadre} data-borne>
      <LecteurCarton lu={lu} avecTrous={avecTrous}>
        <div className="ligne" style={{ gap: 6 }}>
          <span className={`badge ${bilan.dehors ? 'orange' : 'vert'}`}>{bilan.dehors ? `${bilan.dehors} dehors` : 'Personne dehors'}</span>
          {bilan.retards.length > 0 && <span className="badge rouge">En retard : {bilan.retards.join(', ')}</span>}
        </div>
        <div className={`message ${info?.type || 'info'} co-borne-info`} role="status" data-borne-info>
          {!info && (avecTrous ? 'Posez la fiche à plat, sur un fond noir et mat.' : 'Posez la fiche à plat devant la caméra.')}
          {info?.texte}
          {info?.deja && <>{nommer(info.equipe)} : fiche déjà lue. Vos corrections sont gardées.</>}
          {info?.statut === 'lu' && <><strong>{nommer(info.equipe)}</strong> : {pluriel(info.justes, 'juste')}, {pluriel(info.fausses, 'fausse')}{info.aVerifier.length > 0 && <> · à vérifier : {ca.texteAVerifier(info)}</>}</>}
        </div>
        {info?.sansTrou && <button type="button" className="btn" onClick={() => { changerPoincons(false); setInfo(null); }}>Continuer sans lire les poinçons</button>}
        {(info?.deja || info?.vide) && <button type="button" className="btn" onClick={() => conclure(info.equipe, info.etats, true)}>{info.deja ? 'Remplacer par cette lecture' : 'Aucune balise trouvée : enregistrer'}</button>}
      </LecteurCarton>
      {pinces
        ? <label className="case" style={{ marginTop: 8 }}><input type="checkbox" checked={lirePoincons} onChange={(e) => changerPoincons(e.target.checked)} data-lire-poincons />Contrôler aussi les poinçons (fond noir)</label>
        : <p className="petit muet" style={{ margin: '8px 0 0' }}>La caméra lit les croix. Contrôlez les poinçons d’un coup d’œil : ils prouvent le passage.</p>}
    </div>
  );
}
