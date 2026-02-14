/**
 * Abandoned Cart Checker — détecte les paniers abandonnés (I10).
 * Un panier est abandonné si :
 *   - updatedAt < now - thresholdHours
 *   - reminderSentAt IS NULL (pas déjà relancé)
 *   - au moins un item (pas de panier vide)
 *   - aucune commande associée (ni active ni cancelled)
 * S3 : now injecté.
 */

// --- Types --- //

export interface AbandonedCartItem {
  productId: number;
  quantity: number;
}

export interface AbandonedCart {
  id: number;
  userId: string;
  items: AbandonedCartItem[];
}

// --- Interface de dépendances --- //

export interface AbandonedCartDeps {
  findAbandonedCarts: (cutoff: Date, limit: number) => Promise<AbandonedCart[]>;
  markAsReminded: (cartId: number, now: Date) => Promise<void>;
}

// --- Fonction principale --- //

export async function checkAbandonedCarts(
  deps: AbandonedCartDeps,
  now: Date,
  thresholdHours: number = 24,
  batchSize: number = 20
): Promise<AbandonedCart[]> {
  const cutoff = new Date(now.getTime() - thresholdHours * 60 * 60_000);
  const carts = await deps.findAbandonedCarts(cutoff, batchSize);

  for (const cart of carts) {
    await deps.markAsReminded(cart.id, now);
  }

  return carts;
}
