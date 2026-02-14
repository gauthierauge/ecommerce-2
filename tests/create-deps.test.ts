/**
 * Tests DI Factory — create-deps.ts
 * Vérifie conformité + comportement des factories.
 * Convention : aucun service n'importe PrismaClient.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  createStockDeps, createProductDeps, createCartDeps,
  createCompatibilityDeps, createAllDeps,
} from '../src/deps/create-deps.js';

function mockTx() {
  return {
    product: {
      create: vi.fn().mockResolvedValue({ id: 1, name: 'T', price: 100, stock: 10 }),
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    cart: {
      create: vi.fn().mockResolvedValue({ id: 1, userId: 'u1' }),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    cartItem: { upsert: vi.fn().mockResolvedValue({ id: 1, cartId: 1, productId: 1, quantity: 2 }) },
    reservation: {
      create: vi.fn().mockResolvedValue({ id: 1, productId: 1, quantity: 2, orderId: 1, expiresAt: new Date() }),
      delete: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      aggregate: vi.fn().mockResolvedValue({ _sum: { quantity: 3 } }),
    },
    promotionIncompatibility: { findMany: vi.fn().mockResolvedValue([]) },
  };
}

describe('create-deps (DI Factory)', () => {
  describe('createStockDeps', () => {
    it('getProductStock retourne le stock du produit', async () => {
      const tx = mockTx();
      tx.product.findUnique.mockResolvedValue({ id: 1, stock: 42 });
      const deps = createStockDeps(tx as never);
      expect(await deps.getProductStock(1)).toBe(42);
      expect(tx.product.findUnique).toHaveBeenCalledWith({ where: { id: 1 } });
    });

    it('sumActiveReservations agrège les réservations actives', async () => {
      const tx = mockTx();
      const now = new Date('2025-01-01');
      const deps = createStockDeps(tx as never);
      expect(await deps.sumActiveReservations(1, now)).toBe(3);
      expect(tx.reservation.aggregate).toHaveBeenCalledWith({
        where: { productId: 1, expiresAt: { gt: now } },
        _sum: { quantity: true },
      });
    });

    it('sumActiveReservations retourne 0 si _sum.quantity est null', async () => {
      const tx = mockTx();
      tx.reservation.aggregate.mockResolvedValue({ _sum: { quantity: null } });
      expect(await createStockDeps(tx as never).sumActiveReservations(1, new Date())).toBe(0);
    });

    it('createReservation / deleteReservation / deleteByOrderId', async () => {
      const tx = mockTx();
      const deps = createStockDeps(tx as never);
      const data = { productId: 1, quantity: 2, orderId: 10, expiresAt: new Date() };
      await deps.createReservation(data);
      expect(tx.reservation.create).toHaveBeenCalledWith({ data });
      await deps.deleteReservation(5);
      expect(tx.reservation.delete).toHaveBeenCalledWith({ where: { id: 5 } });
      await deps.deleteReservationsByOrderId(10);
      expect(tx.reservation.deleteMany).toHaveBeenCalledWith({ where: { orderId: 10 } });
    });
  });

  describe('createProductDeps', () => {
    it('createProduct / findById / findByIds appellent les bonnes méthodes Prisma', async () => {
      const tx = mockTx();
      const deps = createProductDeps(tx as never);
      await deps.createProduct({ name: 'T', price: 100, stock: 5 });
      expect(tx.product.create).toHaveBeenCalledWith({ data: { name: 'T', price: 100, stock: 5 } });
      await deps.findProductById(3);
      expect(tx.product.findUnique).toHaveBeenCalledWith({ where: { id: 3 } });
      await deps.findProductsByIds([1, 2, 3]);
      expect(tx.product.findMany).toHaveBeenCalledWith({ where: { id: { in: [1, 2, 3] } } });
    });
  });

  describe('createCartDeps', () => {
    it('createCart / findCartById / findProductById', async () => {
      const tx = mockTx();
      const deps = createCartDeps(tx as never);
      await deps.createCart('user-42');
      expect(tx.cart.create).toHaveBeenCalledWith({ data: { userId: 'user-42' } });
      await deps.findCartById(7);
      expect(tx.cart.findUnique).toHaveBeenCalledWith({ where: { id: 7 } });
      await deps.findProductById(5);
      expect(tx.product.findUnique).toHaveBeenCalledWith({ where: { id: 5 } });
    });

    it('upsertCartItem appelle tx.cartItem.upsert', async () => {
      const tx = mockTx();
      const deps = createCartDeps(tx as never);
      await deps.upsertCartItem(1, 2, 3);
      expect(tx.cartItem.upsert).toHaveBeenCalledWith({
        where: { cartId_productId: { cartId: 1, productId: 2 } },
        create: { cartId: 1, productId: 2, quantity: 3 },
        update: { quantity: 3 },
      });
    });

    it('findCartWithItems inclut items + product', async () => {
      const tx = mockTx();
      const deps = createCartDeps(tx as never);
      await deps.findCartWithItems(1);
      expect(tx.cart.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        include: { items: { include: { product: { select: { name: true, price: true } } } } },
      });
    });
  });

  describe('createCompatibilityDeps', () => {
    it('findIncompatibilities filtre par promoIds bidirectionnel', async () => {
      const tx = mockTx();
      const deps = createCompatibilityDeps(tx as never);
      await deps.findIncompatibilities([1, 2, 3]);
      expect(tx.promotionIncompatibility.findMany).toHaveBeenCalledWith({
        where: { OR: [{ promoAId: { in: [1, 2, 3] }, promoBId: { in: [1, 2, 3] } }] },
        select: { promoAId: true, promoBId: true },
      });
    });
  });

  describe('createAllDeps', () => {
    it('retourne tous les deps groupés', () => {
      const all = createAllDeps(mockTx() as never);
      expect(all.stockDeps).toBeDefined();
      expect(all.productDeps).toBeDefined();
      expect(all.cartDeps).toBeDefined();
      expect(all.compatibilityDeps).toBeDefined();
    });
  });

  describe('convention', () => {
    it('aucun fichier src/services/ n\'importe @prisma/client', async () => {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const servicesDir = path.resolve(import.meta.dirname, '../src/services');
      const files = fs.readdirSync(servicesDir).filter((f: string) => f.endsWith('.ts'));
      for (const file of files) {
        const content = fs.readFileSync(path.join(servicesDir, file), 'utf-8');
        expect(content, `${file} ne doit pas importer PrismaClient`).not.toContain('PrismaClient');
        expect(content, `${file} ne doit pas importer @prisma/client`).not.toContain('@prisma/client');
      }
    });
  });
});
