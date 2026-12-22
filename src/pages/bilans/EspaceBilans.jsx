import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useListe } from '../../outils/useDonnees.js';
import { resume, progression } from '../../../lib/statistiques.js';
import { CHAMPS_APPRENTISSAGE, LIBELLES_STATUT, COULEUR_STATUT, dateCourte, classeNiveau } from '../../outils/format.js';
import { Courbe } from '../../composants/Graphiques.jsx';
import Onglets from '../../composants/Onglets.jsx';
import { TitrePage } from '../../composants/Icone.jsx';

function Historique({ evaluations, classes, activites }) {
  const [f, setF] = useState({ annee: '', classe: '', activite: '', ca: '' });
  const classeDe = (id) => classes.find((c) => c.id === id);
  const annees = [...new Set(classes.map((c) => c.anneeScolaire))].sort().reverse();
  const nomsActivites = [...new Set(evaluations.map((e) => e.copieCriteres?.activite?.nom).filter(Boolean))].sort();
  const liste = evaluations
    .filter((e) => !f.annee || classeDe(e.classeId)?.anneeScolaire === f.annee)
    .filter((e) => !f.classe || e.classeId === f.classe)
    .filter((e) => !f.activite || e.copieCriteres?.activite?.nom === f.activite)
    .filter((e) => !f.ca || (e.copieCriteres?.activite?.champApprentissage || activites.find((a) => a.id === e.activiteId)?.champApprentissage) === f.ca)
    .sort((a, b) => String(b.dateDebut).localeCompare(String(a.dateDebut)));
  return (
    <div>
      <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', marginBottom: 12 }}>
        <select aria-label="Année" value={f.annee} onChange={(e) => setF({ ...f, annee: e.target.value })}><option value="">Toutes les années</option>{annees.map((a) => <option key={a}>{a}</option>)}</select>
        <select aria-label="Classe" value={f.classe} onChange={(e) => setF({ ...f, classe: e.target.value })}><option value="">Toutes les classes</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.anneeScolaire})</option>)}</select>
        <select aria-label="Activité" value={f.activite} onChange={(e) => setF({ ...f, activite: e.target.value })}><option value="">Toutes les activités</option>{nomsActivites.map((a) => <option key={a}>{a}</option>)}</select>
        <select aria-label="Champ d’apprentissage" value={f.ca} onChange={(e) => setF({ ...f, ca: e.target.value })}><option value="">Tous les champs</option>{Object.entries(CHAMPS_APPRENTISSAGE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      </div>
      {!liste.length && <div className="vide">Aucune évaluation pour ces filtres.</div>}
      {liste.map((e) => (
        <Link key={e.id} className="carte cliquable" to={`/bilans/${e.id}`}>
          <div className="ligne entre"><strong>{e.nom}</strong><span className={`badge ${COULEUR_STATUT[e.statut]}`}>{LIBELLES_STATUT[e.statut]}</span></div>
          <div className="muet petit">{classeDe(e.classeId)?.nom} · {e.copieCriteres?.activite?.nom} · {dateCourte(e.dateDebut)}</div>
        </Link>
      ))}
    </div>
  );
}

function Progres({ evaluations, classes, resultats, eleves }) {
  const [classeId, setClasseId] = useState(classes[0]?.id || '');
  const [eleveId, setEleveId] = useState('');
  const evClasse = evaluations.filter((e) => e.classeId === classeId && e.statut !== 'brouillon').sort((a, b) => String(a.dateDebut).localeCompare(String(b.dateDebut)));
  const [avantId, setAvant] = useState('');
  const [apresId, setApres] = useState('');
  const elevesClasse = eleves.filter((e) => e.classeId === classeId).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const res = (evId) => resultats.filter((r) => r.evaluationId === evId);
  const avant = evClasse.find((e) => e.id === avantId);
  const apres = evClasse.find((e) => e.id === apresId);
  const memeActivite = avant && apres && avant.copieCriteres?.activite?.nom === apres.copieCriteres?.activite?.nom;
  const comparaison = useMemo(() => (avant && apres ? progression(res(avant.id), res(apres.id)) : []), [avant, apres, resultats]);
  const nom = (id) => { const e = eleves.find((x) => x.id === id); return e ? `${e.nom} ${e.prenom}` : '—'; };

  const points = evClasse.map((e) => {
    if (eleveId) {
      const r = res(e.id).find((x) => x.eleveId === eleveId);
      return { libelle: dateCourte(e.dateDebut), valeur: r?.note ?? null, detail: e.nom };
    }
    return { libelle: dateCourte(e.dateDebut), valeur: resume(res(e.id).map((r) => r.note).filter((n) => n !== null)).moyenne, detail: `${e.nom} (moyenne)` };
  });

  return (
    <div>
      <div className="grille" style={{ marginBottom: 12 }}>
        <label className="champ"><span>Classe</span><select value={classeId} onChange={(e) => { setClasseId(e.target.value); setEleveId(''); setAvant(''); setApres(''); }}>{classes.map((c) => <option key={c.id} value={c.id}>{c.nom} ({c.anneeScolaire})</option>)}</select></label>
        <label className="champ"><span>Élève (facultatif)</span><select value={eleveId} onChange={(e) => setEleveId(e.target.value)}><option value="">Toute la classe (moyenne)</option>{elevesClasse.map((e) => <option key={e.id} value={e.id}>{e.nom} {e.prenom}</option>)}</select></label>
      </div>
      <h3>{eleveId ? `Notes de ${nom(eleveId)}` : 'Moyenne de la classe'} au fil des évaluations</h3>
      <div className="carte"><Courbe titre="Évolution des notes" points={points} /></div>

      {eleveId && evClasse.length > 0 && (
        <>
          <h3>Niveaux de compétence</h3>
          <div className="defile-x"><table className="tableau">
            <thead><tr><th>Évaluation</th><th>Compétences</th><th>Note</th></tr></thead>
            <tbody>{evClasse.map((e) => {
              const r = res(e.id).find((x) => x.eleveId === eleveId);
              return (
                <tr key={e.id}><td>{e.nom}<br /><span className="muet petit">{dateCourte(e.dateDebut)}</span></td>
                  <td><div className="ligne" style={{ gap: 4 }}>{(e.copieCriteres?.competences || []).map((c) => <span key={c.id} className={`badge ${classeNiveau(r?.scoresCompetences?.[c.id]?.niveau)}`} style={{ color: 'var(--texte)' }}>{c.nom} : {r?.scoresCompetences?.[c.id]?.niveau || '—'}</span>)}</div></td>
                  <td>{r?.note === null || r?.note === undefined ? '—' : String(r.note).replace('.', ',')}</td></tr>
              );
            })}</tbody>
          </table></div>
        </>
      )}

      <h3>Comparer deux évaluations (diagnostique / finale)</h3>
      <div className="grille">
        <label className="champ"><span>Avant</span><select value={avantId} onChange={(e) => setAvant(e.target.value)}><option value="">Choisir…</option>{evClasse.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}</select></label>
        <label className="champ"><span>Après</span><select value={apresId} onChange={(e) => setApres(e.target.value)}><option value="">Choisir…</option>{evClasse.filter((e) => e.id !== avantId).map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}</select></label>
      </div>
      {avant && apres && !memeActivite && <div className="message alerte">Ces deux évaluations ne portent pas sur la même activité.</div>}
      {avant && apres && (
        <>
          <div className="grille" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {(() => { const g = comparaison.filter((c) => c.ecart > 0).length; const m = resume(comparaison.map((c) => c.ecart)).moyenne; return [['Élèves comparés', comparaison.length], ['En progrès', g], ['Écart moyen', m === null ? '—' : `${m > 0 ? '+' : ''}${String(m).replace('.', ',')}`]]; })().map(([l, v]) => (
              <div className="carte stat" key={l}><div className="valeur">{v}</div><div className="muet petit">{l}</div></div>
            ))}
          </div>
          <div className="defile-x"><table className="tableau">
            <thead><tr><th>Élève</th><th>Avant</th><th>Après</th><th>Écart</th></tr></thead>
            <tbody>{comparaison.sort((a, b) => b.ecart - a.ecart).map((c) => (
              <tr key={c.eleveId}><td>{nom(c.eleveId)}</td><td>{String(c.avant).replace('.', ',')}</td><td>{String(c.apres).replace('.', ',')}</td><td style={{ color: c.ecart > 0 ? 'var(--vert)' : c.ecart < 0 ? 'var(--rouge)' : undefined, fontWeight: 700 }}>{c.ecart > 0 ? '▲ +' : c.ecart < 0 ? '▼ ' : ''}{String(c.ecart).replace('.', ',')}</td></tr>
            ))}</tbody>
          </table></div>
        </>
      )}
    </div>
  );
}

export default function EspaceBilans() {
  const [params, setParams] = useSearchParams();
  const onglet = params.get('onglet') === 'progres' ? 'progres' : 'historique';
  const { donnees: evaluations } = useListe('Evaluation');
  const { donnees: classes } = useListe('Classe');
  const { donnees: activites } = useListe('Activite');
  const { donnees: resultats } = useListe('Resultat');
  const { donnees: eleves } = useListe('Eleve');
  return (
    <div>
      <TitrePage icone="bilans" couleur="violet">Bilans</TitrePage>
      <Onglets onglets={[{ cle: 'historique', libelle: 'Évaluations' }, { cle: 'progres', libelle: 'Suivi des progrès' }]} actif={onglet} changer={(o) => setParams({ onglet: o })} />
      {onglet === 'historique' && <Historique evaluations={evaluations} classes={classes} activites={activites} />}
      {onglet === 'progres' && (classes.length ? <Progres key={classes.length} evaluations={evaluations} classes={classes} resultats={resultats} eleves={eleves} /> : <div className="vide">Aucune classe.</div>)}
    </div>
  );
}
