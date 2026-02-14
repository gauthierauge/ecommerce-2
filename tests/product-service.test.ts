import { describe, it, expect } from 'vitest';
import {
  createProduct,
  getProductById,
  getProductsByIds,
  type ProductDeps,
} from '../src/services/product-service.js';

// --- Mock deps (même pattern que stock-manager) --- //

interface StoredProduct {
  id: number;
  name: string;
  price: number;
  stock: number;
}

function makeDeps(overrides?: Partial<ProductDeps>): ProductDeps {
  const products: StoredProduct[] = [];
  let nextId = 1;

  return {
    createProduct: async (data) => {
      const p = { id: nextId++, ...data };
      products.push(p);
      return p;
    },
    findProductById: async (id) => products.find((p) => p.id === id) ?? null,
    findProductsByIds: async (ids) => products.filter((p) => ids.includes(p.id)),
    ...overrides,
  };
}

describe('product-service', () => {
  // --- createProduct --- //

  it('crée un produit avec des données valides → ok', async () => {
    const result = await createProduct(makeDeps(), { name: 'T-shirt', price: 2500, stock: 10 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value.name).toBe('T-shirt');
      expect(result.value.price).toBe(2500);
      expect(result.value.stock).toBe(10);
      expect(result.value.id).toBe(1);
    }
  });

  it('rejette un prix = 0 → err INVALID_PRICE', async () => {
    const result = await createProduct(makeDeps(), { name: 'X', price: 0, stock: 5 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('INVALID_PRICE');
  });

  it('rejette un prix négatif → err INVALID_PRICE', async () => {
    const result = await createProduct(makeDeps(), { name: 'X', price: -100, stock: 5 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('INVALID_PRICE');
  });

  it('rejette un stock négatif → err VALIDATION_ERROR', async () => {
    const result = await createProduct(makeDeps(), { name: 'X', price: 1000, stock: -1 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('VALIDATION_ERROR');
  });

  // --- getProductById --- //

  it('retourne un produit existant par id → ok', async () => {
    const deps = makeDeps();
    await createProduct(deps, { name: 'T-shirt', price: 2500, stock: 10 });
    const result = await getProductById(deps, 1);
    expect(result.success).toBe(true);
    if (result.success) expect(result.value.name).toBe('T-shirt');
  });

  it('retourne NOT_FOUND si le produit n\'existe pas', async () => {
    const result = await getProductById(makeDeps(), 999);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('NOT_FOUND');
      expect(result.error.details).toEqual({ productId: 999 });
    }
  });

  // --- getProductsByIds --- //

  it('retourne plusieurs produits par ids (I16 : relecture prix catalogue)', async () => {
    const deps = makeDeps();
    await createProduct(deps, { name: 'A', price: 1000, stock: 5 });
    await createProduct(deps, { name: 'B', price: 2000, stock: 3 });
    const result = await getProductsByIds(deps, [1, 2]);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.value).toHaveLength(2);
      expect(result.value[0].name).toBe('A');
      expect(result.value[1].name).toBe('B');
    }
  });

  it('retourne NOT_FOUND avec les ids manquants si un produit n\'existe pas (D3, I16)', async () => {
    const deps = makeDeps();
    await createProduct(deps, { name: 'A', price: 1000, stock: 5 });
    const result = await getProductsByIds(deps, [1, 99, 100]);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe('NOT_FOUND');
      expect(result.error.details).toEqual({ missingProductIds: [99, 100] });
    }
  });

  it('retourne NOT_FOUND si aucun id ne matche', async () => {
    const result = await getProductsByIds(makeDeps(), [99, 100]);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.code).toBe('NOT_FOUND');
  });
});
