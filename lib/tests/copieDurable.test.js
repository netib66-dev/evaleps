import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLE_NUMERO, CopieIllisible, creerCopie, lireCopie } from '../copieDurable.js';

const creerStockage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), vider: () => m.clear() };
};
const creerDisque = () => {
  const f = new Map();
  const d = { f, panne: null, lire: async (n) => { if (d.panne === 'lecture') throw new Error('verrouillé'); return f.get(n) ?? null; },
    ecrire: vi.fn(async (n, t) => { if (d.panne === 'ecriture') { f.set(n, t.slice(0, 20)); throw new Error('plein'); } f.set(n, t); }), supprimer: async (n) => { f.delete(n); } };
  return d;
};
let disque; let stockage; let file;
const nouvelle = () => creerCopie({ fichiers: disque, stockage, operations: async () => [...file], reinjecter: async (l) => { for (const o of l) if (!file.some((x) => x.idClient === o.idClient)) file.push(o); }, delai: 5, reprise: 20 });
const seule = () => { const l = [...disque.f.values()]; expect(l).toHaveLength(1); return lireCopie(l[0]); };
beforeEach(() => { disque = creerDisque(); stockage = creerStockage(); file = []; });

describe('copie de sécurité (application iOS)', () => {
  it('n’écrit rien au premier lancement, puis retrouve tout si iOS a vidé le stockage, saisies en attente comprises', async () => {
    const a = nouvelle();
    expect(await a.ouvrir()).toBe(false);
    await a.maintenant();
    expect(disque.f.size).toBe(0);
    stockage.setItem('evaleps:donnees:v1', '{"n":1}'); stockage.setItem('autre', 'x'); file.push({ idClient: 'op1' });
    await a.maintenant();
    expect(seule().valeurs).toEqual({ 'evaleps:donnees:v1': '{"n":1}' });
    stockage.vider(); file.length = 0;
    const b = nouvelle(); const vus = []; b.abonner((e) => vus.push(e.retrouvees));
    expect(await b.ouvrir()).toBe(true);
    expect(stockage.getItem('evaleps:donnees:v1')).toBe('{"n":1}');
    expect(file).toEqual([{ idClient: 'op1' }]);
    expect(vus.at(-1)).toBe(true);
    expect(await nouvelle().ouvrir()).toBe(false); // une seule fois
  });

  it('garde le stockage web quand il est à jour, mais relit la copie si iOS a perdu les dernières écritures', async () => {
    const a = nouvelle(); await a.ouvrir();
    stockage.setItem('evaleps:x', '1'); await a.maintenant();
    stockage.setItem('evaleps:x', '2'); // changé juste avant la fermeture, pas encore copié
    expect(await nouvelle().ouvrir()).toBe(false);
    expect(stockage.getItem('evaleps:x')).toBe('2');
    const b = nouvelle(); await b.ouvrir(); await b.maintenant();
    stockage.setItem('evaleps:x', '1'); stockage.setItem('evaleps:perime', '1'); stockage.setItem(CLE_NUMERO, '1'); // retour en arrière
    expect(await nouvelle().ouvrir()).toBe(true);
    expect(stockage.getItem('evaleps:x')).toBe('2');
    expect(stockage.getItem('evaleps:perime')).toBe(null);
  });

  it('ne laisse aucun élève effacé dans un ancien fichier', async () => {
    const a = nouvelle(); await a.ouvrir();
    stockage.setItem('evaleps:donnees:v1', 'Zoé'); await a.maintenant();
    stockage.setItem('evaleps:donnees:v1', 'personne'); await a.maintenant();
    expect(JSON.stringify([...disque.f.values()])).not.toContain('Zoé');
    stockage.removeItem('evaleps:donnees:v1'); await a.maintenant();
    expect(seule().valeurs).toEqual({});
  });

  it('écriture coupée : l’ancienne copie reste bonne, l’erreur est signalée, puis tout repart seul', async () => {
    const a = nouvelle(); await a.ouvrir(); let etat; a.abonner((e) => { etat = e; });
    stockage.setItem('evaleps:x', '1'); await a.maintenant();
    disque.panne = 'ecriture'; stockage.setItem('evaleps:x', '2'); await a.maintenant();
    expect(etat.erreur).toBe(true);
    const sauve = new Map(disque.f);
    disque.panne = null;
    await vi.waitFor(() => expect(etat.erreur).toBe(false));
    expect(seule().valeurs).toEqual({ 'evaleps:x': '2' });
    // Application tuée pendant la coupure et stockage vidé : la version précédente est retrouvée.
    disque.f = sauve; disque.lire = async (n) => sauve.get(n) ?? null; stockage.vider();
    expect(await nouvelle().ouvrir()).toBe(true);
    expect(stockage.getItem('evaleps:x')).toBe('1');
  });

  it('copie illisible et stockage vide : demande avant d’écrire quoi que ce soit', async () => {
    const a = nouvelle(); await a.ouvrir(); stockage.setItem('evaleps:x', '1'); await a.maintenant();
    stockage.vider(); disque.panne = 'lecture'; const avant = [...disque.f.values()];
    const b = nouvelle();
    await expect(b.ouvrir()).rejects.toThrow(CopieIllisible);
    b.signaler(); await b.maintenant();
    expect([...disque.f.values()]).toEqual(avant);
    disque.panne = null;
    expect(await b.ouvrir()).toBe(true); // « Réessayer »
    stockage.vider(); disque.panne = 'lecture';
    const c = nouvelle(); expect(await c.ouvrir({ sansCopie: true })).toBe(false); // « Repartir sans ces données »
    stockage.setItem('evaleps:x', 'neuf'); await c.maintenant(); disque.panne = null;
    expect(seule().valeurs).toEqual({ 'evaleps:x': 'neuf' });
  });

  it('regroupe les changements rapprochés et ne réécrit pas une copie identique', async () => {
    const a = nouvelle(); await a.ouvrir();
    for (let i = 0; i < 20; i++) { stockage.setItem('evaleps:x', String(i)); a.signaler(); }
    await vi.waitFor(() => expect(disque.ecrire).toHaveBeenCalledTimes(1));
    a.signaler(); await a.maintenant();
    expect(disque.ecrire).toHaveBeenCalledTimes(1);
    expect(seule().valeurs).toEqual({ 'evaleps:x': '19' });
  });
});
