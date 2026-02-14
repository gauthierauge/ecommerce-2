import { type Result, ok, err, ErrorCode, type BusinessError } from '../types/index.js';

/**
 * Valide l'état du panier (les items qu'on lui passe).
 * Fonction pure — pas de BDD, pas de tx.
 * Couvre I6 (panier non vide), I9 (quantités ≥ 1).
 */

interface CartItem {
  productId: number;
  quantity: number;
  unitPrice: number;
}

export function validateCart(items: CartItem[]): Result<void, BusinessError> {
  if (items.length === 0) {
    return err({
      code: ErrorCode.CART_EMPTY,
      message: 'Le panier est vide',
    });
  }

  for (const item of items) {
    if (item.quantity < 1) {
      return err({
        code: ErrorCode.INVALID_QUANTITY,
        message: `Quantité invalide pour le produit ${item.productId} : ${item.quantity}`,
        details: { productId: item.productId, quantity: item.quantity },
      });
    }

    if (item.unitPrice <= 0) {
      return err({
        code: ErrorCode.INVALID_PRICE,
        message: `Prix invalide pour le produit ${item.productId} : ${item.unitPrice}`,
        details: { productId: item.productId, unitPrice: item.unitPrice },
      });
    }
  }

  return ok(undefined);
}