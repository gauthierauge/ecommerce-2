/**
 * Service produit — CRUD minimal.
 * Reçoit deps injectées, pas d'import Prisma.
 * getByIds sert à l'orchestrateur pour relire les prix catalogue (I16).
 */

import { type Result, ok, err, ErrorCode, type BusinessError } from '../types/index.js';

// --- Interface de dépendances injectables --- //

export interface ProductDeps {
  createProduct: (data: {
    name: string;
    price: number;
    stock: number;
  }) => Promise<{ id: number; name: string; price: number; stock: number }>;
  findProductById: (
    id: number
  ) => Promise<{ id: number; name: string; price: number; stock: number } | null>;
  findProductsByIds: (
    ids: number[]
  ) => Promise<Array<{ id: number; name: string; price: number; stock: number }>>;
}

// --- Types --- //

interface ProductData {
  name: string;
  price: number;
  stock: number;
}

interface Product {
  id: number;
  name: string;
  price: number;
  stock: number;
}

// --- Fonctions --- //

export async function createProduct(
  deps: ProductDeps,
  data: ProductData
): Promise<Result<Product, BusinessError>> {
  if (data.price <= 0) {
    return err({
      code: ErrorCode.INVALID_PRICE,
      message: `Prix invalide : ${data.price}`,
      details: { price: data.price },
    });
  }

  if (data.stock < 0) {
    return err({
      code: ErrorCode.VALIDATION_ERROR,
      message: `Stock invalide : ${data.stock}`,
      details: { stock: data.stock },
    });
  }

  const product = await deps.createProduct(data);
  return ok(product);
}

export async function getProductById(
  deps: ProductDeps,
  id: number
): Promise<Result<Product, BusinessError>> {
  const product = await deps.findProductById(id);

  if (!product) {
    return err({
      code: ErrorCode.NOT_FOUND,
      message: `Produit ${id} non trouvé`,
      details: { productId: id },
    });
  }

  return ok(product);
}

export async function getProductsByIds(
  deps: ProductDeps,
  ids: number[]
): Promise<Result<Product[], BusinessError>> {
  const products = await deps.findProductsByIds(ids);

  if (products.length !== ids.length) {
    const foundIds = new Set(products.map((p) => p.id));
    const missingIds = ids.filter((id) => !foundIds.has(id));
    return err({
      code: ErrorCode.NOT_FOUND,
      message: `Produit(s) non trouvé(s) : ${missingIds.join(', ')}`,
      details: { missingProductIds: missingIds },
    });
  }

  return ok(products);
}
