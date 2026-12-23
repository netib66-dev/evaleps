import { describe, it, expect, vi, afterEach } from 'vitest';
import * as sd from '../synchroDirect.js';

afterEach(() => { vi.unstubAllGlobals(); sd.oublierConfig(); });
const repondre = (corps, status = 200) => Promise.resolve(new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } }));

describe('configuration', () => {
  it('normalise et valide l’adresse et la clé', () => {
    expect(sd.normaliserUrl(' https://abcd.supabase.co/rest/v1/ ')).toBe('https://abcd.supabase.co');
    expect(() => sd.normaliserUrl('http://abcd.supabase.co')).toThrow();
    expect(() => sd.enregistrerConfig({ url: 'https://abcd.supabase.co', cle: 'court' })).toThrow();
    sd.enregistrerConfig({ url: 'https://abcd.supabase.co', cle: 'x'.repeat(40) });
    expect(sd.lireConfig().url).toBe('https://abcd.supabase.co');
  });
});

describe('clé secrète refusée', () => {
  // Jetons fabriqués ici, sans valeur : seul le rôle est lu.
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const jeton = (role) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: 'supabase', ref: 'abcd', role })}.signature-fictive`;
  const url = 'https://abcd.supabase.co';
  it('reconnaît les clés secrètes et laisse passer les clés publiques', () => {
    for (const c of [jeton('service_role'), ` ${jeton('service_role')} `, `sb_secret_${'x'.repeat(30)}`, 'postgresql://postgres:mdp@db.abcd.supabase.co:5432/postgres']) expect(sd.estCleSecrete(c)).toBe(true);
    for (const c of [jeton('anon'), `sb_publishable_${'x'.repeat(30)}`, 'k'.repeat(40), 'a.b.c', '', null]) expect(sd.estCleSecrete(c)).toBe(false);
  });
  it('ne l’enregistre pas et ne l’envoie pas au serveur', async () => {
    const f = vi.fn(() => repondre('evaleps-ok-1'));
    vi.stubGlobal('fetch', f);
    expect(() => sd.enregistrerConfig({ url, cle: jeton('service_role') })).toThrow(/secrète/);
    await expect(sd.tester({ url, cle: jeton('service_role') })).rejects.toThrow(sd.CleSecreteRefusee);
    expect(f).not.toHaveBeenCalled();
    expect(sd.lireConfig()).toBeNull();
    sd.enregistrerConfig({ url, cle: jeton('anon') });
    expect(sd.lireConfig().cle).toBe(jeton('anon'));
    expect(sd.retirerCleSecrete()).toBe(false);
    expect(sd.lireConfig()).not.toBeNull();
  });
  it('ignore puis efface une clé secrète enregistrée avant ce contrôle, réglages et séances', async () => {
    const memoire = new Map([
      ['evaleps:supabase:v1', JSON.stringify({ url, cle: jeton('service_role') })],
      ['evaleps:seancesDirectes:v1', JSON.stringify({ ev1: { id: 's1', cle: jeton('service_role') }, ev2: { id: 's2', cle: jeton('anon') } })],
    ]);
    vi.stubGlobal('localStorage', { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, v), removeItem: (k) => memoire.delete(k) });
    vi.resetModules();
    const m = await import('../synchroDirect.js');
    expect(m.lireConfig()).toBeNull();
    expect(m.seanceDirecte('ev1')).toBeNull();
    expect(m.retirerCleSecrete()).toBe(true);
    expect(memoire.has('evaleps:supabase:v1')).toBe(false);
    expect(Object.keys(JSON.parse(memoire.get('evaleps:seancesDirectes:v1')))).toEqual(['ev2']);
    expect(m.retirerCleSecrete()).toBe(false);
  });
});

describe('appels au serveur', () => {
  const config = { url: 'https://abcd.supabase.co', cle: 'k'.repeat(40) };
  it('envoie la clé dans les en-têtes et lit la réponse', async () => {
    const f = vi.fn(() => repondre('evaleps-ok-1'));
    vi.stubGlobal('fetch', f);
    expect(await sd.tester(config)).toBe(true);
    const [url, options] = f.mock.calls[0];
    expect(url).toBe('https://abcd.supabase.co/rest/v1/rpc/evaleps_ping');
    expect(options.headers.apikey).toBe(config.cle);
  });
  it('explique un script non installé et une clé refusée', async () => {
    vi.stubGlobal('fetch', () => repondre({ message: 'Could not find the function public.evaleps_ping' }, 404));
    await expect(sd.tester(config)).rejects.toThrow(/script/);
    vi.stubGlobal('fetch', () => repondre({ message: 'Invalid API key' }, 401));
    await expect(sd.tester(config)).rejects.toThrow(/Clé/);
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(sd.tester(config)).rejects.toThrow(/connexion/);
  });
});

describe('tablette', () => {
  const s = (e, t) => ({ eleveId: e, critereId: 'k1', essai: 1, valeur: 1, saisieLe: t, observateurEleveId: 'o' });
  it('n’envoie que les saisies nouvelles ou modifiées et les confirme', async () => {
    const saisies = [s('a', '2026-01-01T10:00:00.000Z'), s('b', '2026-01-01T10:01:00.000Z')];
    const envoyees = { 'a|k1|1': '2026-01-01T10:00:00.000Z' };
    expect(sd.saisiesAEnvoyer(saisies, envoyees).map((x) => x.eleveId)).toEqual(['b']);
    const f = vi.fn(() => repondre({ recues: 1, fermee: false, exclue: false }));
    vi.stubGlobal('fetch', f);
    const r = await sd.envoyerDepuisTablette({ url: 'https://a.supabase.co', cle: 'k'.repeat(40), seance: 'S' }, { tablette: { id: 't1', nom: '' }, observateurId: 'o', saisies, envoyees });
    expect(JSON.parse(f.mock.calls[0][1].body).p_saisies).toHaveLength(1);
    expect(r.restant).toBe(0);
  });
  it('garde les saisies en attente si la séance est fermée', async () => {
    vi.stubGlobal('fetch', () => repondre({ fermee: true }));
    const r = await sd.envoyerDepuisTablette({ url: 'https://a.supabase.co', cle: 'k'.repeat(40), seance: 'S' }, { tablette: { id: 't1' }, saisies: [s('a', '2026-01-01T10:00:00.000Z')] });
    expect(r.fermee).toBe(true);
    expect(r.restant).toBe(1);
  });
});

describe('enseignant', () => {
  it('convertit la lecture du serveur en fichiers par tablette et repère les doublons', () => {
    const lecture = {
      tablettes: [{ id: 't1', nom: 'Tablette 1', observateur: 'o1' }, { id: 't2', nom: '', observateur: 'o1' }, { id: 't3', observateur: 'o2' }],
      saisies: [{ tablette: 't1', e: 'a', k: 'k1', n: 1, v: true, t: '2026-01-01T10:00:00+00:00', o: 'o1' }],
    };
    const f = sd.versFichiers('ev1', lecture);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ evaluationId: 'ev1', tablette: { id: 't1', nom: 'Tablette 1' } });
    expect(f[0].saisies[0]).toMatchObject({ eleveId: 'a', valeur: true, tabletteId: 't1', saisieLe: '2026-01-01T10:00:00.000Z' });
    expect(sd.observateursEnDouble(lecture.tablettes)).toEqual([{ observateur: 'o1', tablettes: ['t1', 't2'] }]);
  });
});
