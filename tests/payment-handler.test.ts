/**
 * Tests Payment Handler — séquence de paiement S7.
 * Couvre : paiement ok, réservation expirée (I5), gateway refuse,
 * already paid (I8 idempotent), cancelled (INVALID_TRANSITION),
 * not found, now injecté (S3).
 */

import { describe, it, expect, vi } from 'vitest';
import {
  processPayment,
  type PaymentDeps,
} from '../src/services/payment-handler.js';
import { ErrorCode, ok, err } from '../src/types/index.js';

// --- Helpers --- //

const NOW = new Date('2025-06-01T12:00:00Z');
const FUTURE = new Date('2025-06-01T12:30:00Z');
const PAST = new Date('2025-06-01T11:00:00Z');

function makeDeps(overrides?: Partial<PaymentDeps>): PaymentDeps {
  return {
    findOrderById: vi.fn().mockResolvedValue({
      id: 1, status: 'created', total: 6700, userId: 'user-1',
    }),
    findReservationsByOrderId: vi.fn().mockResolvedValue([
      { id: 10, expiresAt: FUTURE },
      { id: 11, expiresAt: FUTURE },
    ]),
    gateway: {
      charge: vi.fn().mockResolvedValue(ok(undefined)),
    },
    conditionalUpdateStatus: vi.fn().mockResolvedValue(1),
    ...overrides,
  };
}

describe('payment-handler', () => {
  // --- Paiement ok --- //

  it('paiement ok → statut passe à paid', async () => {
    const deps = makeDeps();
    const result = await processPayment(deps, 1, NOW);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.status).toBe('paid');
      expect(result.value.orderId).toBe(1);
    }
    expect(deps.gateway.charge).toHaveBeenCalledWith(1, 6700);
    expect(deps.conditionalUpdateStatus).toHaveBeenCalledWith(1, 'created', 'paid');
  });

  // --- Réservation expirée (I5) --- //

  it('réservation expirée → err RESERVATION_EXPIRED, gateway jamais appelé (I5)', async () => {
    const deps = makeDeps({
      findReservationsByOrderId: vi.fn().mockResolvedValue([
        { id: 10, expiresAt: PAST },
      ]),
    });
    const result = await processPayment(deps, 1, NOW);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.RESERVATION_EXPIRED);
    }
    expect(deps.gateway.charge).not.toHaveBeenCalled();
  });

  // --- Gateway refuse --- //

  it('gateway refuse → err PAYMENT_FAILED, statut reste created', async () => {
    const deps = makeDeps({
      gateway: {
        charge: vi.fn().mockResolvedValue(
          err({ code: ErrorCode.PAYMENT_FAILED, message: 'Carte refusée' })
        ),
      },
    });
    const result = await processPayment(deps, 1, NOW);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.PAYMENT_FAILED);
    }
    expect(deps.conditionalUpdateStatus).not.toHaveBeenCalled();
  });

  // --- Already paid (I8 idempotent) --- //

  it('commande déjà payée → succès idempotent, pas de double charge (I8)', async () => {
    const deps = makeDeps({
      findOrderById: vi.fn().mockResolvedValue({
        id: 1, status: 'paid', total: 6700, userId: 'user-1',
      }),
    });
    const result = await processPayment(deps, 1, NOW);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.status).toBe('paid');
    }
    expect(deps.gateway.charge).not.toHaveBeenCalled();
    expect(deps.conditionalUpdateStatus).not.toHaveBeenCalled();
  });

  // --- Commande cancelled --- //

  it('commande cancelled → err INVALID_TRANSITION', async () => {
    const deps = makeDeps({
      findOrderById: vi.fn().mockResolvedValue({
        id: 1, status: 'cancelled', total: 6700, userId: 'user-1',
      }),
    });
    const result = await processPayment(deps, 1, NOW);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.INVALID_TRANSITION);
    }
    expect(deps.gateway.charge).not.toHaveBeenCalled();
  });

  // --- Commande inexistante --- //

  it('commande inexistante → err NOT_FOUND', async () => {
    const deps = makeDeps({
      findOrderById: vi.fn().mockResolvedValue(null),
    });
    const result = await processPayment(deps, 999, NOW);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.NOT_FOUND);
    }
  });

  // --- Race condition : UPDATE conditionnel --- //

  it('race condition (commande annulée entre check et update) → err INVALID_TRANSITION', async () => {
    const deps = makeDeps({
      conditionalUpdateStatus: vi.fn().mockResolvedValue(0),
    });
    const result = await processPayment(deps, 1, NOW);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.INVALID_TRANSITION);
    }
  });
});
