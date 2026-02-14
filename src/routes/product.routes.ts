/**
 * Routes produit — POST /products, GET /products/:id.
 * Controller pur : validate → service → handleResult.
 * now injecté une seule fois (S3).
 * D5 : GET /:id retourne le stock disponible (ARCHITECTURE.md).
 */

import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { handleResult } from '../middleware/handle-result.js';
import {
  createProduct,
  getProductById,
  type ProductDeps,
} from '../services/product-service.js';
import {
  getAvailableStock,
  type StockDeps,
} from '../services/stock-manager.js';
import { ok } from '../types/index.js';

const createProductSchema = z.object({
  name: z.string().min(1),
  price: z.number().int().positive(),
  stock: z.number().int().min(0),
});

export interface ProductRouteDeps {
  productDeps: ProductDeps;
  stockDeps: StockDeps;
}

export function productRoutes(deps: ProductRouteDeps): Router {
  const router = Router();

  router.post(
    '/',
    validate(createProductSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      const result = await createProduct(deps.productDeps, req.body);
      handleResult(res, next, result, 201);
    }
  );

  router.get(
    '/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      const id = parseInt(req.params.id as string, 10);
      if (isNaN(id)) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'id doit être un entier' });
        return;
      }
      const now = new Date(); // S3 : injecté une seule fois dans la route
      const productResult = await getProductById(deps.productDeps, id);
      if (!productResult.success) {
        handleResult(res, next, productResult);
        return;
      }
      const availableStock = await getAvailableStock(deps.stockDeps, id, now);
      handleResult(res, next, ok({ ...productResult.value, availableStock }));
    }
  );

  return router;
}
