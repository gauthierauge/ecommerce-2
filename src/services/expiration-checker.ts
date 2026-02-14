/**
 * Expiration Checker — service appelé par le cron.
 * F3 : transition cancelled D'ABORD, libération stock ENSUITE.
 * Si la transition échoue (commande payée entre-temps), on ne
 * touche pas au stock. Batch par défaut : 10.
 * S3 : now injecté.
 */

// --- Interface de dépendances --- //

export interface ExpirationDeps {
  findExpiredOrderIds: (now: Date, limit: number) => Promise<number[]>;
  conditionalUpdateStatus: (orderId: number, fromStatus: string, toStatus: string) => Promise<number>;
  deleteReservationsByOrderId: (orderId: number) => Promise<void>;
}

// --- Fonction principale --- //

export async function checkExpiredOrders(
  deps: ExpirationDeps,
  now: Date,
  batchSize: number = 10
): Promise<number> {
  const expiredIds = await deps.findExpiredOrderIds(now, batchSize);

  let cancelled = 0;

  for (const orderId of expiredIds) {
    // F3 : transition D'ABORD
    const affected = await deps.conditionalUpdateStatus(orderId, 'created', 'cancelled');

    // F3 : libération ENSUITE (seulement si la transition a réussi)
    if (affected === 1) {
      await deps.deleteReservationsByOrderId(orderId);
      cancelled++;
    }
    // Si affected === 0 → commande payée entre-temps, on ne touche à rien
  }

  return cancelled;
}
