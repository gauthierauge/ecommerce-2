/**
 * Routes panier — POST /carts, POST /carts/:id/items, GET /carts/:id.
 * Controller pur : validate → service → handleResult.
 */

import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { handleResult } from '../middleware/handle-result.js';
import {
  createCart,
  addItem,
  getCartWithItems,
  type CartDeps,
} from '../services/cart-service.js';

const createCartSchema = z.object({
  userId: z.string().min(1),
});

const addItemSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().min(1),
});

export function cartRoutes(deps: CartDeps): Router {
  const router = Router();

  router.post(
    '/',
    validate(createCartSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      const result = await createCart(deps, req.body.userId);
      handleResult(res, next, result, 201);
    }
  );

  router.post(
    '/:id/items',
    validate(addItemSchema),
    async (req: Request, res: Response, next: NextFunction) => {
      const cartId = parseInt(req.params.id as string, 10);
      if (isNaN(cartId)) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'id doit être un entier' });
        return;
      }
      const result = await addItem(deps, cartId, req.body.productId, req.body.quantity);
      handleResult(res, next, result, 201);
    }
  );

  router.get(
    '/:id',
    async (req: Request, res: Response, next: NextFunction) => {
      const cartId = parseInt(req.params.id as string, 10);
      if (isNaN(cartId)) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'id doit être un entier' });
        return;
      }
      const result = await getCartWithItems(deps, cartId);
      handleResult(res, next, result);
    }
  );

  return router;
}
