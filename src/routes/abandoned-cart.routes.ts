/**
 * Route paniers abandonnés — POST /carts/abandoned/check.
 * Même pattern que POST /expiration/check (cron-friendly).
 * Retourne la liste des paniers relancés pour service email externe.
 */

import { Router, type Request, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { checkAbandonedCarts } from '../services/abandoned-cart-checker.js';

export interface AbandonedCartRouteDeps {
  prisma: PrismaClient;
}

export function abandonedCartRoutes(deps: AbandonedCartRouteDeps): Router {
  const router = Router();

  router.post('/check', async (req: Request, res: Response) => {
    const now = req.body.now ? new Date(req.body.now) : new Date();
    const thresholdHours = req.body.thresholdHours ?? 24;

    const abandonedCarts = await checkAbandonedCarts({
      findAbandonedCarts: async (cutoff, limit) => {
        const carts = await deps.prisma.cart.findMany({
          where: {
            updatedAt: { lt: cutoff },
            reminderSentAt: null,
            items: { some: {} },
            orders: { none: {} },
          },
          include: {
            items: { select: { productId: true, quantity: true } },
          },
          take: limit,
        });
        return carts.map((c) => ({
          id: c.id,
          userId: c.userId,
          items: c.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        }));
      },
      markAsReminded: async (cartId, n) => {
        await deps.prisma.cart.update({
          where: { id: cartId },
          data: { reminderSentAt: n },
        });
      },
    }, now, thresholdHours);

    res.json({ abandonedCarts, count: abandonedCarts.length });
  });

  return router;
}
