/**
 * Routes commande — POST /orders, /orders/:id/pay, /prepare, /ship, /cancel.
 * Composition layer : câble les services avec les deps Prisma.
 * S3 : now injecté une seule fois par requête.
 */

import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import type { PrismaClient } from '@prisma/client';
import { validate } from '../middleware/validate.js';
import { handleResult } from '../middleware/handle-result.js';
import { createAllDeps } from '../deps/create-deps.js';
import { createOrder as createOrderService, type OrchestratorDeps } from '../services/order-orchestrator.js';
import { processPayment } from '../services/payment-handler.js';
import { canTransition } from '../services/order-state-machine.js';
import { ok, err, ErrorCode, type BusinessError, type Result, type OrderStatus } from '../types/index.js';
import type { PaymentGateway } from '../gateways/fake-payment.js';

// --- Schemas Zod --- //

const createOrderSchema = z.object({
  cartId: z.number().int().positive(),
  promoCodes: z.array(z.string()).optional(),
});

// --- Deps --- //

export interface OrderRouteDeps {
  prisma: PrismaClient;
  gateway: PaymentGateway;
  reservationTtlMinutes: number;
}

// --- Helpers --- //

function parseId(req: Request, res: Response): number | null {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'id doit être un entier' });
    return null;
  }
  return id;
}

type PrismaTx = Omit<PrismaClient, `$${string}`>;

function buildOrchestratorDeps(tx: PrismaTx): OrchestratorDeps {
  const allDeps = createAllDeps(tx);
  return {
    findCartWithItems: allDeps.cartDeps.findCartWithItems,
    findProductsByIds: allDeps.productDeps.findProductsByIds,
    findIncompatibilities: allDeps.compatibilityDeps.findIncompatibilities,
    getProductStock: allDeps.stockDeps.getProductStock,
    sumActiveReservations: allDeps.stockDeps.sumActiveReservations,
    createReservation: allDeps.stockDeps.createReservation,
    findPromotionsByCodes: (codes) => tx.promotion.findMany({ where: { code: { in: codes } } }),
    createOrder: (data) => tx.order.create({ data: { ...data, status: 'created' } }),
    createOrderItem: async (data) => { await tx.orderItem.create({ data }); },
    createOrderPromotion: async (data) => { await tx.orderPromotion.create({ data }); },
  };
}

async function conditionalUpdate(
  tx: PrismaTx,
  orderId: number,
  from: string,
  to: string
): Promise<number> {
  const result = await (tx.order as PrismaTx['order']).updateMany({
    where: { id: orderId, status: from as OrderStatus },
    data: { status: to as OrderStatus },
  });
  return result.count;
}

// --- Router --- //

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;
const wrap = (fn: AsyncHandler) =>
  (req: Request, res: Response, next: NextFunction): void => { fn(req, res, next).catch(next); };

export function orderRoutes(deps: OrderRouteDeps): Router {
  const router = Router();

  // POST /orders — créer une commande
  router.post('/', validate(createOrderSchema), wrap(async (req: Request, res: Response, next: NextFunction) => {
    const { cartId, promoCodes } = req.body;
    const now = new Date();
    const result = await deps.prisma.$transaction(async (tx) => {
      return createOrderService(buildOrchestratorDeps(tx), {
        cartId, promoCodes, now, reservationTtlMinutes: deps.reservationTtlMinutes,
      });
    });
    handleResult(res, next, result, 201);
  }));

  // POST /orders/:id/pay — payer une commande
  router.post('/:id/pay', wrap(async (req: Request, res: Response, next: NextFunction) => {
    const id = parseId(req, res);
    if (id === null) return;
    const now = new Date();
    const result = await processPayment({
      findOrderById: (oid) => deps.prisma.order.findUnique({ where: { id: oid } }),
      findReservationsByOrderId: (oid) => deps.prisma.reservation.findMany({ where: { orderId: oid } }),
      gateway: deps.gateway,
      conditionalUpdateStatus: (oid, from, to) => conditionalUpdate(deps.prisma, oid, from, to),
    }, id, now);
    handleResult(res, next, result);
  }));

  // POST /orders/:id/prepare — transition paid → prepared
  router.post('/:id/prepare', wrap(async (req: Request, res: Response, next: NextFunction) => {
    const id = parseId(req, res);
    if (id === null) return;
    const result = await transitionOrder(deps.prisma, id, 'paid', 'prepared');
    handleResult(res, next, result);
  }));

  // POST /orders/:id/ship — transition prepared → shipped + stock décrémenté
  router.post('/:id/ship', wrap(async (req: Request, res: Response, next: NextFunction) => {
    const id = parseId(req, res);
    if (id === null) return;
    const result = await deps.prisma.$transaction(async (tx) => {
      const affected = await conditionalUpdate(tx, id, 'prepared', 'shipped');
      if (affected === 0) {
        return err<BusinessError>({ code: ErrorCode.INVALID_TRANSITION, message: 'Transition préparé→expédié impossible', details: { orderId: id } });
      }
      const items = await tx.orderItem.findMany({ where: { orderId: id } });
      for (const item of items) {
        await tx.product.update({ where: { id: item.productId }, data: { stock: { decrement: item.quantity } } });
      }
      await tx.reservation.deleteMany({ where: { orderId: id } });
      return ok({ orderId: id, status: 'shipped' });
    });
    handleResult(res, next, result);
  }));

  // POST /orders/:id/cancel — transition created|paid → cancelled + libération stock
  router.post('/:id/cancel', wrap(async (req: Request, res: Response, next: NextFunction) => {
    const id = parseId(req, res);
    if (id === null) return;
    const result = await deps.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id } });
      if (!order) {
        return err<BusinessError>({ code: ErrorCode.NOT_FOUND, message: `Commande ${id} non trouvée`, details: { orderId: id } });
      }
      if (!canTransition(order.status as OrderStatus, 'cancelled')) {
        return err<BusinessError>({ code: ErrorCode.INVALID_TRANSITION, message: `Impossible d'annuler une commande en statut ${order.status}`, details: { orderId: id, currentStatus: order.status } });
      }
      const affected = await conditionalUpdate(tx, id, order.status, 'cancelled');
      if (affected === 0) {
        return err<BusinessError>({ code: ErrorCode.INVALID_TRANSITION, message: 'Commande modifiée entre-temps', details: { orderId: id } });
      }
      await tx.reservation.deleteMany({ where: { orderId: id } });
      return ok({ orderId: id, status: 'cancelled' });
    });
    handleResult(res, next, result);
  }));

  return router;
}

// --- Helper transitions simples --- //

async function transitionOrder(
  prisma: PrismaClient,
  orderId: number,
  from: OrderStatus,
  to: OrderStatus
): Promise<Result<{ orderId: number; status: string }, BusinessError>> {
  const affected = await conditionalUpdate(prisma, orderId, from, to);
  if (affected === 0) {
    return err({ code: ErrorCode.INVALID_TRANSITION, message: `Transition ${from}→${to} impossible`, details: { orderId } });
  }
  return ok({ orderId, status: to });
}
