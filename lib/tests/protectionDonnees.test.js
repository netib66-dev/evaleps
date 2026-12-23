import { describe, it, expect, vi } from 'vitest';
import { etatProtection, demanderProtection, PROTEGEES, NON_PROTEGEES, INCONNU } from '../protectionDonnees.js';

const stockage = (deja, accorde) => ({ persisted: vi.fn(async () => deja), persist: vi.fn(async () => accorde) });

describe('protection des données de l’appareil', () => {
  it('demande la protection et dit si le navigateur l’accorde', async () => {
    expect(await demanderProtection(stockage(false, true))).toBe(PROTEGEES);
    expect(await demanderProtection(stockage(false, false))).toBe(NON_PROTEGEES);
  });
  it('ne redemande pas si les données sont déjà protégées', async () => {
    const s = stockage(true, true);
    expect(await demanderProtection(s)).toBe(PROTEGEES);
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('lit l’état sans rien demander', async () => {
    const s = stockage(false, true);
    expect(await etatProtection(s)).toBe(NON_PROTEGEES);
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('ne bloque jamais l’application : navigateur ancien ou en erreur', async () => {
    const enErreur = async () => { throw new Error('refus'); };
    expect(await demanderProtection(null)).toBe(INCONNU);
    expect(await demanderProtection({})).toBe(INCONNU);
    expect(await demanderProtection({ persisted: enErreur })).toBe(INCONNU);
    expect(await demanderProtection({ persisted: async () => false, persist: enErreur })).toBe(NON_PROTEGEES);
  });
});
