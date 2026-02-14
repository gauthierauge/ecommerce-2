/**
 * DI Factory — le SEUL fichier qui fait le lien Prisma ↔ service deps.
 * Chaque factory prend un tx Prisma et retourne l'interface de deps
 * attendue par le service correspondant.
 */

import type { PrismaClient } from '@prisma/client';
import type { StockDeps } from '../services/stock-manager.js';
import type { ProductDeps } from '../services/product-service.js';
import type { CartDeps } from '../services/cart-service.js';
import type { CompatibilityDeps } from '../services/compatibility-checker.js';

type PrismaTx = Omit<PrismaClient, `$${string}`>;

// --- Stock --- //

export function createStockDeps(tx: PrismaTx): StockDeps {
  return {
    getProductStock: async (productId) => {
      const product = await tx.product.findUnique({ where: { id: productId } });
      return product!.stock;
    },
    sumActiveReservations: async (productId, now) => {
      const result = await tx.reservation.aggregate({
        where: { productId, expiresAt: { gt: now } },
        _sum: { quantity: true },
      });
      return result._sum.quantity ?? 0;
    },
    createReservation: async (data) => {
      return tx.reservation.create({ data });
    },
    deleteReservation: async (id) => {
      await tx.reservation.delete({ where: { id } });
    },
    deleteReservationsByOrderId: async (orderId) => {
      await tx.reservation.deleteMany({ where: { orderId } });
    },
  };
}

// --- Product --- //

export function createProductDeps(tx: PrismaTx): ProductDeps {
  return {
    createProduct: async (data) => {
      return tx.product.create({ data });
    },
    findProductById: async (id) => {
      return tx.product.findUnique({ where: { id } });
    },
    findProductsByIds: async (ids) => {
      return tx.product.findMany({ where: { id: { in: ids } } });
    },
  };
}

// --- Cart --- //

export function createCartDeps(tx: PrismaTx): CartDeps {
  return {
    createCart: async (userId) => {
      return tx.cart.create({ data: { userId } });
    },
    findCartById: async (id) => {
      return tx.cart.findUnique({ where: { id } });
    },
    findProductById: async (id) => {
      return tx.product.findUnique({ where: { id } });
    },
    upsertCartItem: async (cartId, productId, quantity) => {
      return tx.cartItem.upsert({
        where: { cartId_productId: { cartId, productId } },
        create: { cartId, productId, quantity },
        update: { quantity },
      });
    },
    findCartWithItems: async (id) => {
      return tx.cart.findUnique({
        where: { id },
        include: {
          items: {
            include: { product: { select: { name: true, price: true } } },
          },
        },
      });
    },
  };
}

// --- Compatibility --- //

export function createCompatibilityDeps(tx: PrismaTx): CompatibilityDeps {
  return {
    findIncompatibilities: async (promoIds) => {
      return tx.promotionIncompatibility.findMany({
        where: {
          OR: [
            { promoAId: { in: promoIds }, promoBId: { in: promoIds } },
          ],
        },
        select: { promoAId: true, promoBId: true },
      });
    },
  };
}

// --- All deps --- //

export interface AllDeps {
  stockDeps: StockDeps;
  productDeps: ProductDeps;
  cartDeps: CartDeps;
  compatibilityDeps: CompatibilityDeps;
}

export function createAllDeps(tx: PrismaTx): AllDeps {
  return {
    stockDeps: createStockDeps(tx),
    productDeps: createProductDeps(tx),
    cartDeps: createCartDeps(tx),
    compatibilityDeps: createCompatibilityDeps(tx),
  };
}
