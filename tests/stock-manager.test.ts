import { describe, it, expect } from 'vitest';
import {
  reserve,
  release,
  releaseByOrderId,
  getAvailableStock,
  type StockDeps,
} from '../src/services/stock-manager.js';

// --- Helpers --- //

function makeDeps(overrides?: Partial<StockDeps>): StockDeps {
  const reservations: Array<{
    id: number; orderId: number; productId: number;
    quantity: number; expiresAt: Date;
  }> = [];
  let nextId = 1;
  return {
    getProductStock: async () => 10,
    sumActiveReservations: async (productId: number, now: Date) =>
      reservations
        .filter((r) => r.productId === productId && r.expiresAt > now)
        .reduce((sum, r) => sum + r.quantity, 0),
    createReservation: async (data) => {
      const r = { id: nextId++, ...data };
      reservations.push(r);
      return r;
    },
    deleteReservation: async (id: number) => {
      const idx = reservations.findIndex((r) => r.id === id);
      if (idx !== -1) reservations.splice(idx, 1);
    },
    deleteReservationsByOrderId: async (orderId: number) => {
      for (let i = reservations.length - 1; i >= 0; i--) {
        if (reservations[i].orderId === orderId) reservations.splice(i, 1);
      }
    },
    ...overrides,
  };
}

const NOW = new Date('2024-06-15T10:00:00Z');
const EXPIRES = new Date('2024-06-15T10:30:00Z');
const BASE = { productId: 1, orderId: 100, expiresAt: EXPIRES, now: NOW };

describe('stock-manager', () => {
  // --- reserve() --- //

  it('réserve du stock quand disponible → ok (I1)', async () => {
    const result = await reserve(makeDeps(), { ...BASE, quantity: 3 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.quantity).toBe(3);
      expect(result.value.orderId).toBe(100);
    }
  });

  it('refuse si stock insuffisant → err STOCK_INSUFFICIENT (I1)', async () => {
    const deps = makeDeps({
      getProductStock: async () => 5,
      sumActiveReservations: async () => 3,
    });
    const result = await reserve(deps, { ...BASE, quantity: 5 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('STOCK_INSUFFICIENT');
  });

  it('refuse si stock = 0 (I1)', async () => {
    const deps = makeDeps({ getProductStock: async () => 0 });
    const result = await reserve(deps, { ...BASE, quantity: 1 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('STOCK_INSUFFICIENT');
  });

  it('inclut les details dans l\'erreur (productId, requested, available)', async () => {
    const deps = makeDeps({
      getProductStock: async () => 5,
      sumActiveReservations: async () => 4,
    });
    const result = await reserve(deps, { ...BASE, productId: 42, quantity: 3 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.details).toEqual({
        productId: 42, requested: 3, available: 1,
      });
    }
  });

  // --- release() --- //

  it('libère une réservation (I4)', async () => {
    const deps = makeDeps();
    const reserved = await reserve(deps, { ...BASE, quantity: 3 });
    expect(reserved.success).toBe(true);
    if (reserved.success) await release(deps, reserved.value.id);
    expect(await getAvailableStock(deps, 1, NOW)).toBe(10);
  });

  // --- releaseByOrderId() --- //

  it('libère toutes les réservations d\'une commande (I4)', async () => {
    const deps = makeDeps();
    await reserve(deps, { ...BASE, productId: 1, quantity: 2 });
    await reserve(deps, { ...BASE, productId: 2, quantity: 1 });
    await releaseByOrderId(deps, 100);
    expect(await getAvailableStock(deps, 1, NOW)).toBe(10);
    expect(await getAvailableStock(deps, 2, NOW)).toBe(10);
  });

  // --- getAvailableStock() --- //

  it('calcule stock dispo = stock - réservations actives (F7)', async () => {
    const deps = makeDeps();
    await reserve(deps, { ...BASE, quantity: 3 });
    expect(await getAvailableStock(deps, 1, NOW)).toBe(7);
  });

  it('ignore les réservations expirées dans le calcul (F7)', async () => {
    const deps = makeDeps();
    const pastExpiry = new Date('2024-06-15T09:00:00Z');
    await reserve(deps, { ...BASE, quantity: 3, expiresAt: pastExpiry });
    expect(await getAvailableStock(deps, 1, NOW)).toBe(10);
  });

  it('porte un orderId sur chaque réservation (I18)', async () => {
    const result = await reserve(makeDeps(), { ...BASE, quantity: 2, orderId: 42 });
    expect(result.success).toBe(true);
    if (result.success) expect(result.value.orderId).toBe(42);
  });
});
