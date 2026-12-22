import { useEffect, useRef, useState } from 'react';
import * as modeEleve from '../../../lib/modeEleve.js';
import * as sd from '../../../lib/synchroDirect.js';
import { importerSaisiesEleves, exclureTablette } from '../../../lib/serviceResultats.js';
import Icone from '../../composants/Icone.jsx';

const INTERVALLE = 4000;

function depuisQuand(vu, maintenant) {
  if (!vu) return 'jamais vue';
  const s = Math.max(0, Math.round((Date.parse(maintenant) - Date.parse(vu)) / 1000));
  if (s < 60) return `vue il y a ${s} s`;
  if (s < 3600) return `vue il y a ${Math.round(s / 60)} min`;
  return `vue il y a ${Math.round(s / 3600)} h`;
}

/**
 * Suivi en direct (wifi) des tablettes d'une séance : liste des tablettes, intégration
 * automatique des saisies reçues, exclusion d'une tablette, fermeture de la séance.
 * Le serveur ne connaît que des identifiants : les noms sont retrouvés ici, sur l'appareil de l'enseignant.
 */
export default function PanneauDirect({ ev, eleves, observations, nom, fermee }) {
  const [lecture, setLecture] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [recues, setRecues] = useState(0);
  const [occupe, setOccupe] = useState(false);
  const donnees = useRef({ eleves, observations });
  donnees.current = { eleves, observations };
  const enCours = useRef(false);

  useEffect(() => {
    let arret = false;
    const lire = async () => {
      if (enCours.current || document.hidden) return;
      const s = sd.seanceDirecte(ev.id);
      if (!s) return;
      enCours.current = true;
      try {
        const l = await sd.lireSeance(s, s.depuis);
        if (arret) return;
        const fichiers = sd.versFichiers(ev.id, l);
        if (fichiers.length) {
          const plan = modeEleve.planifierImport(fichiers, { evaluation: ev, ...donnees.current });
          const exclues = (l.tablettes || []).filter((t) => t.exclue).map((t) => t.id);
          if (plan.aEcrire.length) {
            await importerSaisiesEleves(ev.id, plan, { tablettesExclues: exclues });
            setRecues((n) => n + plan.aEcrire.length);
          }
          const dernier = l.saisies.reduce((m, x) => (x.r > m ? x.r : m), s.depuis || '');
          sd.noterDepuis(ev.id, dernier || l.maintenant);
        }
        setLecture(l);
        setErreur(null);
      } catch (e) {
        if (!arret) setErreur(e.message);
      } finally {
        enCours.current = false;
      }
    };
    lire();
    const minuterie = setInterval(lire, INTERVALLE);
    return () => { arret = true; clearInterval(minuterie); };
  }, [ev]);

  const s = sd.seanceDirecte(ev.id);
  if (!s) return null;
  const tablettes = lecture?.tablettes || [];
  const doubles = sd.observateursEnDouble(tablettes.filter((t) => !t.exclue));

  const exclure = async (t, exclusion) => {
    setOccupe(true);
    try {
      await sd.exclureTabletteServeur(s, t.id, exclusion);
      await exclureTablette(ev.id, t.id, exclusion);
      setLecture((l) => ({ ...l, tablettes: l.tablettes.map((x) => (x.id === t.id ? { ...x, exclue: exclusion } : x)) }));
    } catch (e) { setErreur(e.message); } finally { setOccupe(false); }
  };
  const fermer = async () => {
    if (!window.confirm('Fermer la séance ? Les tablettes ne pourront plus envoyer de saisies et tout sera effacé du serveur. Les saisies déjà reçues restent dans ÉvalEPS.')) return;
    setOccupe(true);
    try { await sd.fermerSeance(ev.id); fermee(); } catch (e) { setErreur(e.message); fermee(); } finally { setOccupe(false); }
  };

  return (
    <section className="carte pile" data-direct>
      <h2 style={{ marginTop: 0 }}><Icone nom="wifi" /> En direct (wifi)</h2>
      <p className="petit muet" style={{ margin: 0 }}>Les saisies des tablettes arrivent toutes seules et sont intégrées au fur et à mesure. Le serveur ne reçoit aucun nom, seulement des identifiants.</p>
      {erreur && <div className="message erreur">{erreur} — nouvel essai dans quelques secondes.</div>}
      {recues > 0 && <div className="message ok" role="status">{recues} saisie{recues > 1 ? 's' : ''} intégrée{recues > 1 ? 's' : ''} depuis l’ouverture de cette page.</div>}
      {doubles.map((d) => (
        <div key={d.observateur} className="message alerte"><Icone nom="alerte" /> {nom(d.observateur)} a été choisi sur {d.tablettes.length} tablettes. Vérifiez et excluez la mauvaise.</div>
      ))}
      {lecture && tablettes.length === 0 && <div className="vide">Aucune tablette connectée pour l’instant. Faites scanner le QR code de séance.</div>}
      {tablettes.length > 0 && (
        <ul className="liste">
          {tablettes.map((t) => {
            const recent = t.vu && Date.parse(lecture.maintenant) - Date.parse(t.vu) < 30000;
            return (
              <li key={t.id}>
                <div className="element" style={{ cursor: 'default' }}>
                  <span title={recent ? 'Connectée' : 'Pas de nouvelles récentes'} aria-label={recent ? 'Connectée' : 'Pas de nouvelles récentes'} style={{ width: 12, height: 12, borderRadius: '50%', flex: 'none', background: recent ? '#3fbf73' : '#c5ccd4', marginRight: 10 }} />
                  <span style={{ flex: 1 }}>
                    <strong>{t.observateur ? nom(t.observateur) : 'Élève pas encore choisi'}</strong>
                    {doubles.some((d) => d.tablettes.includes(t.id)) && <span className="badge orange" style={{ marginLeft: 6 }}>Nom sur plusieurs tablettes</span>}
                    <br /><span className="petit muet">{t.nom || 'Tablette sans nom'} · {t.nombre} saisie{t.nombre > 1 ? 's' : ''} · {depuisQuand(t.vu, lecture.maintenant)}{t.exclue ? ' · exclue' : ''}</span>
                  </span>
                  <button type="button" className={`btn ${t.exclue ? '' : 'danger'}`} disabled={occupe} onClick={() => exclure(t, !t.exclue)}>{t.exclue ? 'Réintégrer' : 'Exclure'}</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="btn" disabled={occupe} onClick={fermer}>Fermer la séance et effacer du serveur</button>
    </section>
  );
}
