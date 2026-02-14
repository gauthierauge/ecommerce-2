import { describe, it, expect } from 'vitest';
import { validateCart } from '../src/services/cart-validator.js';
import { ErrorCode } from '../src/types/index.js';

describe('cart-validator', () => {
  // --- Cas nominal --- //

  it('accepte un panier valide avec un article', () => {
    const result = validateCart([
      { productId: 1, quantity: 2, unitPrice: 2500 },
    ]);
    expect(result.success).toBe(true);
  });

  it('accepte un panier valide avec plusieurs articles', () => {
    const result = validateCart([
      { productId: 1, quantity: 1, unitPrice: 1000 },
      { productId: 2, quantity: 3, unitPrice: 500 },
    ]);
    expect(result.success).toBe(true);
  });

  // --- I6 : panier non vide --- //

  it('rejette un panier vide (I6)', () => {
    const result = validateCart([]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.CART_EMPTY);
    }
  });

  // --- I9 : quantités ≥ 1 --- //

  it('rejette une quantité de 0 (I9)', () => {
    const result = validateCart([
      { productId: 1, quantity: 0, unitPrice: 2500 },
    ]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.INVALID_QUANTITY);
    }
  });

  it('rejette une quantité négative (I9)', () => {
    const result = validateCart([
      { productId: 1, quantity: -1, unitPrice: 2500 },
    ]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.INVALID_QUANTITY);
    }
  });

  it('signale le premier article invalide dans les details', () => {
    const result = validateCart([
      { productId: 1, quantity: 2, unitPrice: 2500 },
      { productId: 2, quantity: 0, unitPrice: 1000 },
    ]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.INVALID_QUANTITY);
      expect(result.error.details?.productId).toBe(2);
    }
  });

  // --- Prix unitaire > 0 --- //

  it('rejette un prix unitaire de 0', () => {
    const result = validateCart([
      { productId: 1, quantity: 1, unitPrice: 0 },
    ]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.INVALID_PRICE);
    }
  });

  it('rejette un prix unitaire négatif', () => {
    const result = validateCart([
      { productId: 1, quantity: 1, unitPrice: -500 },
    ]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe(ErrorCode.INVALID_PRICE);
    }
  });

  // --- Fonction pure --- //

  it('retourne le même résultat pour les mêmes inputs', () => {
    const items = [{ productId: 1, quantity: 2, unitPrice: 2500 }];
    const r1 = validateCart(items);
    const r2 = validateCart(items);
    expect(r1).toEqual(r2);
  });
});