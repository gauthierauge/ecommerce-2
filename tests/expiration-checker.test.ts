/**
 * Tests Expiration Checker — service cron pour réservations expirées.
 * Couvre F3 (transition d'abord, libération ensuite),
 * batch, now injecté (S3).
 */

import { describe, it, expect, vi } from 'vitest';
import {
  checkExpiredOrders,
  type ExpirationDeps,
} from '../src/services/expiration-checker.js';

// --- Helpers --- //

const NOW = new Date('2025-06-01T12:00:00Z');

function makeDeps(overrides?: Partial<ExpirationDeps>): ExpirationDeps {
  return {
    findExpiredOrderIds: vi.fn().mockResolvedValue([]),
    conditionalUpdateStatus: vi.fn().mockResolvedValue(1),
    deleteReservationsByOrderId: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('expiration-checker', () => {
  // --- Commande expirée --- //

  it('commande expirée → cancelled + réservations supprimées (F3 : transition PUIS libération)', async () => {
    const deps = makeDeps({
      findExpiredOrderIds: vi.fn().mockResolvedValue([42]),
    });
    const count = await checkExpiredOrders(deps, NOW);

    expect(count).toBe(1);
    // F3 : transition d'abord
    expect(deps.conditionalUpdateStatus).toHaveBeenCalledWith(42, 'created', 'cancelled');
    // F3 : libération ensuite
    expect(deps.deleteReservationsByOrderId).toHaveBeenCalledWith(42);

    // Vérifier l'ORDRE des appels (F3 critique)
    const updateCall = (deps.conditionalUpdateStatus as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    const deleteCall = (deps.deleteReservationsByOrderId as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0];
    expect(updateCall).toBeLessThan(deleteCall);
  });

  // --- Commande payée entre-temps (F3) --- //

  it('commande payée entre-temps → pas touchée, stock intact (F3)', async () => {
    const deps = makeDeps({
      findExpiredOrderIds: vi.fn().mockResolvedValue([42]),
      conditionalUpdateStatus: vi.fn().mockResolvedValue(0), // pas affecté = déjà payée
    });
    const count = await checkExpiredOrders(deps, NOW);

    expect(count).toBe(0);
    expect(deps.deleteReservationsByOrderId).not.toHaveBeenCalled();
  });

  // --- Aucune commande expirée --- //

  it('aucune commande expirée → rien ne se passe, retourne 0', async () => {
    const deps = makeDeps();
    const count = await checkExpiredOrders(deps, NOW);

    expect(count).toBe(0);
    expect(deps.conditionalUpdateStatus).not.toHaveBeenCalled();
    expect(deps.deleteReservationsByOrderId).not.toHaveBeenCalled();
  });

  // --- Plusieurs commandes expirées --- //

  it('plusieurs commandes expirées → toutes traitées', async () => {
    const deps = makeDeps({
      findExpiredOrderIds: vi.fn().mockResolvedValue([10, 20, 30]),
    });
    const count = await checkExpiredOrders(deps, NOW);

    expect(count).toBe(3);
    expect(deps.conditionalUpdateStatus).toHaveBeenCalledTimes(3);
    expect(deps.deleteReservationsByOrderId).toHaveBeenCalledTimes(3);
  });

  // --- Mix : certaines payées, certaines annulées --- //

  it('mix de commandes : payée + expirée → seule l\'expirée est annulée', async () => {
    const deps = makeDeps({
      findExpiredOrderIds: vi.fn().mockResolvedValue([10, 20]),
      conditionalUpdateStatus: vi.fn()
        .mockResolvedValueOnce(0) // 10 → déjà payée
        .mockResolvedValueOnce(1), // 20 → annulée
    });
    const count = await checkExpiredOrders(deps, NOW);

    expect(count).toBe(1);
    expect(deps.deleteReservationsByOrderId).toHaveBeenCalledTimes(1);
    expect(deps.deleteReservationsByOrderId).toHaveBeenCalledWith(20);
  });

  // --- now injecté (S3) --- //

  it('passe now à findExpiredOrderIds (S3)', async () => {
    const deps = makeDeps();
    await checkExpiredOrders(deps, NOW);

    expect(deps.findExpiredOrderIds).toHaveBeenCalledWith(NOW, 10);
  });

  // --- Batch size --- //

  it('utilise le batchSize passé en paramètre', async () => {
    const deps = makeDeps();
    await checkExpiredOrders(deps, NOW, 25);

    expect(deps.findExpiredOrderIds).toHaveBeenCalledWith(NOW, 25);
  });
});
