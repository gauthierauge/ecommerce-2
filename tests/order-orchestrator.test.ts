/**
 * Tests Order Orchestrator — séquencement création de commande.
 * Couvre : nominal sans/avec promos, panier vide, stock insuffisant,
 * promos incompatibles, now injecté (S3), prix catalogue (I16).
 */

import { describe, it, expect, vi } from 'vitest';
import { createOrder, type OrchestratorDeps } from '../src/services/order-orchestrator.js';
import { ErrorCode } from '../src/types/index.js';

const NOW = new Date('2025-06-01T12:00:00Z');
const EXPIRES_AT = new Date('2025-06-01T12:30:00Z');
const CART_ITEMS = [
  { id: 10, productId: 1, quantity: 2, product: { name: 'T-shirt', price: 2500 } },
  { id: 11, productId: 2, quantity: 1, product: { name: 'Casquette', price: 1500 } },
];
const PRODUCTS = [
  { id: 1, name: 'T-shirt', price: 2600, stock: 10 },
  { id: 2, name: 'Casquette', price: 1500, stock: 5 },
];
const PARAMS = { cartId: 1, now: NOW, reservationTtlMinutes: 30 };

function makeDeps(overrides?: Partial<OrchestratorDeps>): OrchestratorDeps {
  return {
    findCartWithItems: vi.fn().mockResolvedValue({ id: 1, userId: 'user-1', items: CART_ITEMS }),
    findProductsByIds: vi.fn().mockResolvedValue(PRODUCTS),
    findIncompatibilities: vi.fn().mockResolvedValue([]),
    getProductStock: vi.fn().mockResolvedValue(10),
    sumActiveReservations: vi.fn().mockResolvedValue(0),
    createReservation: vi.fn().mockImplementation(async (data) => ({ id: 1, ...data })),
    findPromotionsByCodes: vi.fn().mockResolvedValue([]),
    createOrder: vi.fn().mockResolvedValue({ id: 100, cartId: 1, userId: 'user-1', total: 0, status: 'created', createdAt: NOW }),
    createOrderItem: vi.fn().mockResolvedValue(undefined),
    createOrderPromotion: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('order-orchestrator', () => {
  it('crée une commande sans promo → total avec prix catalogue (I16)', async () => {
    const deps = makeDeps();
    const result = await createOrder(deps, PARAMS);
    expect(result.success).toBe(true);
    // Total avec prix CATALOGUE : 2×2600 + 1×1500 = 6700
    expect(deps.createOrder).toHaveBeenCalledWith(expect.objectContaining({ total: 6700 }));
    expect(deps.createOrderItem).toHaveBeenCalledTimes(2);
    expect(deps.createOrderItem).toHaveBeenCalledWith(expect.objectContaining({ productId: 1, unitPrice: 2600, quantity: 2 }));
    expect(deps.createOrderItem).toHaveBeenCalledWith(expect.objectContaining({ productId: 2, unitPrice: 1500, quantity: 1 }));
  });

  it('réserve le stock pour chaque item avec expiresAt = now + TTL (I1, I18, S3)', async () => {
    const deps = makeDeps();
    const result = await createOrder(deps, PARAMS);
    expect(result.success).toBe(true);
    expect(deps.createReservation).toHaveBeenCalledTimes(2);
    expect(deps.createReservation).toHaveBeenCalledWith(expect.objectContaining({ productId: 1, quantity: 2, expiresAt: EXPIRES_AT }));
    expect(deps.createReservation).toHaveBeenCalledWith(expect.objectContaining({ productId: 2, quantity: 1, expiresAt: EXPIRES_AT }));
  });

  it('crée une commande avec promos → réductions appliquées, OrderPromotion créés', async () => {
    const promos = [{
      id: 10, code: 'PROMO10', type: 'PERCENTAGE' as const, value: 10,
      validFrom: new Date('2025-01-01'), validUntil: new Date('2025-12-31'), isActive: true,
    }];
    const deps = makeDeps({ findPromotionsByCodes: vi.fn().mockResolvedValue(promos) });
    const result = await createOrder(deps, { ...PARAMS, promoCodes: ['PROMO10'] });
    expect(result.success).toBe(true);
    // Subtotal = 6700, 10% = 670, total = 6030
    expect(deps.createOrder).toHaveBeenCalledWith(expect.objectContaining({ total: 6030 }));
    expect(deps.createOrderPromotion).toHaveBeenCalledWith(expect.objectContaining({ promotionId: 10, reductionAmount: 670 }));
  });

  it('panier non trouvé → err NOT_FOUND', async () => {
    const deps = makeDeps({ findCartWithItems: vi.fn().mockResolvedValue(null) });
    const result = await createOrder(deps, { ...PARAMS, cartId: 999 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe(ErrorCode.NOT_FOUND);
    expect(deps.createOrder).not.toHaveBeenCalled();
  });

  it('panier vide → err CART_EMPTY, rien créé', async () => {
    const deps = makeDeps({ findCartWithItems: vi.fn().mockResolvedValue({ id: 1, userId: 'u', items: [] }) });
    const result = await createOrder(deps, PARAMS);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe(ErrorCode.CART_EMPTY);
    expect(deps.createOrder).not.toHaveBeenCalled();
  });

  it('stock insuffisant → err STOCK_INSUFFICIENT', async () => {
    const deps = makeDeps({ getProductStock: vi.fn().mockResolvedValue(1), sumActiveReservations: vi.fn().mockResolvedValue(0) });
    const result = await createOrder(deps, PARAMS);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe(ErrorCode.STOCK_INSUFFICIENT);
  });

  it('promos incompatibles → err PROMOTIONS_INCOMPATIBLE, rien créé', async () => {
    const promos = [
      { id: 10, code: 'A', type: 'PERCENTAGE' as const, value: 10, validFrom: new Date('2025-01-01'), validUntil: new Date('2025-12-31'), isActive: true },
      { id: 20, code: 'B', type: 'FIXED' as const, value: 500, validFrom: new Date('2025-01-01'), validUntil: new Date('2025-12-31'), isActive: true },
    ];
    const deps = makeDeps({
      findPromotionsByCodes: vi.fn().mockResolvedValue(promos),
      findIncompatibilities: vi.fn().mockResolvedValue([{ promoAId: 10, promoBId: 20 }]),
    });
    const result = await createOrder(deps, { ...PARAMS, promoCodes: ['A', 'B'] });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe(ErrorCode.PROMOTIONS_INCOMPATIBLE);
    expect(deps.createOrder).not.toHaveBeenCalled();
  });

  it('produit manquant au catalogue → err NOT_FOUND (I16)', async () => {
    const deps = makeDeps({ findProductsByIds: vi.fn().mockResolvedValue([PRODUCTS[0]]) });
    const result = await createOrder(deps, PARAMS);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe(ErrorCode.NOT_FOUND);
  });
});
