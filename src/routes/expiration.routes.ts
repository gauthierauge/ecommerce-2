/**
 * Route expiration — POST /expiration/check.
 * Appelle l'expiration-checker pour annuler les commandes expirées.
 * Accepte un now optionnel en body pour les tests (S3).
 */

import { Router, type Request, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import { checkExpiredOrders } from '../services/expiration-checker.js';
import type { OrderStatus } from '../types/index.js';

export interface ExpirationRouteDeps {
  prisma: PrismaClient;
}

export function expirationRoutes(deps: ExpirationRouteDeps): Router {
  const router = Router();

  router.post('/check', async (req: Request, res: Response) => {
    const now = req.body.now ? new Date(req.body.now) : new Date();
    const expired = await checkExpiredOrders({
      findExpiredOrderIds: async (n, limit) => {
        const orders = await deps.prisma.order.findMany({
          where: {
            status: 'created' as OrderStatus,
            reservations: { some: { expiresAt: { lte: n } } },
          },
          select: { id: true },
          take: limit,
        });
        return orders.map((o) => o.id);
      },
      conditionalUpdateStatus: async (orderId, from, to) => {
        const result = await deps.prisma.order.updateMany({
          where: { id: orderId, status: from as OrderStatus },
          data: { status: to as OrderStatus },
        });
        return result.count;
      },
      deleteReservationsByOrderId: async (orderId) => {
        await deps.prisma.reservation.deleteMany({ where: { orderId } });
      },
    }, now);

    res.json({ expired });
  });

  return router;
}
