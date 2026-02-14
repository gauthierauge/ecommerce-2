/**
 * Service panier — CRUD : create, addItem, getWithItems.
 * Reçoit deps injectées, pas d'import Prisma.
 * addItem vérifie que le panier et le produit existent avant d'insérer.
 */

import { type Result, ok, err, ErrorCode, type BusinessError } from '../types/index.js';

// --- Interface de dépendances injectables --- //

export interface CartDeps {
  createCart: (userId: string) => Promise<{ id: number; userId: string }>;
  findCartById: (id: number) => Promise<{ id: number; userId: string } | null>;
  findProductById: (
    id: number
  ) => Promise<{ id: number; name: string; price: number; stock: number } | null>;
  upsertCartItem: (
    cartId: number,
    productId: number,
    quantity: number
  ) => Promise<{ id: number; cartId: number; productId: number; quantity: number }>;
  findCartWithItems: (id: number) => Promise<CartWithItems | null>;
}

// --- Types --- //

interface CartItemWithProduct {
  id: number;
  productId: number;
  quantity: number;
  product: { name: string; price: number };
}

interface CartWithItems {
  id: number;
  userId: string;
  items: CartItemWithProduct[];
}

// --- Fonctions --- //

export async function createCart(
  deps: CartDeps,
  userId: string
): Promise<Result<{ id: number; userId: string }, BusinessError>> {
  const cart = await deps.createCart(userId);
  return ok(cart);
}

export async function addItem(
  deps: CartDeps,
  cartId: number,
  productId: number,
  quantity: number
): Promise<Result<{ id: number; cartId: number; productId: number; quantity: number }, BusinessError>> {
  if (quantity < 1) {
    return err({
      code: ErrorCode.INVALID_QUANTITY,
      message: `Quantité invalide : ${quantity}`,
      details: { quantity },
    });
  }

  const cart = await deps.findCartById(cartId);
  if (!cart) {
    return err({
      code: ErrorCode.NOT_FOUND,
      message: `Panier ${cartId} non trouvé`,
      details: { cartId },
    });
  }

  const product = await deps.findProductById(productId);
  if (!product) {
    return err({
      code: ErrorCode.NOT_FOUND,
      message: `Produit ${productId} non trouvé`,
      details: { productId },
    });
  }

  const item = await deps.upsertCartItem(cartId, productId, quantity);
  return ok(item);
}

export async function getCartWithItems(
  deps: CartDeps,
  cartId: number
): Promise<Result<CartWithItems, BusinessError>> {
  const cart = await deps.findCartWithItems(cartId);

  if (!cart) {
    return err({
      code: ErrorCode.NOT_FOUND,
      message: `Panier ${cartId} non trouvé`,
      details: { cartId },
    });
  }

  return ok(cart);
}
