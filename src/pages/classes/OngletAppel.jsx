import { useMemo, useState } from 'react';
import { useListe, useAction, useToast } from '../../outils/useDonnees.js';
import { creer, enregistrerParCle } from '../../../lib/accesDonnees.js';
import { aujourdhui, dateCourte, LIBELLES_PRESENCE, LIBELLES_APTITUDE } from '../../outils/format.js';
import Toast from '../../composants/Toast.jsx';
import Icone from '../../composants/Icone.jsx';

const CYCLE = ['present', 'absent', 'dispense', 'retard'];
const COULEUR = { present: 'vert', absent: 'rouge', dispense: 'orange', retard: '' };

export default function OngletAppel({ classe, ecriture, seanceInitiale }) {
  const { donnees: seances } = useListe('Seance', { classeId: classe.id });
  const { donnees: elevesTous } = useListe('Eleve', { classeId: classe.id, actif: true });
  const tri = useMemo(() => [...seances].sort((a, b) => String(b.date).localeCompare(String(a.date))), [seances]);
  const duJour = tri.find((s) => s.date === aujourdhui());
  const [choisie, setChoisie] = useState(seanceInitiale || '');
  const seanceId = choisie || duJour?.id || '';
  const seance = seances.find((s) => s.id === seanceId);
  const { donnees: presences } = useListe('Presence', { seanceId }, !!seanceId);
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();
  const eleves = useMemo(() => [...elevesTous].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr')), [elevesTous]);

  const statutDe = (eleveId) => presences.find((p) => p.eleveId === eleveId)?.statut || 'present';
  const compte = Object.fromEntries(CYCLE.map((s) => [s, eleves.filter((e) => statutDe(e.id) === s).length]));

  const creerSeance = () => executer(async () => {
    const s = await creer('Seance', { classeId: classe.id, date: aujourdhui(), activiteId: '', evaluationId: '', notes: '' });
    setChoisie(s.id);
  });

  const basculer = (eleve) => {
    if (!ecriture || !seance) return;
    const suivant = CYCLE[(CYCLE.indexOf(statutDe(eleve.id)) + 1) % CYCLE.length];
    executer(async () => {
      await enregistrerParCle('Presence', ['seanceId', 'eleveId'], { seanceId: seance.id, eleveId: eleve.id, statut: suivant, commentaire: '' });
      afficher(`${eleve.prenom} : ${LIBELLES_PRESENCE[suivant]}`);
    });
  };

  return (
    <div>
      <div className="ligne" style={{ marginBottom: 12 }}>
        <label className="champ" style={{ flex: 1, minWidth: 200, margin: 0 }}><span>Séance</span>
          <select value={seanceId} onChange={(e) => setChoisie(e.target.value)}>
            {!tri.length && <option value="">Aucune séance</option>}
            {tri.map((s) => <option key={s.id} value={s.id}>{dateCourte(s.date)}{s.date === aujourdhui() ? ' (aujourd’hui)' : ''}</option>)}
          </select>
        </label>
        {ecriture && !duJour && <button type="button" className="btn principal-btn" onClick={creerSeance}><Icone nom="ajouter" /> Séance du jour</button>}
      </div>
      {erreur && <div className="message erreur">{erreur}</div>}
      {seance && (
        <>
          <div className="carte ligne" style={{ position: 'sticky', top: 'var(--sous-entete)', zIndex: 5, justifyContent: 'space-around' }}>
            {CYCLE.map((s) => <span key={s} className={`badge ${COULEUR[s]}`}>{LIBELLES_PRESENCE[s]} : {compte[s]}</span>)}
          </div>
          {ecriture && <p className="muet petit">Tous les élèves sont présents par défaut. Touchez un élève pour passer à absent, dispensé puis retard. Enregistrement automatique.</p>}
          <ul className="liste">
            {eleves.map((e) => {
              const st = statutDe(e.id);
              return (
                <li key={e.id}>
                  <button type="button" className="element" onClick={() => basculer(e)} disabled={!ecriture} aria-label={`${e.nom} ${e.prenom} : ${LIBELLES_PRESENCE[st]}`}>
                    <span style={{ flex: 1 }}><strong>{e.nom}</strong> {e.prenom} {e.aptitude !== 'apte' && <span className="muet petit">({LIBELLES_APTITUDE[e.aptitude]})</span>}</span>
                    <span className={`badge ${COULEUR[st]}`} style={{ minWidth: 92, textAlign: 'center' }}>{LIBELLES_PRESENCE[st]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
