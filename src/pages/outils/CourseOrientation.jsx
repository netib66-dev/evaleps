import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useListe, useEnregistrement, useToast } from '../../outils/useDonnees.js';
import { useEcranAllume } from '../../outils/useEcranAllume.js';
import { bip, preparerSon, vibrer } from '../../outils/bip.js';
import { lireOutil, garderOutil } from '../../../lib/accesDonnees.js';
import { formatTemps, tirerEquipes } from '../../../lib/outils.js';
import { estEfficience } from '../../../lib/bareme.js';
import { reglagesEfficience } from '../../../lib/efficience.js';
import * as co from '../../../lib/orientation.js';
import ChoixEleves, { nomsCourts } from './ChoixEleves.jsx';
import ReportOrientation from './ReportOrientation.jsx';
import { BorneCartons, PreparerCartons } from './CartonsOrientation.jsx';
import { appliquerCarton, apprendreMotifs, attribuerSignes, empreinteBalises, problemeCarton, retourParCarton, texteAVerifier } from '../../../lib/cartonOrientation.js';
import Onglets from '../../composants/Onglets.jsx';
import Toast from '../../composants/Toast.jsx';
import Icone, { avecIcone } from '../../composants/Icone.jsx';

const OUTIL = 'orientation';
const nouveauParcours = (nom) => ({ id: `p_${Date.now()}`, nom, balises: co.creerBalises(10) });
const vide = () => {
  const p = nouveauParcours('Mon parcours');
  return { parcours: [p], parcoursId: p.id, format: 'score', limite: 20, penalite: 1, taille: 2, mixite: false, brouillon: [], evaluationId: '', lirePoincons: true, course: null, onglet: 'preparer' };
};
const duree = (ms) => formatTemps(ms, { dixiemes: false });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Course d'orientation : préparer (parcours, équipes), suivre les départs et les retours, contrôler les balises,
 * classer, puis reporter dans l'évaluation. Tout est gardé sur l'appareil à chaque toucher : la course reprend
 * où elle en était après une fermeture, un rechargement ou un verrouillage, sans réseau.
 */
export default function CourseOrientation() {
  const [params] = useSearchParams();
  const [x, setX] = useState(() => {
    const garde = { ...vide(), ...lireOutil(OUTIL) };
    const evaluationId = params.get('evaluation');
    if (!evaluationId || evaluationId === garde.evaluationId) return garde;
    // Ouvert depuis une autre évaluation : on prépare sa course, sauf si des équipes sont encore dehors.
    return { ...garde, evaluationId, brouillon: [], onglet: garde.course?.equipes.some(co.estDehors) ? 'course' : 'preparer' };
  });
  const [erreur, setErreur] = useState(null);
  const [maintenant, setMaintenant] = useState(Date.now);
  const { donnees: eleves } = useListe('Eleve');
  const { toast, afficher, fermer } = useToast();
  const alertes = useRef(new Set());
  const { course } = x;
  const bilan = course ? co.bilanCourse(course, maintenant) : null;
  const dehors = bilan?.dehors || 0;

  useEffect(() => { try { garderOutil(OUTIL, x); setErreur(null); } catch (e) { setErreur(e.message); } }, [x]);
  useEcranAllume(dehors > 0);
  useEffect(() => {
    if (!dehors) return undefined;
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, [dehors]);

  // Délai de retour dépassé : une alerte par sortie.
  useEffect(() => {
    if (!course) return;
    let nouvelle = false;
    for (const e of course.equipes) {
      const cle = `${course.id}-${e.id}-${e.sorties.length}`;
      if (co.etatEquipe(course, e, maintenant).enRetard && !alertes.current.has(cle)) { alertes.current.add(cle); nouvelle = true; }
    }
    if (nouvelle) { bip({ frequence: 500, duree: 0.8 }); vibrer(600); }
  }, [course, maintenant]);

  const maj = (champs) => setX((s) => ({ ...s, ...champs }));
  const agir = (f) => { const t = Date.now(); setMaintenant(t); setX((s) => ({ ...s, course: f(s.course, t) })); };

  // Motifs des pinces lus sur le carton modèle : gardés dans le parcours, et dans la course si elle a les mêmes balises.
  const apprendre = (parcoursId, empreinte, trous) => {
    setX((s) => ({
      ...s,
      parcours: s.parcours.map((p) => (p.id === parcoursId ? { ...p, balises: apprendreMotifs(p.balises, trous) } : p)),
      course: s.course && empreinteBalises(s.course.balises) === empreinte ? { ...s.course, balises: apprendreMotifs(s.course.balises, trous) } : s.course,
    }));
    afficher('Pinces enregistrées');
  };
  // Motifs à cocher : créés à la première impression, copiés dans la course si elle a les mêmes balises. Renvoie les balises.
  const donnerSignes = (parcours, nouveaux = false) => {
    const balises = attribuerSignes(nouveaux ? parcours.balises.map(({ signe, ...b }) => b) : parcours.balises);
    const empreinte = empreinteBalises(balises);
    setX((s) => ({
      ...s,
      parcours: s.parcours.map((p) => (p.id === parcours.id ? { ...p, balises } : p)),
      course: s.course && empreinteBalises(s.course.balises) === empreinte ? { ...s.course, balises: s.course.balises.map((b, i) => ({ ...b, signe: balises[i].signe })) } : s.course,
    }));
    return balises;
  };
  const lireCarton = (numero, etats, forcer) => {
    const t = Date.now();
    setMaintenant(t);
    setX((s) => ({ ...s, course: appliquerCarton(s.course, numero, etats, t, { forcer }).course }));
    return appliquerCarton(course, numero, etats, t, { forcer });
  };

  const connus = eleves.filter((e) => course?.equipes.some((q) => q.eleveIds.includes(e.id)) || x.brouillon.some((q) => q.includes(e.id)));
  const noms = nomsCourts(connus);
  const nomsEquipe = (ids) => ids.map((id) => noms[id]).filter(Boolean).join(', ');

  const creer = (equipes) => {
    if (course?.equipes.some((e) => e.sorties.length) && !window.confirm('Commencer une nouvelle course ? Les temps et les résultats de la course précédente seront effacés.')) return;
    const parcours = x.parcours.find((p) => p.id === x.parcoursId);
    const c = co.creerCourse({ parcours, format: x.format, limite: x.limite, penalite: x.penalite, equipes, evaluationId: x.evaluationId }, Date.now());
    maj({ course: c, onglet: 'course' });
    window.scrollTo(0, 0);
  };

  return (
    <div onPointerDown={preparerSon} data-orientation>
      {erreur && <div className="message erreur" role="alert">{erreur}</div>}
      <Onglets actif={x.onglet} changer={(onglet) => maj({ onglet })} onglets={[
        { cle: 'preparer', libelle: 'Préparer' },
        { cle: 'course', libelle: dehors ? `Course (${dehors})` : 'Course' },
        { cle: 'resultats', libelle: 'Résultats' },
      ]} />
      {x.onglet === 'preparer' && <Preparer x={x} maj={maj} noms={noms} dehors={dehors} creer={creer} apprendre={apprendre} donnerSignes={donnerSignes} />}
      {x.onglet !== 'preparer' && !course && <div className="vide">Aucune course. Commencez par l’onglet <strong>Préparer</strong>.</div>}
      {x.onglet === 'course' && course && <Course course={course} bilan={bilan} maintenant={maintenant} agir={agir} nomsEquipe={nomsEquipe} afficher={afficher} lireCarton={lireCarton} lirePoincons={x.lirePoincons} changerPoincons={(lirePoincons) => maj({ lirePoincons })} />}
      {x.onglet === 'resultats' && course && <Resultats course={course} dehors={dehors} maintenant={maintenant} nomsEquipe={nomsEquipe} afficher={afficher} />}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}

// ---------------------------------------------------------------- Préparer
function Preparer({ x, maj, noms, dehors, creer, apprendre, donnerSignes }) {
  const { donnee: evaluation, chargement } = useEnregistrement('Evaluation', x.evaluationId);
  const [presents, setPresents] = useState([]);
  // Évaluation « course au score » : son temps limite et la course individuelle sont repris une fois, puis restent modifiables.
  const competence = evaluation?.copieCriteres?.competences?.find(estEfficience);
  const limiteEpreuve = competence ? reglagesEfficience(competence, evaluation).limite : null;
  const cleEpreuve = competence ? `${evaluation.id}:${limiteEpreuve}` : '';
  useEffect(() => { if (cleEpreuve && x.epreuveReprise !== cleEpreuve) maj({ limite: limiteEpreuve, taille: 1, format: 'score', epreuveReprise: cleEpreuve }); });
  const [sansNoms, setSansNoms] = useState(8);
  const parcours = x.parcours.find((p) => p.id === x.parcoursId) || x.parcours[0];
  const probleme = co.problemeParcours(parcours.balises);
  const majParcours = (champs) => maj({ parcours: x.parcours.map((p) => (p.id === parcours.id ? { ...p, ...champs } : p)) });
  const majBalise = (i, champs) => majParcours({ balises: parcours.balises.map((b, k) => (k === i ? { ...b, ...champs } : b)) });
  const ajouterBalise = () => {
    const numeros = parcours.balises.map((b) => Number(b.numero)).filter(Number.isFinite);
    majParcours({ balises: [...parcours.balises, ...co.creerBalises(1, numeros.length ? Math.max(...numeros) + 1 : 31)] });
  };
  const ajouterParcours = () => { const p = nouveauParcours(`Parcours ${x.parcours.length + 1}`); maj({ parcours: [...x.parcours, p], parcoursId: p.id }); };
  const supprimerParcours = () => {
    if (!window.confirm(`Supprimer « ${parcours.nom} » ? La course en cours et ses résultats ne changent pas.`)) return;
    const reste = x.parcours.filter((p) => p.id !== parcours.id);
    maj({ parcours: reste, parcoursId: reste[0].id });
  };
  const former = () => maj({ brouillon: tirerEquipes(presents, co.nombreEquipes(presents.length, x.taille), { mixite: x.mixite }).map((q) => q.map((e) => e.id)) });
  const deplacer = (id, vers) => maj({
    brouillon: x.brouillon.map((q) => q.filter((y) => y !== id)).map((q, i) => (i === vers ? [...q, id] : q)).filter((q, i) => q.length || i === vers),
  });
  const total = parcours.balises.reduce((t, b) => t + (Number(b.points) || 0), 0);

  return (
    <div className="pile">
      {x.evaluationId && !chargement && evaluation && (
        <div className="message info" data-evaluation-liee>
          Pour l’évaluation <Link to={`/evaluations/${evaluation.id}`}>{evaluation.nom}</Link>.{' '}
          <button type="button" className="btn discret petit" onClick={() => maj({ evaluationId: '' })}>Course libre</button>
        </div>
      )}

      <section className="carte pile">
        <h2 style={{ marginTop: 0 }}>1. Parcours</h2>
        <div className="ligne">
          {x.parcours.length > 1 && (
            <select aria-label="Parcours" value={parcours.id} onChange={(e) => maj({ parcoursId: e.target.value })} style={{ flex: '1 1 200px', width: 'auto' }}>
              {x.parcours.map((p) => <option key={p.id} value={p.id}>{p.nom || 'Sans nom'}</option>)}
            </select>
          )}
          <button type="button" className="btn" onClick={ajouterParcours}><Icone nom="ajouter" /> Nouveau parcours</button>
          {x.parcours.length > 1 && <button type="button" className="btn discret" aria-label={`Supprimer le parcours ${parcours.nom}`} onClick={supprimerParcours}><Icone nom="supprimer" /></button>}
        </div>
        <label className="champ"><span>Nom du parcours</span><input value={parcours.nom} maxLength={60} placeholder="ex. Parc boisé" onChange={(e) => majParcours({ nom: e.target.value })} /></label>
        <details open={parcours.balises.length <= 3 || !!probleme}>
          <summary className="co-resume">{pluriel(parcours.balises.length, 'balise')} · {pluriel(total, 'point')} — numéros, codes et points</summary>
          <p className="petit muet">Le code est ce que l’élève doit rapporter (poinçon, lettres, dessin). Il s’affiche pendant le contrôle.</p>
          <div className="co-balises" data-balises>
            <span className="petit muet">Numéro</span><span className="petit muet">Code</span><span className="petit muet">Points</span><span />
            {parcours.balises.map((b, i) => (
              <div key={i} className="co-balise">
                <input aria-label={`Numéro de la balise ${i + 1}`} value={b.numero} maxLength={6} onChange={(e) => majBalise(i, { numero: e.target.value })} />
                <input aria-label={`Code de la balise ${b.numero}`} value={b.code} maxLength={12} autoCapitalize="characters" autoComplete="off" onChange={(e) => majBalise(i, { code: e.target.value })} />
                <input aria-label={`Points de la balise ${b.numero}`} type="number" min="0" inputMode="numeric" value={b.points} onChange={(e) => majBalise(i, { points: e.target.value })} />
                <button type="button" className="btn discret co-petit-btn" aria-label={`Retirer la balise ${b.numero}`} onClick={() => majParcours({ balises: parcours.balises.filter((_, k) => k !== i) })}><Icone nom="fermer" /></button>
              </div>
            ))}
          </div>
          <button type="button" className="btn" style={{ marginTop: 10 }} disabled={parcours.balises.length >= 60} onClick={ajouterBalise}><Icone nom="ajouter" /> Ajouter une balise</button>
        </details>
        {probleme && <div className="message erreur" role="alert">{probleme}</div>}
      </section>

      <section className="carte pile">
        <h2 style={{ marginTop: 0 }}>2. Format</h2>
        <div className="co-formats" role="radiogroup" aria-label="Format de course">
          {Object.entries(co.FORMATS).map(([cle, f]) => (
            <label key={cle} className={`co-format${x.format === cle ? ' choisi' : ''}`}>
              <input type="radio" name="format-co" checked={x.format === cle} onChange={() => maj({ format: cle })} data-format={cle} />
              <span><strong>{f.nom}</strong><br /><span className="petit muet">{f.texte}</span></span>
            </label>
          ))}
        </div>
        <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
          <label className="champ"><span>Délai de retour{x.format === 'etoile' ? ' par sortie' : ''} (min)</span><input type="number" min="0" inputMode="numeric" value={x.limite} onChange={(e) => maj({ limite: e.target.value })} data-limite /></label>
          {x.format === 'score' && <label className="champ"><span>Points retirés par minute de retard</span><input type="number" min="0" inputMode="numeric" value={x.penalite} onChange={(e) => maj({ penalite: e.target.value })} /></label>}
        </div>
        {!(Number(x.limite) > 0) && <div className="message alerte">Sans délai de retour, aucune alerte ne signalera une équipe qui tarde.</div>}
      </section>

      <details className="carte" data-section-cartons>
        <summary className="co-resume"><Icone nom="qr" /> Fiches lues par la caméra (facultatif)</summary>
        {!probleme && <PreparerCartons key={parcours.id} parcours={parcours} nbEquipes={x.brouillon.length} dehors={dehors} donnerSignes={donnerSignes} apprendre={apprendre} />}
      </details>

      <section className="carte pile">
        <h2 style={{ marginTop: 0 }}>3. Équipes</h2>
        {(!x.evaluationId || !chargement) && <ChoixEleves key={evaluation?.classeId || 'libre'} classeInitiale={evaluation?.classeId} changer={setPresents} />}
        {presents.length > 0 ? (
          <>
            <div className="ligne">
              <label className="ligne" style={{ gap: 6 }}>Élèves par équipe :
                <select value={x.taille} onChange={(e) => maj({ taille: Number(e.target.value) })} style={{ width: 'auto' }}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 1 ? '1 (individuel)' : n}</option>)}</select>
              </label>
              <label className="case"><input type="checkbox" checked={x.mixite} onChange={(e) => maj({ mixite: e.target.checked })} />Mixité filles / garçons</label>
            </div>
            <button type="button" className="btn" onClick={former} data-former><Icone nom="des" /> {x.brouillon.length ? 'Refaire les équipes au hasard' : 'Former les équipes au hasard'}</button>
          </>
        ) : (
          <div className="ligne">
            <span>Sans liste d’élèves :</span>
            <label className="ligne" style={{ gap: 6 }}><input aria-label="Nombre d’équipes" type="number" min="1" max="40" inputMode="numeric" value={sansNoms} onChange={(e) => setSansNoms(e.target.value)} style={{ width: 80 }} /> équipes</label>
            <button type="button" className="btn" disabled={!!probleme || dehors > 0 || !(Number(sansNoms) >= 1)} onClick={() => creer(Array.from({ length: Math.min(40, Math.floor(Number(sansNoms))) }, () => []))}>Créer sans noms</button>
          </div>
        )}
        {x.brouillon.length > 0 && (
          <>
            <div className="co-equipes" data-brouillon>
              {x.brouillon.map((q, i) => (
                <div key={i} className="co-equipe-brouillon">
                  <strong>Équipe {i + 1}</strong>
                  {q.map((id) => (
                    <label key={id} className="co-membre"><span>{noms[id] || 'élève supprimé'}</span>
                      <select aria-label={`Équipe de ${noms[id]}`} value={i} onChange={(e) => deplacer(id, Number(e.target.value))}>
                        {x.brouillon.map((_, k) => <option key={k} value={k}>Éq. {k + 1}</option>)}
                        <option value={x.brouillon.length + 1}>Retirer</option>
                      </select>
                    </label>
                  ))}
                </div>
              ))}
            </div>
            <button type="button" className="btn principal-btn geant" disabled={!!probleme || dehors > 0} onClick={() => creer(x.brouillon.filter((q) => q.length))} data-creer-course>
              Créer la course ({pluriel(x.brouillon.length, 'équipe')})
            </button>
          </>
        )}
        {dehors > 0 && <div className="message alerte"><Icone nom="alerte" /> {pluriel(dehors, 'équipe')} dehors : faites rentrer tout le monde avant de créer une autre course.</div>}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- Course
function Course({ course, bilan, maintenant, agir, nomsEquipe, afficher, lireCarton, lirePoincons, changerPoincons }) {
  const [borne, setBorne] = useState(false);
  const [ouverte, setOuverte] = useState(null);
  const partiGroupe = () => { bip({ frequence: 1200, duree: 0.6, volume: 0.5 }); vibrer(300); agir((c, t) => co.departGroupe(c, t)); };
  return (
    <div className="pile">
      <div className="carte co-barre" style={borne ? undefined : { position: 'sticky', top: 'var(--sous-entete)', zIndex: 5 }} data-bilan>
        <div className="ligne entre">
          <span className="ligne" style={{ gap: 6 }}>
            {bilan.attente > 0 && <span className="badge">{bilan.attente} à partir</span>}
            <span className={`badge ${bilan.dehors ? 'orange' : ''}`}>{bilan.dehors} dehors</span>
            <span className="badge vert">{bilan.rentrees} rentrée{bilan.rentrees > 1 ? 's' : ''}</span>
          </span>
          {bilan.attente > 0 && <button type="button" className="btn principal-btn" onClick={partiGroupe} data-depart-groupe><Icone nom="depart" /> {bilan.rentrees + bilan.dehors ? 'Départ des autres' : 'Départ groupé'}</button>}
        </div>
        {bilan.retards.length > 0 && <div className="message erreur" role="alert" style={{ margin: '8px 0 0' }}><Icone nom="alerte" /> En retard : équipe{bilan.retards.length > 1 ? 's' : ''} {bilan.retards.join(', ')}</div>}
        {!bilan.dehors && !bilan.attente && <div className="message ok" style={{ margin: '8px 0 0' }}><Icone nom="valider" /> Tout le monde est rentré.</div>}
      </div>
      <p className="petit muet" style={{ margin: 0 }}>{course.nom} · {co.FORMATS[course.format].nom} · {pluriel(course.balises.length, 'balise')}{course.limite ? ` · retour en ${course.limite} min${course.format === 'etoile' ? ' par sortie' : ''}` : ''}</p>
      {course.balises.every((b) => b.signe) && !problemeCarton(course.balises) && <button type="button" className="btn" aria-expanded={borne} onClick={() => setBorne(!borne)} data-ouvrir-borne><Icone nom={borne ? 'fermer' : 'camera'} /> {borne ? 'Fermer la caméra' : 'Lire les fiches des équipes'}</button>}
      {borne && <BorneCartons key={course.id} course={course} bilan={bilan} retour={(id, t) => agir((c) => retourParCarton(c, id, t))} appliquer={lireCarton} lirePoincons={lirePoincons} changerPoincons={changerPoincons} />}
      <div className="co-equipes">
        {course.equipes.map((e) => (
          <CarteEquipe key={e.id} course={course} equipe={e} maintenant={maintenant} agir={agir} noms={nomsEquipe(e.eleveIds)} afficher={afficher}
            ouverte={ouverte === e.id} ouvrir={(o) => setOuverte(o ? e.id : null)} />
        ))}
      </div>
    </div>
  );
}

function CarteEquipe({ course, equipe, maintenant, agir, noms, ouverte, ouvrir, afficher }) {
  const r = co.etatEquipe(course, equipe, maintenant);
  const etoile = course.format === 'etoile';
  const proposee = etoile ? co.prochaineBalise(course, equipe) : null;
  const [choix, setChoix] = useState('');
  const balise = course.balises.some((b) => b.numero === choix) && equipe.poincons[choix] !== 'juste' ? choix : proposee;
  const derniere = equipe.sorties[equipe.sorties.length - 1];
  const aControler = etoile && r.etat === 'rentree' && !equipe.poincons[derniere.balise] ? course.balises.find((b) => b.numero === derniere.balise) : null;
  const partir = () => { vibrer(100); bip({ frequence: 1200, duree: 0.2, volume: 0.3 }); setChoix(''); agir((c, t) => co.partir(c, equipe.id, t, balise)); };
  const rentrer = () => { vibrer(100); agir((c, t) => co.rentrer(c, equipe.id, t)); if (!etoile) ouvrir(true); };
  const annuler = () => { agir((c) => co.annulerDernier(c, equipe.id)); afficher(r.etat === 'dehors' ? 'Départ annulé' : 'Retour annulé'); };
  const noter = (numero, etat) => agir((c) => co.noterPoincon(c, equipe.id, numero, etat));
  const peutPartir = r.etat === 'attente' || (etoile && r.etat === 'rentree' && !aControler && proposee);

  return (
    <div className={`carte co-equipe ${r.enRetard ? 'retard' : r.etat}`} data-equipe={equipe.numero} data-etat={r.etat}>
      <div className="ligne entre" style={{ flexWrap: 'nowrap' }}>
        <span><strong className="co-numero">Équipe {equipe.numero}</strong>{noms && <span className="petit co-noms">{noms}</span>}</span>
        {r.etat !== 'attente' && <button type="button" className="btn discret co-petit-btn" aria-label={`Annuler le dernier ${r.etat === 'dehors' ? 'départ' : 'retour'} de l’équipe ${equipe.numero}`} onClick={annuler}><Icone nom="annuler" /></button>}
      </div>

      {r.etat === 'dehors' && (
        <>
          <div className="co-chrono" data-chrono>{duree(r.ecoule)}{etoile && <span className="badge">balise {r.balise}</span>}</div>
          {r.restant !== null && <div className={r.enRetard ? 'co-alerte' : 'petit muet'}>{r.enRetard ? `En retard de ${duree(-r.restant)}` : `reste ${duree(r.restant)}`}</div>}
          <button type="button" className="btn vert plein co-action" onClick={rentrer} data-retour><Icone nom="fin" /> Retour</button>
        </>
      )}

      {aControler && (
        <div className="co-controle" data-controle-etoile>
          <div>Balise <strong>{aControler.numero}</strong>{aControler.code && <> : code <strong className="co-code">{aControler.code}</strong></>}</div>
          <div className="co-deux">
            <button type="button" className="btn vert" onClick={() => noter(aControler.numero, 'juste')} data-juste><Icone nom="valider" /> Juste</button>
            <button type="button" className="btn danger" onClick={() => noter(aControler.numero, 'faux')} data-faux><Icone nom="fermer" /> Faux</button>
          </div>
        </div>
      )}

      {r.etat === 'rentree' && (
        <div className="ligne entre co-bilan">
          <span><strong>{r.justes}/{r.total}</strong> balises · <strong>{r.score}</strong> pt{r.score > 1 ? 's' : ''}{r.penalite > 0 && <span className="petit"> (−{r.penalite} retard)</span>}</span>
          <span className="petit">{duree(r.temps)}{r.minutesRetard > 0 && <> · <span className="co-alerte">{r.minutesRetard} min de retard</span></>}</span>
        </div>
      )}
      {r.etat === 'rentree' && r.aLire && <div className="message alerte" style={{ margin: 0 }} data-a-lire>Balises pas encore lues : montrez de nouveau la fiche, ou contrôlez à la main.</div>}
      {r.etat === 'rentree' && r.aVerifier > 0 && <div className="message alerte" style={{ margin: 0 }} data-a-verifier>À vérifier sur la fiche : {texteAVerifier(equipe)}</div>}

      {peutPartir && (
        <div className={etoile ? 'co-deux' : ''}>
          {etoile && (
            <select aria-label={`Balise pour l’équipe ${equipe.numero}`} value={balise || ''} onChange={(ev) => setChoix(ev.target.value)}>
              {course.balises.filter((b) => equipe.poincons[b.numero] !== 'juste').map((b) => <option key={b.numero} value={b.numero}>Balise {b.numero}{equipe.poincons[b.numero] === 'faux' ? ' (fausse)' : ''}</option>)}
            </select>
          )}
          <button type="button" className="btn principal-btn plein co-action" onClick={partir} data-depart><Icone nom="lecture" /> Départ</button>
        </div>
      )}
      {etoile && r.etat === 'rentree' && !proposee && <div className="message ok" style={{ margin: 0 }}><Icone nom="valider" /> Toutes les balises sont trouvées.</div>}

      {r.etat === 'rentree' && !aControler && (
        <>
          <button type="button" className="btn plein" aria-expanded={ouverte} onClick={() => ouvrir(!ouverte)} data-controler>{ouverte ? 'Fermer le contrôle' : avecIcone('✓ Contrôler les balises')}</button>
          {ouverte && (
            <div className="pile">
              <p className="petit muet" style={{ margin: 0 }}>Touchez une balise : 1 fois juste, 2 fois fausse, 3 fois non trouvée.{r.aVerifier > 0 && ' En orange : à vérifier sur la fiche.'}</p>
              <div className="co-poincons">
                {course.balises.map((b) => {
                  const etat = equipe.poincons[b.numero];
                  const doute = equipe.aVerifier?.includes(b.numero);
                  return (
                    <button key={b.numero} type="button" className={`co-poincon ${etat || (doute ? 'doute' : '')}`} data-poincon={b.numero} aria-label={`Balise ${b.numero}${b.code ? `, code ${b.code}` : ''} : ${{ juste: 'juste', faux: 'fausse' }[etat] || (doute ? 'à vérifier' : 'non trouvée')}`} onClick={() => noter(b.numero, co.poinconSuivant(etat))}>
                      <span>{etat && <Icone nom={etat === 'juste' ? 'valider' : 'fermer'} />} {b.numero}</span>
                      <span className="co-code">{b.code || `${b.points} pt${b.points > 1 ? 's' : ''}`}</span>
                    </button>
                  );
                })}
              </div>
              {!etoile && <button type="button" className="btn discret" onClick={() => agir((c) => course.balises.reduce((acc, b) => co.noterPoincon(acc, equipe.id, b.numero, 'juste'), c))}>Toutes justes</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Résultats
function Resultats({ course, dehors, maintenant, nomsEquipe, afficher }) {
  const lignes = co.classerCourse(course, maintenant);
  const copier = async () => {
    const entete = ['Place', 'Équipe', 'Élèves', 'Balises justes', 'Fausses', 'Points', 'Retard (min)', 'Temps'].join('\t');
    const texte = lignes.map((l) => [l.place ?? '', l.equipe.numero, nomsEquipe(l.equipe.eleveIds), `${l.justes} sur ${l.total}`, l.fausses, l.score, l.minutesRetard, l.temps === null ? '' : duree(l.temps)].join('\t'));
    try { await navigator.clipboard.writeText([entete, ...texte].join('\n')); afficher('Classement copié'); } catch { afficher('Copie refusée par le navigateur'); }
  };
  if (!lignes.some((l) => l.place)) return <div className="vide">Le classement s’affichera au retour de la première équipe.</div>;
  return (
    <div className="pile">
      {lignes.some((l) => l.aVerifier) && <div className="message alerte" data-resultats-a-verifier>Balises à vérifier, comptées comme non trouvées : {lignes.filter((l) => l.aVerifier).map((l) => `équipe ${l.equipe.numero} (${texteAVerifier(l.equipe)})`).join(' ; ')}. Corrigez-les dans l’onglet Course avant de reporter.</div>}
      {lignes.some((l) => l.aLire) && <div className="message alerte" data-resultats-a-lire>Balises pas encore lues : équipe {lignes.filter((l) => l.aLire).map((l) => l.equipe.numero).join(', ')}. Montrez de nouveau la fiche ou contrôlez à la main.</div>}
      {dehors > 0 && <div className="message alerte">Classement provisoire : {pluriel(dehors, 'équipe')} encore dehors.</div>}
      <div className="carte">
        <div className="ligne entre"><strong>{course.nom} · {co.FORMATS[course.format].nom}</strong><button type="button" className="btn discret petit" onClick={copier}><Icone nom="copier" /> Copier</button></div>
        <div className="defile-x"><table className="tableau co-classement" data-classement-co>
          <thead><tr><th>Place</th><th>Équipe</th><th>Balises</th><th>Points</th><th>Temps</th></tr></thead>
          <tbody>{lignes.map((l) => (
            <tr key={l.equipe.id}>
              <td><strong>{l.place ?? '—'}</strong></td>
              <td>Équipe {l.equipe.numero}{l.equipe.eleveIds.length > 0 && <div className="petit muet">{nomsEquipe(l.equipe.eleveIds)}</div>}</td>
              <td>{l.justes}/{l.total}{l.fausses > 0 && <div className="petit muet">{l.fausses} fausse{l.fausses > 1 ? 's' : ''}</div>}</td>
              <td><strong>{l.score}</strong>{l.penalite > 0 && <div className="petit muet">{l.points} − {l.penalite}</div>}</td>
              <td>{l.temps === null ? (l.etat === 'dehors' ? 'dehors' : '—') : duree(l.temps)}{l.minutesRetard > 0 && <div className="petit co-alerte">retard {l.minutesRetard} min</div>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <p className="petit muet" style={{ margin: '8px 0 0' }}>Classement aux points, puis au temps. Gardé sur cet appareil jusqu’à la course suivante.</p>
      </div>
      <div className="carte"><ReportOrientation course={course} maintenant={maintenant} /></div>
    </div>
  );
}
