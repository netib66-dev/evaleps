import { useEffect, useRef, useState } from 'react';
import { useAction } from '../../outils/useDonnees.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, vibrer } from '../../outils/bip.js';
import * as ca from '../../../lib/cartonOrientation.js';
import { estDehors } from '../../../lib/orientation.js';
import { telechargerCartons } from '../../../lib/cartonPdf.js';
import LecteurCarton from './LecteurCarton.jsx';
import Icone from '../../composants/Icone.jsx';

const CONSEILS = {
  cadrage: 'Montrez le carton entier, avec ses quatre carrés noirs.',
  loin: 'Approchez le carton de la caméra.',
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

// ---------------------------------------------------------------- Préparer : imprimer, apprendre les pinces
export function PreparerCartons({ parcours, nbEquipes, apprendre }) {
  const [nombre, setNombre] = useState(null);
  const [lecture, setLecture] = useState(false);
  const [vu, setVu] = useState(null); // { trous } prêt à enregistrer, ou { conseil }
  const precedent = useRef(null);
  const { erreur, enCours, executer } = useAction();
  useEcranAllume(lecture);
  const { balises } = parcours;
  const probleme = ca.problemeCarton(balises);
  const n = nombre ?? Math.max(nbEquipes, 12);
  const appris = balises.filter((b) => b.motif).length;
  const empreinte = ca.empreinteBalises(balises);

  const lu = (c) => {
    if (vu?.trous) return;
    if (c.empreinte !== empreinte) { setVu({ conseil: 'Ce carton vient d’un autre parcours : les numéros des balises ont changé depuis l’impression.' }); return; }
    if (c.equipe !== 0) { setVu({ conseil: `C’est le carton de l’équipe ${c.equipe}. Montrez le « Carton modèle ».` }); return; }
    if (c.probleme) { setVu({ conseil: CONSEILS[c.probleme] }); return; }
    if (!c.trous.some((t) => t.length > 1)) { setVu({ conseil: 'Aucun trou visible : posez le carton sur un fond noir et mat, bien éclairé.' }); return; }
    if (c.photo || (precedent.current && ca.memesMotifs(precedent.current, c.trous))) { vibrer(150); bip({ frequence: 1400, duree: 0.15, volume: 0.3 }); setVu({ trous: c.trous }); } else setVu({ conseil: 'Ne bougez plus, lecture en cours…' });
    precedent.current = c.trous;
  };
  const bilan = vu?.trous ? ca.controlerModele(vu.trous, balises) : null;
  const reprendre = () => { precedent.current = null; setVu(null); };

  return (
    <div className="pile" data-cartons>
      <p className="muet" style={{ marginBottom: 0 }}>Au retour, l’équipe pose son carton poinçonné devant la caméra : l’heure et les balises se remplissent seules, sans réseau.</p>
      {probleme ? <div className="message alerte">{probleme}</div> : (
        <>
          <h3>Imprimer</h3>
          <div className="ligne">
            <label className="ligne" style={{ gap: 6 }}><input aria-label="Nombre de cartons" type="number" min="1" max="60" inputMode="numeric" value={n} onChange={(e) => setNombre(e.target.value)} style={{ width: 80 }} /> équipes</label>
            <button type="button" className="btn" disabled={enCours || !(Number(n) >= 1)} onClick={() => executer(() => telechargerCartons(parcours, Math.min(60, Math.floor(Number(n)))))} data-imprimer><Icone nom="pdf" /> Cartons (PDF)</button>
          </div>
          <p className="petit muet" style={{ marginBottom: 0 }}>Quatre cartons par feuille A4, sur du papier épais (160 g ou plus). Le premier est le « Carton modèle ».</p>
          {erreur && <div className="message erreur" role="alert">{erreur}</div>}

          <h3>Apprendre les pinces</h3>
          <p className="petit muet" style={{ marginBottom: 0 }}>Une seule fois par parcours : poinçonnez chaque case du carton modèle avec la pince de sa balise, puis montrez-le à la caméra sur un fond noir et mat.</p>
          <div className={`message ${appris === balises.length ? 'ok' : 'alerte'}`} style={{ marginBottom: 0 }} data-appris>{appris === balises.length ? 'Toutes les pinces sont apprises.' : appris ? `${appris} pinces apprises sur ${balises.length}.` : 'Aucune pince apprise : les cases poinçonnées seront toutes « à vérifier ».'}</div>
          {appris > 0 && !lecture && <details><summary className="co-resume">Voir les motifs</summary><Motifs balises={balises} trous={balises.map((b) => b.motif)} /></details>}
          <button type="button" className="btn" aria-expanded={lecture} onClick={() => { reprendre(); setLecture(!lecture); }} data-apprendre><Icone nom={lecture ? 'fermer' : 'camera'} /> {lecture ? 'Fermer la caméra' : 'Lire le carton modèle'}</button>
          {lecture && !vu?.trous && <LecteurCarton lu={lu}><div className="message info" role="status">{vu?.conseil || 'Montrez le carton modèle.'}</div></LecteurCarton>}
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
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Course : borne d'arrivée
const OUBLI = 3000; // ms sans voir le carton avant de le considérer comme présenté à nouveau
const TROP_TOT = 20000; // un carton montré juste après le départ n'est pas un retour

/** Borne d'arrivée : le QR code enregistre tout de suite le retour, puis les cases sont contrôlées sur plusieurs images. */
export function BorneCartons({ course, bilan, retour, appliquer }) {
  const [info, setInfo] = useState(null);
  const suivi = useRef({ equipe: null, vuLe: 0, lectures: [], fini: false, retour: false });
  const cadre = useRef(null);
  useEcranAllume(true);
  useEffect(() => { cadre.current?.scrollIntoView({ block: 'start' }); }, []);
  const empreinte = ca.empreinteBalises(course.balises);
  const motifs = course.balises.map((b) => b.motif);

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
    if (c.empreinte !== empreinte || c.equipe === 0) { setInfo({ type: 'alerte', texte: c.equipe === 0 && c.empreinte === empreinte ? 'C’est le carton modèle, pas celui d’une équipe.' : 'Ce carton vient d’un autre parcours.' }); return; }
    if (s.equipe !== c.equipe || t - s.vuLe > OUBLI || c.photo) suivi.current = { equipe: c.equipe, vuLe: t, lectures: [], fini: false, retour: false };
    else s.vuLe = t;
    if (suivi.current.fini) return;
    const equipe = course.equipes.find((e) => e.numero === c.equipe);
    if (!equipe) { setInfo({ type: 'alerte', texte: `Il n’y a pas d’équipe ${c.equipe} dans cette course.` }); return; }
    if (!equipe.sorties.length) { setInfo({ type: 'alerte', texte: `L’équipe ${c.equipe} n’est pas encore partie.` }); return; }
    if (estDehors(equipe)) {
      if (t - equipe.sorties.at(-1).depart < TROP_TOT) { setInfo({ type: 'info', texte: `L’équipe ${c.equipe} vient de partir : son retour n’est pas enregistré.` }); return; }
      retour(equipe.id, t);
      suivi.current.retour = true;
      vibrer(100); bip({ frequence: 1000, duree: 0.1, volume: 0.3 });
    }
    const recu = suivi.current.retour ? `Équipe ${c.equipe} : retour enregistré.` : `Équipe ${c.equipe}.`;
    if (c.probleme) { setInfo({ type: 'info', texte: `${recu} ${CONSEILS[c.probleme]}` }); return; }
    const etats = c.trous.map((x, i) => ca.controlerCase(x, i, motifs));
    // Aucun trou nulle part : le plus souvent, le fond n'est pas assez sombre. On ne met pas zéro sans demander.
    if (etats.every((e) => e === 'vide')) { suivi.current.lectures = []; setInfo({ type: 'alerte', equipe: c.equipe, etats, sansTrou: true, texte: `${recu} Aucun trou visible : posez le carton sur le fond noir.` }); return; }
    const { lectures } = suivi.current;
    lectures.push(etats);
    const sur = c.photo ? etats : ca.reunirLectures(lectures);
    if (sur) conclure(c.equipe, sur); else setInfo({ type: 'info', texte: `${recu} Ne bougez plus, lecture des balises…` });
  };

  return (
    <div className="carte co-borne" ref={cadre} data-borne>
      <LecteurCarton lu={lu}>
        <div className="ligne" style={{ gap: 6 }}>
          <span className={`badge ${bilan.dehors ? 'orange' : 'vert'}`}>{bilan.dehors ? `${bilan.dehors} dehors` : 'Personne dehors'}</span>
          {bilan.retards.length > 0 && <span className="badge rouge">En retard : {bilan.retards.join(', ')}</span>}
        </div>
        <div className={`message ${info?.type || 'info'} co-borne-info`} role="status" data-borne-info>
          {!info && 'Posez le carton à plat, sur un fond noir et mat.'}
          {info?.texte}
          {info?.deja && <>Équipe {info.equipe} : carton déjà lu. Vos corrections sont gardées.</>}
          {info?.statut === 'lu' && <><strong>Équipe {info.equipe}</strong> : {pluriel(info.justes, 'juste')}, {pluriel(info.fausses, 'fausse')}{info.aVerifier.length > 0 && <> · à vérifier : {info.aVerifier.join(', ')}</>}</>}
        </div>
        {(info?.deja || info?.sansTrou) && <button type="button" className="btn" onClick={() => conclure(info.equipe, info.etats, true)}>{info.deja ? 'Remplacer par cette lecture' : 'Aucune balise trouvée : enregistrer'}</button>}
      </LecteurCarton>
      {motifs.some((m) => !m) && <p className="petit muet" style={{ margin: '8px 0 0' }}>{motifs.some(Boolean) ? 'Certaines pinces ne sont pas apprises' : 'Aucune pince apprise'} : ces balises seront « à vérifier ». Voir Préparer → Cartons à poinçonner.</p>}
    </div>
  );
}
