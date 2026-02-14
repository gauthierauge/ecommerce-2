/**
 * Payment Handler — séquence de paiement S7.
 * Couvre I5 (expiration vérifiée avant charge), I8 (idempotent),
 * S3 (now injecté). UPDATE conditionnel contre les races.
 */

import { type Result, ok, err, ErrorCode, type BusinessError } from '../types/index.js';

// --- Interface de dépendances --- //

interface OrderForPayment {
  id: number;
  status: string;
  total: number;
  userId: string;
}

interface Reservation {
  id: number;
  expiresAt: Date;
}

export interface PaymentDeps {
  findOrderById: (id: number) => Promise<OrderForPayment | null>;
  findReservationsByOrderId: (orderId: number) => Promise<Reservation[]>;
  gateway: {
    charge: (orderId: number, amount: number) => Promise<Result<void, BusinessError>>;
  };
  conditionalUpdateStatus: (orderId: number, fromStatus: string, toStatus: string) => Promise<number>;
}

// --- Fonction principale --- //

export async function processPayment(
  deps: PaymentDeps,
  orderId: number,
  now: Date
): Promise<Result<{ orderId: number; status: string }, BusinessError>> {
  // 1. Charger la commande
  const order = await deps.findOrderById(orderId);
  if (!order) {
    return err({ code: ErrorCode.NOT_FOUND, message: `Commande ${orderId} non trouvée`, details: { orderId } });
  }

  // 2. Idempotent (I8) — déjà payée
  if (order.status === 'paid') {
    return ok({ orderId: order.id, status: 'paid' });
  }

  // 3. Transition invalide (pas created)
  if (order.status !== 'created') {
    return err({ code: ErrorCode.INVALID_TRANSITION, message: `Impossible de payer une commande en statut ${order.status}`, details: { orderId: order.id, currentStatus: order.status } });
  }

  // 4. Vérifier que les réservations ne sont pas expirées (I5)
  const reservations = await deps.findReservationsByOrderId(orderId);
  const hasExpired = reservations.some((r) => r.expiresAt <= now);
  if (hasExpired) {
    return err({ code: ErrorCode.RESERVATION_EXPIRED, message: 'Réservation de stock expirée', details: { orderId: order.id } });
  }

  // 5. Charger via gateway
  const chargeResult = await deps.gateway.charge(orderId, order.total);
  if (!chargeResult.success) return chargeResult;

  // 6. UPDATE conditionnel — race avec le cron
  const affected = await deps.conditionalUpdateStatus(orderId, 'created', 'paid');
  if (affected === 0) {
    return err({ code: ErrorCode.INVALID_TRANSITION, message: 'Commande modifiée entre-temps (race condition)', details: { orderId: order.id } });
  }

  return ok({ orderId: order.id, status: 'paid' });
}
