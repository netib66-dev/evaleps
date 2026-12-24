import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useEnregistrement, useListe, useUtilisateur, useAction, useToast } from '../../outils/useDonnees.js';
import { creer, modifier, supprimer, lister } from '../../../lib/accesDonnees.js';
import { repartitionPoids, NIVEAUX_ECHELLE_DEFAUT, TYPES_NUMERIQUES } from '../../../lib/bareme.js';
import { appliquerOrdre, dupliquerActivite, supprimerActivite, evaluationsDeActivite } from '../../../lib/serviceReferentiel.js';
import { CHAMPS_APPRENTISSAGE, LIBELLES_TYPE } from '../../outils/format.js';
import EditeurBareme from './EditeurBareme.jsx';
import Toast from '../../composants/Toast.jsx';
import Icone from '../../composants/Icone.jsx';

const parOrdre = (a, b) => (Number(a.ordre) || 0) - (Number(b.ordre) || 0);

function baremeParDefaut(type) {
  if (type === 'case') return { points: 1 };
  if (type === 'echelle') return { niveaux: NIVEAUX_ECHELLE_DEFAUT };
  if (TYPES_NUMERIQUES.includes(type)) return { mode: 'paliers', paliers: [{ de: 0, a: '', points: 0 }] };
  return {};
}

/** Liste réordonnable : glisser-déposer sur ordinateur, flèches partout. */
function useGlisser(entite, liste, executer) {
  const [glisse, setGlisse] = useState(null);
  return {
    poignee: (el) => ({
      draggable: true,
      onDragStart: (e) => { e.dataTransfer.setData('text/plain', el.id); setGlisse(el.id); },
      onDragEnd: () => setGlisse(null),
    }),
    props: (el) => ({
      onDragOver: (e) => { if (glisse) e.preventDefault(); },
      onDrop: (e) => { e.preventDefault(); if (glisse && glisse !== el.id) executer(() => appliquerOrdre(entite, liste, glisse, el.id)); setGlisse(null); },
    }),
    monter: (el) => { const t = [...liste].sort(parOrdre); const i = t.findIndex((x) => x.id === el.id); if (i > 0) executer(() => appliquerOrdre(entite, liste, el.id, t[i - 1].id)); },
    descendre: (el) => { const t = [...liste].sort(parOrdre); const i = t.findIndex((x) => x.id === el.id); if (i < t.length - 1) executer(() => appliquerOrdre(entite, liste, el.id, t[i + 1].id)); },
  };
}

function EditeurCritere({ critere, tousCriteres = [], lectureSeule, fermer, executer, afficher }) {
  const [k, setK] = useState(critere);
  useEffect(() => setK(critere), [critere]);
  const enregistrer = () => executer(async () => {
    const { id, dateCreation, modifieLe, enseignantId, ...champs } = k;
    await modifier('Critere', critere.id, { ...champs, libelle: k.libelle.trim(), nbEssais: Math.max(1, Number(k.nbEssais) || 1) });
    afficher('Critère enregistré'); fermer();
  });
  return (
    <div className="carte" style={{ borderColor: 'var(--bleu-2)', borderWidth: 2 }}>
      <fieldset disabled={lectureSeule} style={{ border: 0, padding: 0, margin: 0 }}>
        <label className="champ"><span>Libellé</span><input required value={k.libelle} onChange={(e) => setK({ ...k, libelle: e.target.value })} /></label>
        <div className="grille">
          <label className="champ"><span>Type de saisie</span>
            <select value={k.typeSaisie} onChange={(e) => setK({ ...k, typeSaisie: e.target.value, bareme: baremeParDefaut(e.target.value), unite: e.target.value === 'temps' ? 's' : e.target.value === 'distance' ? 'm' : k.unite })}>
              {Object.entries(LIBELLES_TYPE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          {TYPES_NUMERIQUES.includes(k.typeSaisie) && (
            <>
              <label className="champ"><span>Unité</span><input value={k.unite || ''} placeholder="s, m, points…" onChange={(e) => setK({ ...k, unite: e.target.value })} /></label>
              <label className="champ"><span>Sens</span>
                <select value={k.sens} onChange={(e) => setK({ ...k, sens: e.target.value })}><option value="plus_haut">Plus haut = mieux</option><option value="plus_bas">Plus bas = mieux</option></select>
              </label>
            </>
          )}
          {['nombre', 'score'].includes(k.typeSaisie) && (
            <label className="champ"><span>Saisie</span>
              <span className="ligne" style={{ gap: 8 }}>
                <label className="case"><input type="checkbox" checked={!!k.compteur} onChange={(e) => setK({ ...k, compteur: e.target.checked })} />Compteur (gros bouton +1)</label>
                {k.compteur && <input type="color" aria-label="Couleur du compteur" value={k.couleur || '#2f6fd6'} onChange={(e) => setK({ ...k, couleur: e.target.value })} style={{ width: 48, padding: 2 }} />}
                {k.compteur && <label className="case" title="Sinon, un compteur non touché vaut 0 dès que l’élève a une saisie"><input type="checkbox" checked={!!k.facultatif} onChange={(e) => setK({ ...k, facultatif: e.target.checked })} />Facultatif (vide = ne compte pas, ex. arrêts du gardien)</label>}
              </span>
            </label>
          )}
          <label className="champ"><span>Poids</span><input type="number" min="0" step="any" value={k.poids} onChange={(e) => setK({ ...k, poids: Number(e.target.value) })} /></label>
          {k.typeSaisie !== 'texte' && (
            <>
              <label className="champ"><span>Nombre d’essais</span><input type="number" min="1" max="10" value={k.nbEssais || 1} onChange={(e) => setK({ ...k, nbEssais: Number(e.target.value) })} /></label>
              <label className="champ"><span>Essai retenu</span>
                <select value={k.essaiRetenu || 'meilleur'} onChange={(e) => setK({ ...k, essaiRetenu: e.target.value })}><option value="meilleur">Meilleur</option><option value="dernier">Dernier</option><option value="moyenne">Moyenne</option></select>
              </label>
            </>
          )}
        </div>
      </fieldset>
      <EditeurBareme critere={k} autresCriteres={tousCriteres.filter((x) => x.id !== k.id && TYPES_NUMERIQUES.includes(x.typeSaisie))} changer={(bareme) => setK({ ...k, bareme })} lectureSeule={lectureSeule} />
      <div className="ligne" style={{ marginTop: 12 }}>
        {!lectureSeule && <button type="button" className="btn vert" onClick={enregistrer}>Enregistrer le critère</button>}
        <button type="button" className="btn discret" onClick={fermer}>{lectureSeule ? 'Fermer' : 'Annuler'}</button>
        {!lectureSeule && <button type="button" className="btn danger discret" onClick={() => window.confirm('Supprimer ce critère ?') && executer(async () => { await supprimer('Critere', critere.id); fermer(); })}>Supprimer</button>}
      </div>
    </div>
  );
}

function BlocCompetence({ competence, criteres, tousCriteres, pourcentage, lectureSeule, glisser, executer, afficher }) {
  const [ouvert, setOuvert] = useState(null);
  const triees = [...criteres].sort(parOrdre);
  const poidsCrit = repartitionPoids(triees);
  const glisserCrit = useGlisser('Critere', criteres, executer);
  const ajouter = () => executer(async () => {
    const k = await creer('Critere', { competenceId: competence.id, libelle: 'Nouveau critère', typeSaisie: 'echelle', unite: '', sens: 'plus_haut', poids: 1, ordre: triees.length + 1, bareme: baremeParDefaut('echelle'), nbEssais: 1, essaiRetenu: 'meilleur' });
    setOuvert(k.id);
  });
  return (
    <div className="carte" {...(lectureSeule ? {} : glisser.props(competence))}>
      <div className="ligne">
        {!lectureSeule && <span aria-hidden className="cache-mobile" style={{ cursor: 'grab', fontSize: '1.4rem', padding: '0 4px' }} {...glisser.poignee(competence)}>⠿</span>}
        <input aria-label="Nom de la compétence" disabled={lectureSeule} defaultValue={competence.nom} key={competence.nom} style={{ flex: 1, minWidth: 180, fontWeight: 700 }}
          onBlur={(e) => e.target.value.trim() && e.target.value !== competence.nom && executer(() => modifier('Competence', competence.id, { nom: e.target.value.trim() }))} />
        <label className="ligne" style={{ gap: 6 }}>Poids
          <input type="number" min="0" step="any" disabled={lectureSeule} defaultValue={competence.poids} key={competence.poids} style={{ width: 90 }}
            onBlur={(e) => Number(e.target.value) !== competence.poids && executer(() => modifier('Competence', competence.id, { poids: Number(e.target.value) }))} />
        </label>
        <span className="badge">{pourcentage} %</span>
        {!lectureSeule && (
          <>
            <button type="button" className="btn discret" aria-label="Monter" onClick={() => glisser.monter(competence)}><Icone nom="haut" /></button>
            <button type="button" className="btn discret" aria-label="Descendre" onClick={() => glisser.descendre(competence)}><Icone nom="bas" /></button>
            <button type="button" className="btn discret danger" aria-label="Supprimer la compétence" onClick={() => window.confirm(`Supprimer « ${competence.nom} » et ses critères ?`) && executer(async () => {
              for (const k of criteres) await supprimer('Critere', k.id);
              await supprimer('Competence', competence.id);
            })}><Icone nom="fermer" /></button>
          </>
        )}
      </div>
      {(criteres.length > 1 || competence.auChoix) && <label className="case petit" style={{ marginTop: 8 }}>
        <input type="checkbox" disabled={lectureSeule} checked={!!competence.auChoix} onChange={(e) => executer(() => modifier('Competence', competence.id, { auChoix: e.target.checked }))} />
        Un seul critère à remplir, au choix (ex. une durée ou un contrat parmi plusieurs) : si plusieurs sont remplis, le meilleur compte
      </label>}
      {(Number(competence.cumulMax) > 0 || competence.ratio || criteres.some((k) => k.bareme?.mode === 'parAction')) && (
        <div className="ligne petit" style={{ marginTop: 8, gap: 8 }}>
          <label className="ligne" style={{ gap: 6 }}>Points par action :
            <select disabled={lectureSeule} aria-label="Calcul de la compétence" value={competence.ratio ? 'ratio' : Number(competence.cumulMax) > 0 ? 'cumul' : ''}
              onChange={(e) => executer(() => modifier('Competence', competence.id, { ratio: e.target.value === 'ratio', cumulMax: e.target.value === 'cumul' ? (Number(competence.cumulMax) || 10) : 0 }))}>
              <option value="">— non utilisés —</option>
              <option value="ratio">Ratio d’efficacité (points ÷ points possibles sur les actions tentées)</option>
              <option value="cumul">Additionner (total plafonné)</option>
            </select>
          </label>
          {!competence.ratio && Number(competence.cumulMax) > 0 && (
            <label className="ligne" style={{ gap: 6 }}>total entre 0 et
              <input type="number" min="1" step="any" aria-label="Maximum du total" disabled={lectureSeule} value={competence.cumulMax || ''} style={{ width: 80 }}
                onChange={(e) => executer(() => modifier('Competence', competence.id, { cumulMax: Math.max(0, Number(e.target.value) || 0) }))} />
              points = 100 %</label>
          )}
        </div>
      )}
      {competence.efficience && <p className="petit muet" style={{ margin: '8px 0 0' }}>Calcul automatique : balises validées ÷ temps, comparé au ratio de référence. Temps limite, référence et retard se règlent dans chaque évaluation.</p>}
      <ul className="liste" style={{ marginTop: 10 }}>
        {triees.map((k, i) => (
          <li key={k.id} {...(lectureSeule ? {} : glisserCrit.props(k))}>
            {ouvert === k.id ? (
              <div style={{ padding: 8 }}><EditeurCritere critere={k} tousCriteres={tousCriteres} lectureSeule={lectureSeule} fermer={() => setOuvert(null)} executer={executer} afficher={afficher} /></div>
            ) : (
              <div className="element">
                {!lectureSeule && <span aria-hidden className="cache-mobile" style={{ cursor: 'grab', fontSize: '1.3rem' }} {...glisserCrit.poignee(k)}>⠿</span>}
                <button type="button" style={{ all: 'unset', flex: 1, cursor: 'pointer' }} onClick={() => setOuvert(k.id)}>
                  <strong>{k.libelle}</strong><br /><span className="muet petit">{LIBELLES_TYPE[k.typeSaisie]}{k.unite ? ` (${k.unite})` : ''}{k.nbEssais > 1 ? ` · ${k.nbEssais} essais, ${k.essaiRetenu}` : ''}</span>
                </button>
                <span className="badge">{k.typeSaisie === 'texte' ? '—' : `${poidsCrit[i]} %`}</span>
                {!lectureSeule && <button type="button" className="btn discret" aria-label="Monter" onClick={() => glisserCrit.monter(k)}><Icone nom="haut" /></button>}
                {!lectureSeule && <button type="button" className="btn discret" aria-label="Descendre" onClick={() => glisserCrit.descendre(k)}><Icone nom="bas" /></button>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {!lectureSeule && <button type="button" className="btn" style={{ marginTop: 8 }} onClick={ajouter}><Icone nom="ajouter" /> Critère</button>}
    </div>
  );
}

export default function EditeurActivite() {
  const { id } = useParams();
  const navigate = useNavigate();
  const u = useUtilisateur();
  const { donnee: activite, chargement } = useEnregistrement('Activite', id);
  const { donnees: competences } = useListe('Competence', { activiteId: id });
  const { donnees: criteres } = useListe('Critere', { competenceId: competences.map((c) => c.id) });
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();
  const glisser = useGlisser('Competence', competences, executer);
  const [suppression, setSuppression] = useState(null);
  if (chargement) return null;
  if (!activite) return <div className="vide">Activité introuvable.</div>;
  const lectureSeule = activite.enseignantId !== u.id;
  const triees = [...competences].sort(parOrdre);
  const pourcentages = repartitionPoids(triees);
  const maj = (champs) => executer(async () => { await modifier('Activite', activite.id, champs); afficher('Enregistré'); });

  return (
    <div>
      <p className="petit"><Link to="/evaluations?onglet=activites">‹ Activités</Link></p>
      {lectureSeule && (
        <div className="message info ligne entre">
          <span>Modèle d’un collègue : lecture seule.</span>
          {u.role === 'enseignant' && <button type="button" className="btn" onClick={() => executer(async () => { const n = await dupliquerActivite(activite.id, activite.nom); navigate(`/activites/${n.id}`); })}>Dupliquer pour modifier</button>}
        </div>
      )}
      <div className="carte">
        <fieldset disabled={lectureSeule} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className="champ"><span>Activité (APSA)</span><input defaultValue={activite.nom} key={activite.nom} onBlur={(e) => e.target.value.trim() && e.target.value !== activite.nom && maj({ nom: e.target.value.trim() })} style={{ fontSize: '1.2rem', fontWeight: 700 }} /></label>
          <div className="grille">
            <label className="champ"><span>Champ d’apprentissage</span>
              <select value={activite.champApprentissage} onChange={(e) => maj({ champApprentissage: e.target.value })}>{Object.entries(CHAMPS_APPRENTISSAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            <label className="champ"><span>Niveau</span><input defaultValue={activite.niveau} key={activite.niveau} onBlur={(e) => e.target.value !== activite.niveau && maj({ niveau: e.target.value })} /></label>
          </div>
          <label className="case"><input type="checkbox" checked={!!activite.estModele} onChange={(e) => maj({ estModele: e.target.checked })} />Partager comme modèle (les collègues peuvent la lire et la dupliquer)</label>
        </fieldset>
      </div>
      {erreur && <div className="message erreur">{erreur}</div>}
      <div className="ligne entre"><h2>Compétences et critères</h2><span className="muet petit">Total des poids : {pourcentages.reduce((s, x) => s + x, 0).toFixed(0)} %</span></div>
      {!triees.length && <div className="vide">Aucune compétence.</div>}
      {triees.map((c, i) => (
        <BlocCompetence key={c.id} competence={c} criteres={criteres.filter((k) => k.competenceId === c.id)} tousCriteres={criteres} pourcentage={pourcentages[i]} lectureSeule={lectureSeule} glisser={glisser} executer={executer} afficher={afficher} />
      ))}
      {!lectureSeule && (
        <button type="button" className="btn principal-btn" onClick={() => executer(async () => {
          const n = (await lister('Competence', { activiteId: activite.id })).length;
          await creer('Competence', { activiteId: activite.id, nom: `Compétence ${n + 1}`, description: '', poids: 1, ordre: n + 1 });
        })}><Icone nom="ajouter" /> Compétence</button>
      )}
      {(activite.enseignantId === u.id || u.role === 'admin') && u.role !== 'consultation' && (
        <div style={{ marginTop: 28 }}>
          <button type="button" className="btn danger discret avec-icone" data-supprimer-activite onClick={() => executer(async () => setSuppression(await evaluationsDeActivite(activite.id)))}><Icone nom="supprimer" /> Supprimer l’activité</button>
        </div>
      )}
      {suppression && (
        <FenetreSuppressionActivite activite={activite} evaluations={suppression} fermer={() => setSuppression(null)}
          confirmer={() => executer(async () => { await supprimerActivite(activite.id); setSuppression(null); navigate('/evaluations?onglet=activites'); })} />
      )}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}

function FenetreSuppressionActivite({ activite, evaluations, fermer, confirmer }) {
  return (
    <div className="fenetre-maj" role="dialog" aria-modal="true" aria-labelledby="titre-suppr-act" onClick={fermer}>
      <div className="carte-maj" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'left' }} data-fenetre-suppr-activite>
        <div className="icone-maj" aria-hidden="true" style={{ background: 'linear-gradient(135deg,#b3261e,#e05a4f)' }}><Icone nom="supprimer" /></div>
        <h2 id="titre-suppr-act" style={{ textAlign: 'center', color: '#9b1c14' }}>Supprimer l’activité « {activite.nom} » ?</h2>
        <p>Ses compétences, critères et barèmes seront effacés de cet appareil{activite.estModele ? ', et elle ne sera plus proposée comme modèle aux collègues' : ''}.</p>
        {evaluations.length > 0
          ? <div className="message info petit">{evaluations.length} évaluation{evaluations.length > 1 ? 's ont' : ' a'} été créée{evaluations.length > 1 ? 's' : ''} avec cette activité ({evaluations.map((e) => e.nom).join(', ')}). {evaluations.length > 1 ? 'Elles gardent leur barème, leurs observations et leurs notes' : 'Elle garde son barème, ses observations et ses notes'} ; seul « Reprendre le barème de l’activité » ne sera plus possible.</div>
          : <p className="petit muet">Aucune évaluation n’utilise cette activité.</p>}
        <button type="button" className="btn danger plein" onClick={confirmer} data-confirmer-suppr-activite>Supprimer l’activité</button>
        <button type="button" className="btn plein" onClick={fermer} autoFocus>Annuler</button>
      </div>
    </div>
  );
}
