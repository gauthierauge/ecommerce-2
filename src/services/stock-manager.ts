/**
 * Gestion du stock — réservation, libération, disponibilité.
 * Reçoit deps (fonctions BDD injectées), pas d'import Prisma.
 * Couvre I1 (survente), I4 (libération), I18 (cohérence orderId),
 * F7 (expiresAt > now), S3 (now injecté).
 */

import { type Result, ok, err, ErrorCode, type BusinessError } from '../types/index.js';

// --- Interface de dépendances injectables --- //

export interface StockDeps {
  getProductStock: (productId: number) => Promise<number>;
  sumActiveReservations: (productId: number, now: Date) => Promise<number>;
  createReservation: (data: {
    productId: number;
    quantity: number;
    orderId: number;
    expiresAt: Date;
  }) => Promise<{ id: number; productId: number; quantity: number; orderId: number; expiresAt: Date }>;
  deleteReservation: (reservationId: number) => Promise<void>;
  deleteReservationsByOrderId: (orderId: number) => Promise<void>;
}

// --- Types --- //

interface ReserveParams {
  productId: number;
  quantity: number;
  orderId: number;
  expiresAt: Date;
  now: Date;
}

interface ReservationResult {
  id: number;
  productId: number;
  quantity: number;
  orderId: number;
  expiresAt: Date;
}

// --- Fonctions --- //

export async function getAvailableStock(
  deps: StockDeps,
  productId: number,
  now: Date
): Promise<number> {
  const stock = await deps.getProductStock(productId);
  const reserved = await deps.sumActiveReservations(productId, now);
  return stock - reserved;
}

export async function reserve(
  deps: StockDeps,
  params: ReserveParams
): Promise<Result<ReservationResult, BusinessError>> {
  const available = await getAvailableStock(deps, params.productId, params.now);

  if (available < params.quantity) {
    return err({
      code: ErrorCode.STOCK_INSUFFICIENT,
      message: `Stock insuffisant pour le produit ${params.productId} (demandé: ${params.quantity}, disponible: ${available})`,
      details: {
        productId: params.productId,
        requested: params.quantity,
        available,
      },
    });
  }

  const reservation = await deps.createReservation({
    productId: params.productId,
    quantity: params.quantity,
    orderId: params.orderId,
    expiresAt: params.expiresAt,
  });

  return ok(reservation);
}

export async function release(
  deps: StockDeps,
  reservationId: number
): Promise<void> {
  await deps.deleteReservation(reservationId);
}

export async function releaseByOrderId(
  deps: StockDeps,
  orderId: number
): Promise<void> {
  await deps.deleteReservationsByOrderId(orderId);
}
