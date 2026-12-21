import { useMemo, useState } from 'react';
import { Plus, Shuffle } from 'lucide-react';
import { useListe, useAction, useToast } from '../../outils/useDonnees.js';
import { creer, modifier, supprimer } from '../../../lib/accesDonnees.js';
import { genererGroupesAleatoires, deplacerEleve } from '../../../lib/groupes.js';
import Toast from '../../composants/Toast.jsx';

export default function OngletGroupes({ classe, ecriture }) {
  const { donnees: groupes } = useListe('Groupe', { classeId: classe.id });
  const { donnees: elevesTous } = useListe('Eleve', { classeId: classe.id, actif: true });
  const eleves = useMemo(() => [...elevesTous].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), [elevesTous]);
  const usages = useMemo(() => [...new Set(groupes.map((g) => g.usage || 'Sans usage'))].sort(), [groupes]);
  const [usageChoisi, setUsage] = useState('');
  const usage = usageChoisi || usages[0] || '';
  const duUsage = groupes.filter((g) => (g.usage || 'Sans usage') === usage).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
  const [aleatoire, setAleatoire] = useState(null);
  const [nouveau, setNouveau] = useState(null);
  const [membres, setMembres] = useState(null);
  const [glisse, setGlisse] = useState(null);
  const { erreur, executer } = useAction();
  const { toast, afficher, fermer } = useToast();

  const nom = (id) => { const e = eleves.find((x) => x.id === id); return e ? `${e.nom} ${e.prenom}` : null; };
  const sansGroupe = eleves.filter((e) => !duUsage.some((g) => (g.eleveIds || []).includes(e.id)));

  const deplacer = (eleveId, groupeId) => executer(async () => {
    for (const m of deplacerEleve(duUsage, eleveId, groupeId)) await modifier('Groupe', m.id, { eleveIds: m.eleveIds });
    afficher('Enregistré');
  });

  const genererAleatoire = (e) => {
    e.preventDefault();
    executer(async () => {
      const u = aleatoire.usage.trim() || 'Groupes';
      const existants = groupes.filter((g) => g.usage === u);
      if (existants.length && !window.confirm(`Remplacer les ${existants.length} groupes « ${u} » ?`)) return;
      for (const g of existants) await supprimer('Groupe', g.id);
      const repartition = genererGroupesAleatoires(eleves, {
        [aleatoire.critere]: Number(aleatoire.valeur), equilibrerSexe: aleatoire.equilibrer,
      });
      for (const [i, ids] of repartition.entries()) await creer('Groupe', { nom: `Groupe ${i + 1}`, classeId: classe.id, usage: u, eleveIds: ids });
      setUsage(u); setAleatoire(null); afficher(`${repartition.length} groupes créés`);
    });
  };

  const colonne = (titre, ids, groupe) => (
    <div
      className="carte" style={{ minWidth: 200, flex: '1 1 200px', background: glisse ? '#f9fbfd' : undefined }}
      onDragOver={(e) => { if (ecriture) e.preventDefault(); }}
      onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) deplacer(id, groupe?.id ?? null); setGlisse(null); }}
    >
      <div className="ligne entre">
        {groupe && ecriture
          ? <input aria-label="Nom du groupe" defaultValue={groupe.nom} onBlur={(e) => e.target.value.trim() && e.target.value !== groupe.nom && executer(() => modifier('Groupe', groupe.id, { nom: e.target.value.trim() }))} style={{ fontWeight: 700 }} />
          : <strong>{titre}</strong>}
      </div>
      <p className="muet petit">{ids.length} élève(s)</p>
      <div className="ligne" style={{ gap: 6 }}>
        {ids.map((id) => nom(id) && (
          <span key={id} className="badge" draggable={ecriture} onDragStart={(e) => { e.dataTransfer.setData('text/plain', id); setGlisse(id); }} onDragEnd={() => setGlisse(null)} style={{ cursor: ecriture ? 'grab' : 'default', padding: '6px 10px' }}>{nom(id)}</span>
        ))}
      </div>
      {groupe && ecriture && (
        <div className="ligne" style={{ marginTop: 10 }}>
          <button type="button" className="btn" onClick={() => setMembres(membres === groupe.id ? null : groupe.id)}>{membres === groupe.id ? 'Fermer' : 'Choisir les membres'}</button>
          <button type="button" className="btn danger discret" onClick={() => window.confirm(`Supprimer « ${groupe.nom} » ?`) && executer(() => supprimer('Groupe', groupe.id))}>Supprimer</button>
        </div>
      )}
      {groupe && membres === groupe.id && (
        <div style={{ marginTop: 8 }}>
          {eleves.map((e) => {
            const dedans = (groupe.eleveIds || []).includes(e.id);
            const ailleurs = duUsage.find((g) => g.id !== groupe.id && (g.eleveIds || []).includes(e.id));
            return (
              <label key={e.id} className="case">
                <input type="checkbox" checked={dedans} onChange={() => deplacer(e.id, dedans ? null : groupe.id)} />
                {e.nom} {e.prenom} {ailleurs && <span className="muet petit">({ailleurs.nom})</span>}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div>
      <div className="ligne" style={{ marginBottom: 12 }}>
        {usages.length > 0 && (
          <label className="champ" style={{ margin: 0, flex: 1, minWidth: 200 }}><span>Usage</span>
            <select value={usage} onChange={(e) => setUsage(e.target.value)}>{usages.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
        )}
        {ecriture && <button type="button" className="btn" onClick={() => setNouveau({ nom: '', usage: usage || '' })}><Plus size={18} aria-hidden />Groupe</button>}
        {ecriture && <button type="button" className="btn principal-btn" onClick={() => setAleatoire({ usage: usage || 'Équipes', critere: 'nbGroupes', valeur: 4, equilibrer: true })}><Shuffle size={18} aria-hidden />Groupes aléatoires</button>}
      </div>
      {erreur && <div className="message erreur">{erreur}</div>}

      {nouveau && (
        <form className="carte" onSubmit={(e) => { e.preventDefault(); executer(async () => { await creer('Groupe', { nom: nouveau.nom.trim(), usage: nouveau.usage.trim() || 'Sans usage', classeId: classe.id, eleveIds: [] }); setUsage(nouveau.usage.trim() || 'Sans usage'); setNouveau(null); }); }}>
          <div className="grille">
            <label className="champ"><span>Nom du groupe</span><input required value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} /></label>
            <label className="champ"><span>Usage (ex. « équipes volley »)</span><input value={nouveau.usage} onChange={(e) => setNouveau({ ...nouveau, usage: e.target.value })} /></label>
          </div>
          <div className="ligne"><button className="btn vert" type="submit">Créer</button><button type="button" className="btn discret" onClick={() => setNouveau(null)}>Annuler</button></div>
        </form>
      )}

      {aleatoire && (
        <form className="carte" onSubmit={genererAleatoire}>
          <h3 style={{ marginTop: 0 }}>Groupes aléatoires ({eleves.length} élèves actifs)</h3>
          <label className="champ"><span>Usage</span><input required value={aleatoire.usage} onChange={(e) => setAleatoire({ ...aleatoire, usage: e.target.value })} /></label>
          <div className="grille">
            <label className="champ"><span>Répartir selon</span>
              <select value={aleatoire.critere} onChange={(e) => setAleatoire({ ...aleatoire, critere: e.target.value })}>
                <option value="nbGroupes">Nombre de groupes</option><option value="taille">Taille de groupe</option>
              </select>
            </label>
            <label className="champ"><span>{aleatoire.critere === 'nbGroupes' ? 'Nombre de groupes' : 'Élèves par groupe'}</span>
              <input type="number" min="1" max={eleves.length || 1} required value={aleatoire.valeur} onChange={(e) => setAleatoire({ ...aleatoire, valeur: e.target.value })} />
            </label>
          </div>
          <label className="case"><input type="checkbox" checked={aleatoire.equilibrer} onChange={(e) => setAleatoire({ ...aleatoire, equilibrer: e.target.checked })} />Équilibrer filles et garçons</label>
          <div className="ligne"><button className="btn vert" type="submit">Générer</button><button type="button" className="btn discret" onClick={() => setAleatoire(null)}>Annuler</button></div>
        </form>
      )}

      {!usages.length && !nouveau && !aleatoire && <div className="vide">Aucun groupe. Créez des groupes à la main ou au hasard.</div>}
      {usage && (
        <>
          {ecriture && <p className="muet petit cache-mobile">Sur ordinateur, faites glisser un élève d’un groupe à l’autre. Un élève appartient à un seul groupe par usage.</p>}
          <div className="ligne" style={{ alignItems: 'stretch' }}>
            {duUsage.map((g) => <div key={g.id} style={{ display: 'contents' }}>{colonne(g.nom, g.eleveIds || [], g)}</div>)}
            {colonne('Sans groupe', sansGroupe.map((e) => e.id), null)}
          </div>
        </>
      )}
      <Toast toast={toast} fermer={fermer} />
    </div>
  );
}
