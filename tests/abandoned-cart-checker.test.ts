/**
 * Tests — abandoned-cart-checker.
 * Couvre I10 (relance uniquement vrais abandonnés), S3 (now injecté).
 */

import { describe, it, expect, vi } from 'vitest';
import {
  checkAbandonedCarts,
  type AbandonedCartDeps,
  type AbandonedCart,
} from '../src/services/abandoned-cart-checker.js';

const NOW = new Date('2025-01-15T12:00:00Z');

function makeDeps(carts: AbandonedCart[] = []): AbandonedCartDeps {
  return {
    findAbandonedCarts: vi.fn().mockResolvedValue(carts),
    markAsReminded: vi.fn().mockResolvedValue(undefined),
  };
}

describe('abandoned-cart-checker', () => {
  it('retourne les paniers abandonnés et les marque (I10)', async () => {
    const carts: AbandonedCart[] = [
      { id: 1, userId: 'user-1', items: [{ productId: 10, quantity: 2 }] },
      { id: 2, userId: 'user-2', items: [{ productId: 20, quantity: 1 }] },
    ];
    const deps = makeDeps(carts);
    const result = await checkAbandonedCarts(deps, NOW);
    expect(result).toEqual(carts);
    expect(deps.markAsReminded).toHaveBeenCalledTimes(2);
    expect(deps.markAsReminded).toHaveBeenCalledWith(1, NOW);
    expect(deps.markAsReminded).toHaveBeenCalledWith(2, NOW);
  });

  it('calcule le cutoff à now - thresholdHours', async () => {
    const deps = makeDeps();
    await checkAbandonedCarts(deps, NOW, 48);
    const expectedCutoff = new Date(NOW.getTime() - 48 * 60 * 60_000);
    expect(deps.findAbandonedCarts).toHaveBeenCalledWith(expectedCutoff, 20);
  });

  it('passe le batchSize à findAbandonedCarts', async () => {
    const deps = makeDeps();
    await checkAbandonedCarts(deps, NOW, 24, 50);
    expect(deps.findAbandonedCarts).toHaveBeenCalledWith(expect.any(Date), 50);
  });

  it('retourne un tableau vide si aucun panier abandonné', async () => {
    const deps = makeDeps([]);
    const result = await checkAbandonedCarts(deps, NOW);
    expect(result).toEqual([]);
    expect(deps.markAsReminded).not.toHaveBeenCalled();
  });

  it('utilise les valeurs par défaut (24h, batch 20)', async () => {
    const deps = makeDeps();
    await checkAbandonedCarts(deps, NOW);
    const expectedCutoff = new Date(NOW.getTime() - 24 * 60 * 60_000);
    expect(deps.findAbandonedCarts).toHaveBeenCalledWith(expectedCutoff, 20);
  });

  it('injecte now (S3), pas de new Date() en dur', async () => {
    const customNow = new Date('2025-06-01T00:00:00Z');
    const cart: AbandonedCart = { id: 5, userId: 'u5', items: [{ productId: 50, quantity: 1 }] };
    const deps = makeDeps([cart]);
    await checkAbandonedCarts(deps, customNow);
    expect(deps.markAsReminded).toHaveBeenCalledWith(5, customNow);
    const cutoff = new Date(customNow.getTime() - 24 * 60 * 60_000);
    expect(deps.findAbandonedCarts).toHaveBeenCalledWith(cutoff, 20);
  });

  it('idempotent : 2e appel ne retourne rien si dep filtre les déjà marqués', async () => {
    const cart: AbandonedCart = { id: 3, userId: 'u3', items: [{ productId: 30, quantity: 1 }] };
    const findFn = vi.fn()
      .mockResolvedValueOnce([cart])
      .mockResolvedValueOnce([]);
    const deps: AbandonedCartDeps = {
      findAbandonedCarts: findFn,
      markAsReminded: vi.fn().mockResolvedValue(undefined),
    };
    const r1 = await checkAbandonedCarts(deps, NOW);
    expect(r1).toHaveLength(1);
    const r2 = await checkAbandonedCarts(deps, NOW);
    expect(r2).toHaveLength(0);
  });
});
