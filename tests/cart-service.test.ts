import { describe, it, expect } from 'vitest';
import {
  createCart,
  addItem,
  getCartWithItems,
  type CartDeps,
} from '../src/services/cart-service.js';

// --- Mock deps --- //

interface StoredCart {
  id: number;
  userId: string;
}

interface StoredCartItem {
  id: number;
  cartId: number;
  productId: number;
  quantity: number;
}

function makeDeps(overrides?: Partial<CartDeps>): CartDeps {
  const carts: StoredCart[] = [{ id: 1, userId: 'user-1' }];
  const products = [
    { id: 1, name: 'T-shirt', price: 2500, stock: 10 },
    { id: 2, name: 'Casquette', price: 1500, stock: 5 },
  ];
  const cartItems: StoredCartItem[] = [];
  let nextCartId = 2;
  let nextItemId = 1;

  return {
    createCart: async (userId) => {
      const c = { id: nextCartId++, userId };
      carts.push(c);
      return c;
    },
    findCartById: async (id) => carts.find((c) => c.id === id) ?? null,
    findProductById: async (id) => products.find((p) => p.id === id) ?? null,
    upsertCartItem: async (cartId, productId, quantity) => {
      const existing = cartItems.find(
        (i) => i.cartId === cartId && i.productId === productId
      );
      if (existing) {
        existing.quantity = quantity;
        return existing;
      }
      const item = { id: nextItemId++, cartId, productId, quantity };
      cartItems.push(item);
      return item;
    },
    findCartWithItems: async (id) => {
      const cart = carts.find((c) => c.id === id);
      if (!cart) return null;
      const items = cartItems
        .filter((i) => i.cartId === id)
        .map((i) => {
          const product = products.find((p) => p.id === i.productId)!;
          return {
            id: i.id,
            productId: i.productId,
            quantity: i.quantity,
            product: { name: product.name, price: product.price },
          };
        });
      return { id: cart.id, userId: cart.userId, items };
    },
    ...overrides,
  };
}

describe('cart-service', () => {
  // --- createCart --- //

  it('crée un panier pour un userId → ok', async () => {
    const result = await createCart(makeDeps(), 'user-42');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.userId).toBe('user-42');
      expect(result.value.id).toBeGreaterThan(0);
    }
  });

  // --- addItem --- //

  it('ajoute un article au panier → ok', async () => {
    const deps = makeDeps();
    const result = await addItem(deps, 1, 1, 2);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.productId).toBe(1);
      expect(result.value.quantity).toBe(2);
      expect(result.value.cartId).toBe(1);
    }
  });

  it('rejette une quantité < 1 → err INVALID_QUANTITY (D4, défense en profondeur)', async () => {
    const result = await addItem(makeDeps(), 1, 1, 0);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('INVALID_QUANTITY');
      expect(result.error.details).toEqual({ quantity: 0 });
    }
  });

  it('rejette une quantité négative → err INVALID_QUANTITY (D4)', async () => {
    const result = await addItem(makeDeps(), 1, 1, -3);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('INVALID_QUANTITY');
  });

  it('retourne NOT_FOUND si le panier n\'existe pas', async () => {
    const deps = makeDeps({ findCartById: async () => null });
    const result = await addItem(deps, 999, 1, 1);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('NOT_FOUND');
      expect(result.error.details).toEqual({ cartId: 999 });
    }
  });

  it('retourne NOT_FOUND si le produit n\'existe pas', async () => {
    const deps = makeDeps({ findProductById: async () => null });
    const result = await addItem(deps, 1, 999, 1);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('NOT_FOUND');
      expect(result.error.details).toEqual({ productId: 999 });
    }
  });

  it('met à jour la quantité si l\'article existe déjà (upsert)', async () => {
    const deps = makeDeps();
    await addItem(deps, 1, 1, 2);
    const result = await addItem(deps, 1, 1, 5);
    expect(result.success).toBe(true);
    if (result.success) expect(result.value.quantity).toBe(5);
  });

  // --- getCartWithItems --- //

  it('retourne le panier avec ses items', async () => {
    const deps = makeDeps();
    await addItem(deps, 1, 1, 2);
    await addItem(deps, 1, 2, 1);
    const result = await getCartWithItems(deps, 1);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.items).toHaveLength(2);
      expect(result.value.items[0].product.name).toBe('T-shirt');
      expect(result.value.items[0].product.price).toBe(2500);
    }
  });

  it('retourne NOT_FOUND si le panier n\'existe pas pour getWithItems', async () => {
    const deps = makeDeps({ findCartWithItems: async () => null });
    const result = await getCartWithItems(deps, 999);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('NOT_FOUND');
      expect(result.error.details).toEqual({ cartId: 999 });
    }
  });
});
